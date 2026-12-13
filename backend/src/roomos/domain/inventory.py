"""
Device inventory: the installation's hubs, lights, sensors and first-run defaults, read from a JSON
file (`config/inventory/*.json`, or `/etc/room-os/inventory.json` on the Pi).

Nothing about the owner's seven provisional lights is hard-coded in the backend: the number of
devices, their capabilities and their adapters all come from this file. Capability profiles are
named once and shared by devices. The owner's later edits (names, locations, aliases, groups,
scenes, routines) live in the database and survive inventory changes.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Annotated, Literal

from pydantic import Field, StringConstraints, ValidationError, model_validator

from ..models.contracts import (
    Alias,
    Capabilities,
    Device,
    DeviceId,
    Group,
    LightMode,
    Name,
    Percent,
    ProfileStatus,
    Rgb,
    Routine,
    Scene,
    Sensor,
    StateFeedback,
    Strict_,
    Transport,
)

#: Adapters known to this build. Only `simulated` can drive devices in Phase 5; the others are
#: reserved names for Phase 7 and make their devices show as unavailable, sending nothing.
AdapterName = Literal[
    "simulated", "broadlink_ir", "govee_ble", "rf_bridge", "broadlink_sensor", "unavailable"
]
ProfileName = Annotated[str, StringConstraints(pattern=r"^[a-z0-9-]{1,48}$")]


class InventoryHub(Strict_):
    id: Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{1,40}$")]
    name: Annotated[str, StringConstraints(min_length=1, max_length=60)]
    transport: Transport
    adapter: AdapterName
    note: Annotated[str, StringConstraints(max_length=200)] = ""


class SimulatedValues(Strict_):
    power: bool
    brightness: Percent
    mode: LightMode
    color: Rgb
    colorTemp: Annotated[int, Field(ge=1500, le=9000)]
    effect: Annotated[str, StringConstraints(max_length=32)] | None


class DeviceSimulation(Strict_):
    #: The simulated light's physical starting values.
    initial: SimulatedValues | None = None
    #: Start with ROOM OS not knowing the state (exercises the "unknown" state).
    unknownAtStart: bool = False


class InventoryDevice(Strict_):
    id: DeviceId
    name: Name
    location: Annotated[str, StringConstraints(max_length=40)] = ""
    controller: Annotated[str, StringConstraints(min_length=1, max_length=60)]
    model: Annotated[str, StringConstraints(max_length=80)] = ""
    transport: Transport
    hubId: Annotated[str, StringConstraints(max_length=40)] | None
    feedback: StateFeedback
    profile: ProfileName | None = None
    capabilities: Capabilities | None = None
    profileStatus: ProfileStatus = "provisional"
    aliases: Annotated[list[Alias], Field(max_length=8)] = []
    adapter: AdapterName
    notes: Annotated[str, StringConstraints(max_length=280)] = ""
    simulation: DeviceSimulation | None = None

    @model_validator(mode="after")
    def _one_capability_source(self) -> InventoryDevice:
        if (self.profile is None) == (self.capabilities is None):
            raise ValueError(f"{self.id}: give either `profile` or `capabilities`")
        return self


class InventorySensor(Strict_):
    id: DeviceId
    name: Name
    model: Annotated[str, StringConstraints(max_length=80)] = ""
    hubId: Annotated[str, StringConstraints(max_length=40)] | None
    metrics: Annotated[list[Literal["temperature", "humidity"]], Field(min_length=1)]
    adapter: AdapterName


class InventoryDefaults(Strict_):
    groups: list[Group] = []
    scenes: list[Scene] = []
    routines: list[Routine] = []


class Inventory(Strict_):
    format: Literal["room-os-inventory"]
    formatVersion: Literal[1]
    name: Annotated[str, StringConstraints(min_length=1, max_length=80)]
    notes: Annotated[str, StringConstraints(max_length=1000)] = ""
    hubs: Annotated[list[InventoryHub], Field(max_length=16)] = []
    profiles: dict[ProfileName, Capabilities] = {}
    devices: Annotated[list[InventoryDevice], Field(max_length=64)]
    sensors: Annotated[list[InventorySensor], Field(max_length=16)] = []
    defaults: InventoryDefaults = InventoryDefaults()
    #: Earlier device ids and the device each became (stored scenes, groups, routines and room
    #: layouts that use an old id are rewritten on load instead of losing the light). Entries
    #: whose new id is not in this inventory are ignored.
    legacyIds: dict[DeviceId, DeviceId] = {}

    @model_validator(mode="after")
    def _references(self) -> Inventory:
        hub_ids = [h.id for h in self.hubs]
        if len(set(hub_ids)) != len(hub_ids):
            raise ValueError("Hub ids must be unique")
        ids = [d.id for d in self.devices] + [s.id for s in self.sensors]
        if len(set(ids)) != len(ids):
            raise ValueError("Device and sensor ids must be unique")
        names = [d.name.lower() for d in self.devices]
        if len(set(names)) != len(names):
            raise ValueError("Device names must be unique")
        for d in self.devices:
            if d.hubId is not None and d.hubId not in hub_ids:
                raise ValueError(f"{d.id}: unknown hub {d.hubId}")
            if d.profile is not None and d.profile not in self.profiles:
                raise ValueError(f"{d.id}: unknown profile {d.profile}")
        for s in self.sensors:
            if s.hubId is not None and s.hubId not in hub_ids:
                raise ValueError(f"{s.id}: unknown hub {s.hubId}")
        device_ids = {d.id for d in self.devices}
        for old, new in self.legacyIds.items():
            # A mapping to a device the owner later removed is ignored on load, not refused.
            if old in device_ids or old == new:
                raise ValueError(f"legacyIds: {old} → {new} must map a retired id to a new one")
        for g in self.defaults.groups:
            missing = [i for i in g.deviceIds if i not in device_ids]
            if missing:
                raise ValueError(f"Group {g.id} names unknown devices {missing}")
        return self

    def capabilities_of(self, d: InventoryDevice) -> Capabilities:
        if d.capabilities is not None:
            return d.capabilities
        assert d.profile is not None
        return self.profiles[d.profile]

    def to_device(self, d: InventoryDevice) -> Device:
        """The registry view of an inventory device (group membership is filled in later)."""
        return Device(
            id=d.id,
            name=d.name,
            location=d.location,
            kind="light",
            controller=d.controller,
            model=d.model,
            transport=d.transport,
            hubId=d.hubId,
            feedback=d.feedback,
            capabilities=self.capabilities_of(d),
            profileStatus=d.profileStatus,
            aliases=list(d.aliases),
            groupIds=[],
            simulated=d.adapter == "simulated",
            notes=d.notes,
        )

    def to_sensor(self, s: InventorySensor) -> Sensor:
        return Sensor(
            id=s.id,
            name=s.name,
            model=s.model,
            hubId=s.hubId,
            metrics=list(s.metrics),
            online=False,
            simulated=s.adapter == "simulated",
        )


class InventoryError(Exception):
    pass


def load_inventory(path: Path) -> Inventory:
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError as exc:
        raise InventoryError(f"Inventory file not found: {path}") from exc
    except json.JSONDecodeError as exc:
        raise InventoryError(f"Inventory file is not valid JSON: {path}: {exc}") from exc
    try:
        return Inventory.model_validate(raw)
    except ValidationError as exc:
        first = exc.errors()[0]
        where = ".".join(str(p) for p in first["loc"])
        raise InventoryError(f"Inventory file rejected at {where}: {first['msg']}") from exc
