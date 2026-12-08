"""Snapshot and WebSocket messages (docs/API_CONTRACT.md §5). Mirrors `frontend/src/contracts/api.ts`."""

from __future__ import annotations

from typing import Annotated, Literal

from pydantic import Field

from .contracts import (
    ClimateReading,
    CommandResult,
    Device,
    DeviceState,
    Group,
    LogEntry,
    Routine,
    RoutineRun,
    Scene,
    SceneActivation,
    Sensor,
    Settings,
    Strict_,
    SystemStatus,
)
from .room import RoomManifest


class Snapshot(Strict_):
    contractVersion: str
    devices: list[Device]
    states: list[DeviceState]
    sensors: list[Sensor]
    groups: list[Group]
    scenes: list[Scene]
    routines: list[Routine]
    room: RoomManifest
    settings: Settings
    system: SystemStatus
    climate: ClimateReading | None


class StateEvent(Strict_):
    type: Literal["state"]
    state: DeviceState


class CommandEvent(Strict_):
    type: Literal["command"]
    result: CommandResult


class DevicesEvent(Strict_):
    type: Literal["devices"]
    devices: list[Device]


class SensorsEvent(Strict_):
    type: Literal["sensors"]
    sensors: list[Sensor]


class GroupsEvent(Strict_):
    type: Literal["groups"]
    groups: list[Group]


class ScenesEvent(Strict_):
    type: Literal["scenes"]
    scenes: list[Scene]


class SceneActivatedEvent(Strict_):
    type: Literal["scene.activated"]
    activation: SceneActivation


class RoutinesEvent(Strict_):
    type: Literal["routines"]
    routines: list[Routine]


class RoutineRunEvent(Strict_):
    type: Literal["routine.run"]
    run: RoutineRun


class RoomEvent(Strict_):
    type: Literal["room"]
    room: RoomManifest


class SettingsEvent(Strict_):
    type: Literal["settings"]
    settings: Settings


class SystemEvent(Strict_):
    type: Literal["system"]
    system: SystemStatus


class ClimateEvent(Strict_):
    type: Literal["climate"]
    reading: ClimateReading | None


class LogEvent(Strict_):
    type: Literal["log"]
    entry: LogEntry


ApiEvent = Annotated[
    StateEvent
    | CommandEvent
    | DevicesEvent
    | SensorsEvent
    | GroupsEvent
    | ScenesEvent
    | SceneActivatedEvent
    | RoutinesEvent
    | RoutineRunEvent
    | RoomEvent
    | SettingsEvent
    | SystemEvent
    | ClimateEvent
    | LogEvent,
    Field(discriminator="type"),
]


class WsSnapshotMessage(Strict_):
    """First message on every WebSocket connection: everything, as of event `seq`."""

    type: Literal["snapshot"]
    seq: int
    #: ROOM OS time in ms since the epoch when the snapshot was taken (clients derive clock offset).
    serverTime: float
    snapshot: Snapshot


class WsEventMessage(Strict_):
    """Every later message: one event. `seq` rises by one each time; a gap means events were missed."""

    seq: int
    event: ApiEvent


class WsPong(Strict_):
    type: Literal["pong"]
    serverTime: float
