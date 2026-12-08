"""
Shared adapter contract tests (CLAUDE.md §7, roadmap Phase 5).

Every light adapter must pass these, whatever hardware is behind it. Phase 5 has two: the
`simulated` adapter and the `unavailable` stand-in for hardware support not built yet. The Phase 7
adapters (BroadLink IR, Govee BLE, the RF bridge) join `ADAPTERS` below with a fake transport for
CI, and run against real devices under `-m hardware`.

The rules:

1. An adapter names itself with a known adapter name and says whether it is simulated.
2. `start()` and `stop()` return promptly and can be repeated.
3. `send()` either succeeds or raises `AdapterError` with a delivery code: never anything else.
4. A device the adapter reports unreachable never gets a successful send, and the failure is fast.
5. Read-back returns values within the contract's bounds, or fails with `AdapterError`.
6. Climate readings are `None` or within physical bounds.
7. Availability changes are announced to listeners.
"""

from __future__ import annotations

import asyncio
import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import TypeVar, get_args

import pytest

from roomos.adapters.base import AdapterError, DeviceCommand, LightAdapter, SendReport
from roomos.adapters.simulated import SimulatedAdapter
from roomos.adapters.unavailable import UnavailableAdapter
from roomos.domain.inventory import AdapterName, Inventory, load_inventory
from roomos.domain.lightlogic import LightValues
from roomos.models.contracts import Device, StatePatch

from .conftest import INVENTORY

DELIVERY_CODES = {"offline", "hub_offline", "timeout", "rejected"}
FAST_FAIL_S = 1.0
T = TypeVar("T")


async def outcome(call: Awaitable[T]) -> T | AdapterError:
    """The result, or the delivery error: both are allowed outcomes of a real transport."""
    try:
        return await asyncio.wait_for(call, 20)
    except AdapterError as e:
        return e


@dataclass
class Subject:
    adapter: LightAdapter
    devices: list[Device]
    #: Makes one device unreachable, if the adapter can be told to (simulated faults).
    make_unreachable: Callable[[Device], None] | None = None


def _inventory() -> Inventory:
    return load_inventory(INVENTORY)


def simulated() -> Subject:
    inv = _inventory()
    adapter = SimulatedAdapter(inv, latency_scale=0, seed=3)
    devices = [inv.to_device(d) for d in inv.devices if d.adapter == "simulated"]

    def unreachable(device: Device) -> None:
        adapter.set_fault(device.id, offline=True)

    return Subject(adapter, devices, unreachable)


def unavailable() -> Subject:
    inv = _inventory()
    return Subject(UnavailableAdapter("broadlink_ir"), [inv.to_device(d) for d in inv.devices])


ADAPTERS: dict[str, Callable[[], Subject]] = {
    "simulated": simulated,
    "unavailable": unavailable,
}


@pytest.fixture(params=list(ADAPTERS))
def subject(request: pytest.FixtureRequest) -> Subject:
    factory: Callable[[], Subject] = ADAPTERS[request.param]
    return factory()


#: A request every light supports.
TURN_ON = StatePatch.model_validate({"power": True})


async def test_identifies_itself(subject: Subject) -> None:
    a = subject.adapter
    assert a.name in get_args(AdapterName)
    assert isinstance(a.simulated, bool)
    assert a.simulated == (a.name == "simulated")


async def test_start_and_stop_are_prompt_and_repeatable(subject: Subject) -> None:
    a = subject.adapter
    for _ in range(2):
        await asyncio.wait_for(a.start(), 2)
    for _ in range(2):
        await asyncio.wait_for(a.stop(), 2)


async def test_send_succeeds_or_raises_a_delivery_error(subject: Subject) -> None:
    for device in subject.devices:
        result = await outcome(subject.adapter.send(DeviceCommand(device, TURN_ON)))
        if isinstance(result, AdapterError):
            assert result.code in DELIVERY_CODES, (device.id, result.code)
            assert result.message
        else:
            assert isinstance(result, SendReport)


async def test_unreachable_devices_fail_fast_and_never_succeed(subject: Subject) -> None:
    a = subject.adapter
    if subject.make_unreachable is not None:
        for device in subject.devices:
            subject.make_unreachable(device)
    for device in subject.devices:
        assert not a.device_reachable(device), device.id
        start = time.perf_counter()
        with pytest.raises(AdapterError) as exc:
            await asyncio.wait_for(a.send(DeviceCommand(device, TURN_ON)), 5)
        assert exc.value.code in {"offline", "hub_offline"}
        assert time.perf_counter() - start < FAST_FAIL_S


async def test_read_back_is_bounded_or_fails_cleanly(subject: Subject) -> None:
    for device in subject.devices:
        if device.feedback != "readback":
            continue
        v = await outcome(subject.adapter.read_back(device))
        if isinstance(v, AdapterError):
            assert v.code in DELIVERY_CODES
            continue
        assert isinstance(v, LightValues)
        assert 0 <= v.brightness <= 100
        assert 1500 <= v.colorTemp <= 9000
        assert all(0 <= c <= 255 for c in (v.color.r, v.color.g, v.color.b))


async def test_climate_is_none_or_physical(subject: Subject) -> None:
    inv = _inventory()
    for s in inv.sensors:
        sensor = inv.to_sensor(s)
        reading = await asyncio.wait_for(subject.adapter.read_climate(sensor), 20)
        if reading is not None:
            assert -20 <= reading.temperature_c <= 60
            assert 0 <= reading.humidity <= 100


async def test_availability_changes_are_announced(subject: Subject) -> None:
    if subject.make_unreachable is None:
        pytest.skip("this adapter's availability never changes")
    calls: list[int] = []
    subject.adapter.on_availability(lambda: calls.append(1))
    subject.make_unreachable(subject.devices[0])
    assert calls


async def test_unavailable_adapter_never_transmits() -> None:
    """Hardware support that is not built yet must not pretend: every send fails."""
    s = unavailable()
    for device in s.devices:
        assert not s.adapter.hub_online(device.hubId or "")
        with pytest.raises(AdapterError) as exc:
            await s.adapter.send(DeviceCommand(device, TURN_ON))
        assert exc.value.code == "hub_offline"
        assert "Nothing was sent" in exc.value.message
