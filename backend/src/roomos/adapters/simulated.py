"""
Simulated adapter: lights, hubs and the climate sensor, all in software.

A port of the Phase 4 browser simulator's model. Each light has hidden physical values (its
"truth"). One-way devices (IR, RF) are never confirmed, and a missed IR/RF command or a press on the
light's own remote changes the truth without telling ROOM OS (drift). A read-back device reports
its truth. Latencies and fault rates are labelled simulation values, not measurements.

Everything this adapter does is simulated and is labelled `simulated: true` in the API.
"""

from __future__ import annotations

import asyncio
import math
import random
from collections.abc import Callable
from dataclasses import dataclass, replace
from datetime import datetime
from typing import Any

from ..domain.inventory import Inventory
from ..domain.lightlogic import LightValues, apply_to_values, js_round
from ..models.contracts import Device, Rgb, Sensor, StatePatch
from .base import AdapterError, ClimateValues, DeviceCommand, LightAdapter, SendReport

#: Simulated latencies in milliseconds (the browser simulator's values; not measurements).
SIM_LATENCY: dict[str, tuple[float, float]] = {
    "ir": (180, 60),
    "rf": (140, 50),
    "ble": (320, 160),
    "readback": (260, 120),
}
TIMEOUT_MS = 2500
OFFLINE_FAIL_FAST_MS = 400


@dataclass(frozen=True)
class SimFault:
    offline: bool = False
    failure_rate: float = 0.0
    miss_rate: float = 0.0
    readback_fail_rate: float = 0.0
    latency_factor: float = 1.0


def _default_values() -> LightValues:
    return LightValues(
        power=False,
        brightness=60,
        mode="white",
        color=Rgb(r=255, g=180, b=110),
        colorTemp=3000,
        effect=None,
    )


_M = 0xFFFFFFFF


def _hash(n: int) -> float:
    x = ((n & _M) ^ 0x9E3779B9) & _M
    x = (x * 0x85EBCA6B) & _M
    x ^= x >> 13
    x = (x * 0xC2B2AE35) & _M
    x ^= x >> 16
    return x / 4294967296


def _smooth_noise(t_ms: float, salt: int) -> float:
    h = t_ms / 3_600_000
    i = math.floor(h)
    f = h - i
    a = _hash(i * 31 + salt) * 2 - 1
    b = _hash((i + 1) * 31 + salt) * 2 - 1
    s = f * f * (3 - 2 * f)
    return a + (b - a) * s


def simulated_climate(
    t_ms: float, local: datetime, offset_c: float = 0.0, offset_h: float = 0.0
) -> ClimateValues:
    """Deterministic synthetic readings (the browser simulator's formula). Not the real room."""
    hour = local.hour + local.minute / 60
    daily = math.sin(((hour - 9) / 24) * 2 * math.pi)
    temperature = 20.6 + 1.4 * daily + 0.4 * _smooth_noise(t_ms, 1) + offset_c
    humidity = 46 - 5 * daily + 3 * _smooth_noise(t_ms, 2) + offset_h
    return ClimateValues(
        temperature_c=js_round(min(60, max(-20, temperature)) * 10) / 10,
        humidity=float(js_round(min(100, max(0, humidity)))),
    )


