"""
Request security for a service that is open to the trusted home network, with no PIN or account
(owner decision 2026-12-09; docs/SECURITY_PLAN.md).

Every HTTP request and WebSocket upgrade must pass, in order:

1. **Local network only.** The client's address must be in `ROOMOS_ALLOWED_NETWORKS` (default:
   loopback, the private IPv4 ranges, link-local and IPv6 unique-local addresses). Anything else
   gets 403, so the service stays private even if a router forwards a port by mistake.
2. **Known host name.** The `Host` header must be an IP address, `localhost`, this machine's
   name (`<hostname>` or `<hostname>.local`) or a name in `ROOMOS_ALLOWED_HOSTS`. This blocks
   DNS-rebinding, where a web page on the internet points its own name at the Pi.
3. **Same origin for changes.** Requests that change something, and WebSocket upgrades, must come
   from the page ROOM OS serves (Origin matches Host) or an origin in `ROOMOS_ALLOWED_ORIGINS`
   (the development server). A browser that sends no Origin but marks the request cross-site is
   refused too. Tools such as curl send neither header and are allowed from the local network.
4. **JSON bodies only.** A request with a body must say `Content-Type: application/json`, so a
   web form or a "simple" cross-site request cannot reach an endpoint.

Bodies are then validated by the Pydantic contract models (unknown keys rejected, numbers
bounded), and commands are rate limited per client address.
"""

from __future__ import annotations

import ipaddress
import socket
import time
from collections.abc import Callable
from dataclasses import dataclass
from typing import TYPE_CHECKING
from urllib.parse import urlsplit

from starlette.requests import HTTPConnection
from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from ..core.errors import ApiError

if TYPE_CHECKING:
    from ..core.room_core import RoomCore

Network = ipaddress.IPv4Network | ipaddress.IPv6Network

SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}

CSP = (
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; "
    "font-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; "
    "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
)
# No Cross-Origin-Opener-Policy: browsers ignore it on plain-HTTP home-network addresses and log
# an error on every page load, and ROOM OS opens no pop-up windows. Framing is refused instead.
SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "same-origin",
    "X-Frame-Options": "DENY",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    "Cross-Origin-Resource-Policy": "same-origin",
}


def parse_networks(items: tuple[str, ...]) -> tuple[Network, ...]:
    return tuple(ipaddress.ip_network(i.strip(), strict=False) for i in items if i.strip())


def machine_host_names() -> tuple[str, ...]:
    """`localhost`, this machine's name and its mDNS name (`raspberrypi.local`)."""
    names = {"localhost"}
    try:
        name = socket.gethostname().strip().lower().rstrip(".")
    except OSError:
        name = ""
    if name:
        short = name.split(".")[0]
        names.update({name, short, f"{short}.local"})
    return tuple(sorted(names))


@dataclass(frozen=True)
class AccessPolicy:
    networks: tuple[Network, ...]
    host_names: frozenset[str]
    origins: tuple[str, ...]

    @staticmethod
    def build(
        networks: tuple[str, ...], hosts: tuple[str, ...], origins: tuple[str, ...]
    ) -> AccessPolicy:
        names = {h.strip().lower().rstrip(".") for h in hosts if h.strip()}
        names.update(machine_host_names())
        return AccessPolicy(parse_networks(networks), frozenset(names), origins)

    def client_allowed(self, ip: str | None) -> bool:
        if not ip:
            return False
        try:
            addr = ipaddress.ip_address(ip.split("%")[0])
        except ValueError:
            return False
        if isinstance(addr, ipaddress.IPv6Address) and addr.ipv4_mapped is not None:
            addr = addr.ipv4_mapped
        return any(addr in n for n in self.networks)

    def host_allowed(self, host_header: str | None) -> bool:
        if not host_header:
            return False
        host = _host_only(host_header)
        if host is None:
            return False
        try:
            ipaddress.ip_address(host)
            return True  # an address cannot be re-pointed by DNS
        except ValueError:
            return host in self.host_names

    def origin_allowed(self, conn: HTTPConnection) -> bool:
        origin = conn.headers.get("origin")
        if origin is None or origin == "null":
            # Browsers send Origin on cross-site requests; curl and scripts send none.
            return origin is None and conn.headers.get("sec-fetch-site") != "cross-site"
        if origin in self.origins:
            return True
        host = conn.headers.get("host")
        parts = urlsplit(origin)
        return bool(host) and parts.netloc == host and parts.scheme in ("http", "https")


