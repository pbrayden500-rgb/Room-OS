"""
Service configuration, read once from environment variables (prefix `ROOMOS_`).

Nothing secret lives here or in the repository: on the Pi, `/etc/room-os/room-os.env` sets these
values (Phase 6). Defaults are for local development in simulation mode.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Literal

REPO_ROOT = Path(__file__).resolve().parents[3]

#: Loopback, private IPv4 (RFC 1918), IPv4 link-local, IPv6 unique-local and link-local.
DEFAULT_NETWORKS: tuple[str, ...] = (
    "127.0.0.0/8",
    "::1/128",
    "10.0.0.0/8",
    "172.16.0.0/12",
    "192.168.0.0/16",
    "169.254.0.0/16",
    "fc00::/7",
    "fe80::/10",
)

ClockTrustMode = Literal["system", "host", "untrusted"]


def _env(name: str, default: str) -> str:
    return os.environ.get(f"ROOMOS_{name}", default)


def _bool(name: str, default: bool) -> bool:
    raw = os.environ.get(f"ROOMOS_{name}")
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


def _list(name: str, default: tuple[str, ...]) -> tuple[str, ...]:
    raw = os.environ.get(f"ROOMOS_{name}")
    if raw is None:
        return default
    return tuple(i.strip() for i in raw.split(",") if i.strip())


def _float(name: str, default: float) -> float:
    raw = os.environ.get(f"ROOMOS_{name}")
    return default if raw is None else float(raw)


@dataclass(frozen=True)
class AppConfig:
    #: Directory for the SQLite database (created if missing). `/var/lib/room-os` on the Pi.
    data_dir: Path = REPO_ROOT / "backend" / "var"
    #: Device inventory: hubs, devices, sensors and first-run groups, scenes and routines.
    inventory_path: Path = REPO_ROOT / "config" / "inventory" / "simulated-bedroom.json"
    #: Room manifest used on first start (zones, device mapping, lighting package).
    room_path: Path = REPO_ROOT / "config" / "room" / "bedroom.json"
    #: Built frontend to serve at `/` (optional; development uses the Vite server instead).
    static_dir: Path | None = None
    #: Private room artwork served at `/room-private/` (never part of a build or of Git).
    #: `/var/lib/room-os/room-private` on the Pi; development uses the git-ignored folder.
    room_assets_dir: Path = REPO_ROOT / "frontend" / "room-private"
    #: Development default: this machine only. The Pi sets 0.0.0.0 so phones and computers on
    #: the home network can connect (they are still checked against `allowed_networks`).
    host: str = "127.0.0.1"
    port: int = 8000
    #: system: trust NTP or the battery-backed RTC (Pi); host: trust the host clock (development);
    #: untrusted: never trust it until the owner sets the time (tests).
    clock_trust: ClockTrustMode = "host"
    #: IANA time zone for routines. Empty: the host's local time zone.
    timezone: str = ""
    #: Multiplies every simulated delay (tests use 0).
    sim_latency_scale: float = 1.0
    #: Seed for simulated faults and latency (deterministic runs).
    sim_seed: int = 1
    #: Client addresses that may use ROOM OS (CIDR list). Default: loopback and the private,
    #: link-local and unique-local ranges of a home network. Never the public internet.
    allowed_networks: tuple[str, ...] = DEFAULT_NETWORKS
    #: Extra host names accepted in the Host header, besides IP addresses, `localhost` and this
    #: machine's own name (`<hostname>`, `<hostname>.local`).
    allowed_hosts: tuple[str, ...] = ()
    #: Extra origins allowed for state-changing requests and WebSockets (development only).
    allowed_origins: tuple[str, ...] = ()
    #: Seconds between read-back polls of devices that can report state. 0 disables polling.
    readback_interval_s: float = 30.0
    #: Seconds between climate readings.
    climate_interval_s: float = 60.0
    #: Run the routine loop, climate readings and maintenance in the background. Unit tests turn
    #: this off and drive each step themselves.
    run_background: bool = True
    log_level: str = "INFO"
    #: Human-readable logs instead of JSON lines (development).
    log_pretty: bool = False
    extra: dict[str, str] = field(default_factory=dict)

    @property
    def db_path(self) -> Path:
        return self.data_dir / "room-os.db"

    @staticmethod
    def from_env() -> AppConfig:
        raw_trust = _env("CLOCK_TRUST", "host")
        trust: ClockTrustMode
        if raw_trust == "system":
            trust = "system"
        elif raw_trust == "host":
            trust = "host"
        elif raw_trust == "untrusted":
            trust = "untrusted"
        else:
            raise ValueError("ROOMOS_CLOCK_TRUST must be system, host or untrusted")
        static = _env("STATIC_DIR", "")
        origins = _list("ALLOWED_ORIGINS", ())
        defaults = AppConfig()
        return AppConfig(
            data_dir=Path(_env("DATA_DIR", str(defaults.data_dir))),
            inventory_path=Path(_env("INVENTORY", str(defaults.inventory_path))),
            room_path=Path(_env("ROOM", str(defaults.room_path))),
            static_dir=Path(static) if static else None,
            room_assets_dir=Path(_env("ROOM_ASSETS_DIR", str(defaults.room_assets_dir))),
            host=_env("HOST", defaults.host),
            port=int(_env("PORT", str(defaults.port))),
            clock_trust=trust,
            timezone=_env("TIMEZONE", ""),
            sim_latency_scale=_float("SIM_LATENCY_SCALE", 1.0),
            sim_seed=int(_env("SIM_SEED", "1")),
            allowed_networks=_list("ALLOWED_NETWORKS", DEFAULT_NETWORKS),
            allowed_hosts=_list("ALLOWED_HOSTS", ()),
            allowed_origins=origins,
            readback_interval_s=_float("READBACK_INTERVAL", 30.0),
            climate_interval_s=_float("CLIMATE_INTERVAL", 60.0),
            log_level=_env("LOG_LEVEL", "INFO").upper(),
            log_pretty=_bool("LOG_PRETTY", False),
        )