class SimulatedAdapter(LightAdapter):
    name = "simulated"
    simulated = True

    def __init__(
        self,
        inventory: Inventory,
        latency_scale: float = 1.0,
        seed: int = 1,
        local_time: Callable[[float], datetime] | None = None,
        now_ms: Callable[[], float] | None = None,
    ) -> None:
        super().__init__()
        self.latency_scale = latency_scale
        self.rng = random.Random(seed)  # noqa: S311 - simulation, not security
        self.truth: dict[str, LightValues] = {}
        self.faults: dict[str, SimFault] = {}
        self.hubs_online: dict[str, bool] = {
            h.id: True for h in inventory.hubs if h.adapter == "simulated"
        }
        self.sensor_faults: dict[str, bool] = {}
        self.climate_offset = (0.0, 0.0)
        self._local = local_time or (lambda ms: datetime.fromtimestamp(ms / 1000).astimezone())
        self._now = now_ms
        self.on_truth_change: Callable[[], None] = lambda: None
        for d in inventory.devices:
            if d.adapter != "simulated":
                continue
            init = d.simulation.initial if d.simulation else None
            self.truth[d.id] = (
                LightValues(
                    power=init.power,
                    brightness=init.brightness,
                    mode=init.mode,
                    color=init.color.model_copy(),
                    colorTemp=init.colorTemp,
                    effect=init.effect,
                )
                if init
                else _default_values()
            )

    # ---- persistence of the simulated room (the lights keep their state across restarts) --------
    def dump(self) -> dict[str, Any]:
        return {
            k: {
                **{
                    f: getattr(v, f) for f in ("power", "brightness", "mode", "colorTemp", "effect")
                },
                "color": v.color.model_dump(),
            }
            for k, v in self.truth.items()
        }

    def load(self, data: dict[str, Any]) -> None:
        for k, raw in data.items():
            if k not in self.truth or not isinstance(raw, dict):
                continue
            try:
                self.truth[k] = LightValues(
                    power=bool(raw["power"]),
                    brightness=int(raw["brightness"]),
                    mode=str(raw["mode"]),
                    color=Rgb.model_validate(raw["color"]),
                    colorTemp=int(raw["colorTemp"]),
                    effect=raw.get("effect"),
                )
            except (KeyError, TypeError, ValueError):
                continue

    # ---- timing ---------------------------------------------------------------------------------
    async def _delay(self, ms: float) -> None:
        await asyncio.sleep(max(0.0, ms * self.latency_scale) / 1000)

    def _latency(self, transport: str) -> float:
        base, jitter = SIM_LATENCY[
            "ble" if transport == "ble" else "rf" if transport == "rf" else "ir"
        ]
        return base + (self.rng.random() - 0.5) * 2 * jitter

    def fault(self, device_id: str) -> SimFault:
        return self.faults.get(device_id, SimFault())

    # ---- LightAdapter -----------------------------------------------------------------------------
    def hub_online(self, hub_id: str) -> bool:
        return self.hubs_online.get(hub_id, False)

    def device_reachable(self, device: Device) -> bool:
        hub_ok = device.hubId is None or self.hub_online(device.hubId)
        return hub_ok and not self.fault(device.id).offline

    async def send(self, cmd: DeviceCommand) -> SendReport:
        device = cmd.device
        fault = self.fault(device.id)
        hub_ok = device.hubId is None or self.hub_online(device.hubId)
        if not hub_ok or fault.offline:
            await self._delay(OFFLINE_FAIL_FAST_MS)
            if not hub_ok:
                raise AdapterError("hub_offline", f"{device.hubId} is not connected (simulated).")
            raise AdapterError("offline", f"{device.name} is offline (simulated).")
        await self._delay(self._latency(device.transport) * fault.latency_factor)
        if self.rng.random() < fault.failure_rate:
            await self._delay(TIMEOUT_MS)
            raise AdapterError("timeout", f"{device.name} did not respond (simulated timeout).")

        truth = self.truth.setdefault(device.id, _default_values())
        physical: StatePatch | None = cmd.patch
        if device.capabilities.power.mode == "toggle" and cmd.patch.power is not None:
            rest = cmd.patch.fields()
            rest.pop("power", None)
            if cmd.toggle_power:
                rest["power"] = not truth.power
            physical = StatePatch.model_validate(rest) if rest else None
        reached = device.feedback == "readback" or self.rng.random() >= fault.miss_rate
        if reached and physical is not None:
            self.truth[device.id] = apply_to_values(truth, physical)
            self.on_truth_change()
        return SendReport()

    async def read_back(self, device: Device) -> LightValues:
        base, jitter = SIM_LATENCY["readback"]
        await self._delay(base + (self.rng.random() - 0.5) * 2 * jitter)
        fault = self.fault(device.id)
        if fault.offline or self.rng.random() < fault.readback_fail_rate:
            raise AdapterError("timeout", "Reading the state back failed (simulated).")
        return self.truth[device.id]

    def sensor_online(self, sensor: Sensor) -> bool:
        hub_ok = sensor.hubId is None or self.hub_online(sensor.hubId)
        return hub_ok and not self.sensor_faults.get(sensor.id, False)

    async def read_climate(self, sensor: Sensor) -> ClimateValues | None:
        if not self.sensor_online(sensor):
            return None
        now = self._now() if self._now else datetime.now().timestamp() * 1000
        return self.climate_at(now)

    def climate_at(self, t_ms: float) -> ClimateValues:
        oc, oh = self.climate_offset
        return simulated_climate(t_ms, self._local(t_ms), oc, oh)

    # ---- simulation controls (tests and development only; no API endpoint) ----------------------
    def set_fault(self, device_id: str, **changes: Any) -> None:
        self.faults[device_id] = replace(self.fault(device_id), **changes)
        self._availability_changed()

    def clear_faults(self) -> None:
        self.faults.clear()
        for k in self.hubs_online:
            self.hubs_online[k] = True
        self.sensor_faults.clear()
        self._availability_changed()

    def set_hub_online(self, hub_id: str, online: bool) -> None:
        self.hubs_online[hub_id] = online
        self._availability_changed()

    def set_sensor_online(self, sensor_id: str, online: bool) -> None:
        self.sensor_faults[sensor_id] = not online
        self._availability_changed()

    def physical_remote(self, device: Device, patch: StatePatch) -> None:
        """Someone used the light's own remote: the light changes, ROOM OS is not told."""
        truth = self.truth[device.id]
        p = patch
        if device.capabilities.power.mode == "toggle" and patch.power is not None:
            p = StatePatch.model_validate({**patch.fields(), "power": not truth.power})
        self.truth[device.id] = apply_to_values(truth, p)
        self.on_truth_change()
