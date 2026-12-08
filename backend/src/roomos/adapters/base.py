"""
The adapter interface. Every transport (simulated, BroadLink IR, Govee BLE, RF bridge…) implements
it, so the command queues, scenes and routines never know which hardware is behind a device.

Phase 5 ships the `simulated` adapter and an `unavailable` adapter that represents hardware support
not built yet (Phase 7). No adapter sends a speculative hardware command.
"""

from __future__ import annotations

from abc import ABC, abstractmethod
from collections.abc import Callable
from dataclasses import dataclass, field

from ..domain.lightlogic import LightValues
from ..models.contracts import Device, ErrorCode, Sensor, StatePatch


class AdapterError(Exception):
    """A delivery failure. `code` is offline, hub_offline, timeout or rejected."""

    def __init__(self, code: ErrorCode, message: str) -> None:
        super().__init__(message)
        self.code: ErrorCode = code
        self.message = message


@dataclass(frozen=True)
class DeviceCommand:
    device: Device
    #: Normalised patch (values already snapped to the device's capabilities).
    patch: StatePatch
    #: Toggle-only power: press the power button once. Decided by the command service from the
    #: believed state, never blindly.
    toggle_power: bool = False


@dataclass
class SendReport:
    notes: list[str] = field(default_factory=list)


@dataclass(frozen=True)
class ClimateValues:
    temperature_c: float
    humidity: float


#: Called when hub or device availability changes (the registry refreshes `online`).
AvailabilityListener = Callable[[], None]


class LightAdapter(ABC):
    name: str
    simulated: bool

    def __init__(self) -> None:
        self._listeners: list[AvailabilityListener] = []

    def on_availability(self, fn: AvailabilityListener) -> None:
        self._listeners.append(fn)

    def _availability_changed(self) -> None:
        for fn in self._listeners:
            fn()

    async def start(self) -> None:  # noqa: B027 - optional hook
        """Connects to hubs. Must not block for long: availability may arrive later."""

    async def stop(self) -> None:  # noqa: B027 - optional hook
        """Disconnects cleanly."""

    @abstractmethod
    def hub_online(self, hub_id: str) -> bool: ...

    @abstractmethod
    def device_reachable(self, device: Device) -> bool:
        """Fast, local guess at whether a command could reach the device right now."""

    @abstractmethod
    async def send(self, cmd: DeviceCommand) -> SendReport:
        """Delivers one command. Raises AdapterError on failure."""

    async def read_back(self, device: Device) -> LightValues:
        """Reads the device's actual state (only for `feedback: readback`)."""
        raise AdapterError("rejected", f"{device.name} cannot report its state.")

    async def read_climate(self, sensor: Sensor) -> ClimateValues | None:
        """A climate reading, or None while the sensor cannot be reached."""
        return None

    def sensor_online(self, sensor: Sensor) -> bool:
        return False
