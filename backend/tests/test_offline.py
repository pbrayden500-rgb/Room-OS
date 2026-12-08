"""Offline-first: core control works with no network beyond this machine."""

from __future__ import annotations

import socket
from typing import Any

import pytest

from roomos.core.room_core import RoomCore

from .conftest import FakeTime, restart
from .helpers import send


@pytest.fixture
def no_network(monkeypatch: pytest.MonkeyPatch) -> list[Any]:
    """Fails any attempt to reach a host other than this machine."""
    attempts: list[Any] = []
    real_connect = socket.socket.connect
    real_getaddrinfo = socket.getaddrinfo

    def guarded_connect(self: socket.socket, address: Any) -> Any:
        host = address[0] if isinstance(address, tuple) else address
        if (
            isinstance(host, str)
            and host not in ("127.0.0.1", "::1", "localhost")
            and self.family != socket.AF_UNIX
        ):
            attempts.append(address)
            raise OSError("network disabled in this test")
        return real_connect(self, address)

    def guarded_getaddrinfo(host: Any, *args: Any, **kwargs: Any) -> Any:
        if host not in (None, "127.0.0.1", "::1", "localhost"):
            attempts.append(host)
            raise socket.gaierror("network disabled in this test")
        return real_getaddrinfo(host, *args, **kwargs)

    monkeypatch.setattr(socket.socket, "connect", guarded_connect)
    monkeypatch.setattr(socket, "getaddrinfo", guarded_getaddrinfo)
    return attempts


async def test_everything_works_without_internet(
    no_network: list[Any], core: RoomCore, fake_time: FakeTime
) -> None:
    send(core, "L-03", brightness=20)
    core.commands.set_all(False, "panel")
    await core.library.activate_scene("scene-relax", "panel")
    await core.commands.idle()
    await core.routines.run_now("routine-wake")
    await core.climate.read_now()
    fake_time.advance(150)
    await core.routines.tick()
    nc = await restart(core, fake_time)
    try:
        assert len(nc.registry.devices) == 7
    finally:
        await nc.stop()
    assert no_network == []  # nothing tried to reach the network
