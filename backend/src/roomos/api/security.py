"""
Request security: who the client is, Origin checks (CSRF) and response headers.

- State-changing requests and WebSocket upgrades from a browser must come from the page ROOM OS
  serves (Origin matches Host), or from an origin listed in ROOMOS_ALLOWED_ORIGINS (development).
- Session cookies are HttpOnly and SameSite=Strict (and Secure over HTTPS).
- Owner actions need a recent correct PIN (5-minute unlock) on top of a session.
"""

from __future__ import annotations

import ipaddress
import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import TYPE_CHECKING, Literal
from urllib.parse import urlsplit

from starlette.requests import HTTPConnection, Request
from starlette.responses import JSONResponse, Response
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from ..core.errors import ApiError
from ..services.auth import Session

if TYPE_CHECKING:
    from ..core.room_core import RoomCore

COOKIE = "roomos_session"
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}

CSP = (
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; "
    "font-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; "
    "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
)
SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "same-origin",
    "X-Frame-Options": "DENY",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
}


def core_of(conn: HTTPConnection) -> RoomCore:
    core: RoomCore = conn.app.state.core
    return core


def client_ip(conn: HTTPConnection) -> str:
    return conn.client.host if conn.client else "unknown"


def is_loopback(ip: str) -> bool:
    try:
        return ipaddress.ip_address(ip).is_loopback
    except ValueError:
        return False


def origin_allowed(conn: HTTPConnection, allowed: tuple[str, ...]) -> bool:
    origin = conn.headers.get("origin")
    if origin is None:
        # Browsers send Origin on cross-site requests; tools like curl send none.
        return conn.headers.get("sec-fetch-site") != "cross-site"
    if origin in allowed:
        return True
    host = conn.headers.get("host")
    parts = urlsplit(origin)
    return bool(host) and parts.netloc == host and parts.scheme in ("http", "https")


@dataclass
class Client:
    session: Session | None
    ip: str
    local: bool
    #: Before first-run setup: requests from this machine (the panel) are allowed unsigned.
    setup_mode: bool

    @property
    def kind(self) -> Literal["panel", "personal"]:
        if self.session is not None:
            return self.session.kind
        return "panel"

    @property
    def rate_key(self) -> str:
        return f"s:{self.session.public_id}" if self.session else f"ip:{self.ip}"


async def resolve_client(conn: HTTPConnection, *, required: bool = True) -> Client:
    core = core_of(conn)
    if not core.ready:
        raise ApiError("offline", "ROOM OS is restarting. Try again in a moment.", retry_after_s=2)
    ip = client_ip(conn)
    local = is_loopback(ip)
    session = core.auth.session_for(conn.cookies.get(COOKIE))
    if session is not None:
        await core.auth.touch(session)
        return Client(session=session, ip=ip, local=local, setup_mode=False)
    if not core.setup_complete and (local or not core.config.setup_local_only):
        return Client(session=None, ip=ip, local=local, setup_mode=True)
    if not required:
        return Client(session=None, ip=ip, local=local, setup_mode=False)
    if not core.setup_complete:
        raise ApiError("forbidden", "Finish first-run setup on the ROOM OS touchscreen first.")
    raise ApiError("unauthenticated", "Sign in to ROOM OS with the owner PIN.")


def require_owner(core: RoomCore, c: Client) -> None:
    """Owner actions: a correct PIN within the last 5 minutes (extended by each owner action)."""
    if not core.auth.pin_set and c.setup_mode:
        return
    if core.auth.owner_active(c.session):
        core.auth.extend_owner(c.session)
        return
    raise ApiError("forbidden", "Enter the owner PIN first.")


def require_settings_access(core: RoomCore, c: Client) -> None:
    """Settings: owner unlock, or the panel when the owner turned off “PIN on the panel”."""
    if (
        c.session is not None
        and c.session.kind == "panel"
        and not core.settings.settings.pinOnPanel
    ):
        return
    require_owner(core, c)


async def verify_pin_for(core: RoomCore, c: Client, pin: str) -> None:
    """Checks a PIN sent with an owner action, and unlocks owner actions for this client."""
    await core.auth.require_pin(pin, c.ip)
    core.auth.unlock_owner(c.session)


def set_session_cookie(response: Response, token: str, secure: bool, max_age_s: int) -> None:
    response.set_cookie(
        COOKIE,
        token,
        max_age=max_age_s,
        path="/api",
        httponly=True,
        samesite="strict",
        secure=secure,
    )


def clear_session_cookie(response: Response, secure: bool) -> None:
    response.delete_cookie(COOKIE, path="/api", httponly=True, samesite="strict", secure=secure)


class SecurityMiddleware:
    """Origin checks for unsafe methods, security headers and `no-store` for the API."""

    def __init__(self, app: ASGIApp, allowed_origins: tuple[str, ...]) -> None:
        self.app = app
        self.allowed = allowed_origins

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        request = Request(scope)
        path: str = scope.get("path", "")
        if request.method not in SAFE_METHODS and not origin_allowed(request, self.allowed):
            response = JSONResponse(
                {"code": "forbidden", "message": "Request from another site refused."},
                status_code=403,
            )
            for k, v in _header_items(path):
                response.headers[k] = v
            await response(scope, receive, send)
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


Handler = Callable[[Request], Awaitable[Response]]
