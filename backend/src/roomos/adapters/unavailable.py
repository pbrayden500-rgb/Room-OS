"""
Placeholder for hardware adapters that are not part of this build (real hardware is Phase 7).

A device configured with `broadlink_ir`, `govee_ble`, `rf_bridge`, `broadlink_sensor` or
`unavailable` appears in ROOM OS, but as offline with unknown state, and every command fails
fast with `hub_offline`. Nothing is ever transmitted.
"""

from __future__ import annotations

from ..models.contracts import Device
from .base import AdapterError, DeviceCommand, LightAdapter, SendReport


class UnavailableAdapter(LightAdapter):
    simulated = False

    def __init__(self, name: str) -> None:
        super().__init__()
        self.name = name

    def hub_online(self, hub_id: str) -> bool:
        return False

    def device_reachable(self, device: Device) -> bool:
        return False

    async def send(self, cmd: DeviceCommand) -> SendReport:
        raise AdapterError(
            "hub_offline",
            f"Hardware support for {cmd.device.name} ({self.name}) is not part of this build yet. "
            "Nothing was sent.",
        )
