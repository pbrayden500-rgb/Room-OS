"""Shared fixtures: a controllable clock, temporary databases and a started RoomCore."""

from __future__ import annotations

import json
from collections.abc import AsyncIterator, Callable, Iterator
from dataclasses import dataclass, replace
from datetime import datetime
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

import pytest
from fastapi.testclient import TestClient

from roomos.api.app import create_app
from roomos.config import REPO_ROOT, AppConfig
from roomos.core.clock import ClockService
from roomos.core.room_core import RoomCore

TZ = "America/New_York"
INVENTORY = REPO_ROOT / "config" / "inventory" / "simulated-bedroom.json"


@dataclass
class FakeTime:
    """Wall and monotonic time the test controls (seconds)."""

    wall_s: float
    mono_s: float = 1000.0

    def wall(self) -> float:
        return self.wall_s

    def mono(self) -> float:
        return self.mono_s

    def advance(self, seconds: float) -> None:
        self.wall_s += seconds
        self.mono_s += seconds

    def jump(self, seconds: float) -> None:
        """The wall clock jumps (NTP correction); monotonic time does not."""
        self.wall_s += seconds

    def set_local(self, text: str) -> None:
        self.wall_s = datetime.fromisoformat(text).replace(tzinfo=ZoneInfo(TZ)).timestamp()


@pytest.fixture
def fake_time() -> FakeTime:
    # Wednesday 2026-12-09 06:58 in New York.
    t = FakeTime(0)
    t.set_local("2026-12-09T06:58:00")
    return t


@pytest.fixture
def config(tmp_path: Path) -> AppConfig:
    return AppConfig(
        data_dir=tmp_path / "data",
        sim_latency_scale=0,
        readback_interval_s=0,
        climate_interval_s=3600,
        timezone=TZ,
        run_background=False,
    )


def make_clock(fake: FakeTime, mode: str = "host") -> ClockService:
    return ClockService(mode, TZ, wall=fake.wall, monotonic=fake.mono)  # type: ignore[arg-type]


@pytest.fixture
async def core(config: AppConfig, fake_time: FakeTime) -> AsyncIterator[RoomCore]:
    c = RoomCore(config, clock=make_clock(fake_time))
    await c.start()
    yield c
    await c.stop()


async def restart(c: RoomCore, fake_time: FakeTime, **changes: Any) -> RoomCore:
    """Stops a core and starts a new one on the same database (a process restart)."""
    await c.stop()
    cfg = replace(c.config, **changes)
    nc = RoomCore(cfg, clock=make_clock(fake_time, changes.get("clock_trust", "host")))
    await nc.start()
    return nc


def write_inventory(tmp: Path, mutate: Callable[[dict[str, Any]], None]) -> Path:
    data = json.loads(INVENTORY.read_text())
    mutate(data)
    p = tmp / "inventory.json"
    p.write_text(json.dumps(data))
    return p


@pytest.fixture
def api_config(tmp_path: Path) -> AppConfig:
    return AppConfig(
        data_dir=tmp_path / "api-data",
        # Never the developer's real private room package.
        room_assets_dir=tmp_path / "room-private",
        sim_latency_scale=0,
        readback_interval_s=0,
        climate_interval_s=3600,
        timezone=TZ,
        run_background=True,
        # Starlette's test client always sends `Host: testserver` on WebSockets.
        allowed_hosts=("testserver",),
    )


#: The wall panel (this machine) and a phone on the home network.
PANEL = {"base_url": "http://127.0.0.1:8000", "client": ("127.0.0.1", 50000)}
PHONE = {"base_url": "http://192.168.1.20:8000", "client": ("192.168.1.50", 50001)}
#: A client on the internet, which ROOM OS must refuse even if a port were forwarded.
OUTSIDER = {"base_url": "http://203.0.113.9:8000", "client": ("198.51.100.7", 50002)}


@pytest.fixture
def panel(api_config: AppConfig) -> Iterator[TestClient]:
    """The wall panel (this machine). No PIN or sign-in exists."""
    app = create_app(api_config)
    with TestClient(app, **PANEL) as c:  # type: ignore[arg-type]
        yield c


def _sharing(panel: TestClient, **kwargs: Any) -> TestClient:
    """Another client of the same running app, on the app's event loop (the panel's portal)."""
    c = TestClient(panel.app, **kwargs)
    c.portal = panel.portal
    return c


def phone_for(panel: TestClient) -> TestClient:
    """A second client (a phone on the LAN) talking to the same running app."""
    return _sharing(panel, **PHONE)


def outsider_for(panel: TestClient) -> TestClient:
    """A client from outside the home network, talking to the same running app."""
    return _sharing(panel, **OUTSIDER)