def _host_only(host_header: str) -> str | None:
    """`192.168.1.5:8000` → `192.168.1.5`; `[fe80::1]:8000` → `fe80::1`; lower case."""
    h = host_header.strip().lower()
    if h.startswith("["):
        end = h.find("]")
        return h[1:end] if end > 0 else None
    if h.count(":") == 1:
        h = h.split(":")[0]
    elif h.count(":") > 1:
        return None  # an IPv6 address must be in brackets
    return h.rstrip(".") or None


def core_of(conn: HTTPConnection) -> RoomCore:
    core: RoomCore = conn.app.state.core
    return core


def client_ip(conn: HTTPConnection) -> str:
    return conn.client.host if conn.client else "unknown"


@dataclass(frozen=True)
class Client:
    ip: str

    @property
    def rate_key(self) -> str:
        return f"ip:{self.ip}"


def resolve_client(conn: HTTPConnection) -> Client:
    """The network checks ran in the middleware; this only refuses while ROOM OS restarts."""
    if not core_of(conn).ready:
        raise ApiError("offline", "ROOM OS is restarting. Try again in a moment.", retry_after_s=2)
    return Client(ip=client_ip(conn))


def refusal(conn: HTTPConnection, policy: AccessPolicy) -> str | None:
    """Why this request or WebSocket upgrade is refused, or None when it may continue."""
    if not policy.client_allowed(conn.client.host if conn.client else None):
        return "ROOM OS answers only on the local network."
    if not policy.host_allowed(conn.headers.get("host")):
        return "Unknown host name."
    is_ws = conn.scope["type"] == "websocket"
    method = "GET" if is_ws else conn.scope.get("method", "GET")
    if (is_ws or method not in SAFE_METHODS) and not policy.origin_allowed(conn):
        return "Request from another site refused."
    if not is_ws and method not in SAFE_METHODS and _has_body(conn):
        ctype = conn.headers.get("content-type", "").split(";")[0].strip().lower()
        if ctype != "application/json":
            return "Send JSON (Content-Type: application/json)."
    return None


def _has_body(conn: HTTPConnection) -> bool:
    length = conn.headers.get("content-length")
    if length is not None:
        return length.strip() != "0"
    return "transfer-encoding" in conn.headers


class SecurityMiddleware:
    """Applies the access policy, security headers and `no-store` for the API."""

    def __init__(self, app: ASGIApp, policy: AccessPolicy) -> None:
        self.app = app
        self.policy = policy

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] not in ("http", "websocket"):
            await self.app(scope, receive, send)
            return
        conn = HTTPConnection(scope)
        reason = refusal(conn, self.policy)
        path: str = scope.get("path", "")
        if reason is not None:
            if scope["type"] == "websocket":
                # Refuse the upgrade before it is accepted (the browser sees a failed handshake).
                await send({"type": "websocket.close", "code": 1008, "reason": reason[:120]})
                return
            response = JSONResponse({"code": "forbidden", "message": reason}, status_code=403)
            for k, v in _header_items(path):
                response.headers[k] = v
            await response(scope, receive, send)
            return
        if scope["type"] == "websocket":
            await self.app(scope, receive, send)
            return

        async def send_with_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                headers = list(message.get("headers", []))
                present = {k.lower() for k, _ in headers}
                for k, v in _header_items(path):
                    if k.lower().encode() not in present:
                        headers.append((k.lower().encode(), v.encode()))
                message["headers"] = headers
            await send(message)

        await self.app(scope, receive, send_with_headers)


def _header_items(path: str) -> list[tuple[str, str]]:
    items = list(SECURITY_HEADERS.items())
    if path.startswith("/api/"):
        items.append(("Cache-Control", "no-store"))
    else:
        items.append(("Content-Security-Policy", CSP))
    return items


class RateLimiter:
    """Token bucket per client key (commands: about 20 a second, bursts of 40)."""

    def __init__(
        self, rate_per_s: float, burst: float, clock: Callable[[], float] = time.monotonic
    ) -> None:
        self.rate = rate_per_s
        self.burst = burst
        self.clock = clock
        self.buckets: dict[str, tuple[float, float]] = {}

    def take(self, key: str, cost: float = 1.0) -> None:
        now = self.clock()
        tokens, last = self.buckets.get(key, (self.burst, now))
        tokens = min(self.burst, tokens + (now - last) * self.rate)
        if tokens < cost:
            self.buckets[key] = (tokens, now)
            raise ApiError(
                "rate_limited", "Too many requests. Wait a moment and try again.", retry_after_s=1
            )
        self.buckets[key] = (tokens - cost, now)
        if len(self.buckets) > 1000:
            self.buckets = dict(list(self.buckets.items())[-500:])
