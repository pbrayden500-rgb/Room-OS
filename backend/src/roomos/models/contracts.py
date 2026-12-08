"""
ROOM OS API contract: Pydantic v2 models.

These mirror the Zod schemas in `frontend/src/contracts/schemas.ts` field for field (camelCase
names are kept on purpose so the JSON is identical). From Phase 5 the backend's OpenAPI schema,
generated from these models, is the source of truth; the frontend's TypeScript types are generated
from it (`docs/api/openapi.json`, `frontend/src/contracts/openapi.d.ts`).

Rules, as in the Zod contract: every object rejects unknown keys and every number is bounded.
Integers are strict (no strings, booleans or floats).
"""

from __future__ import annotations

import re
from datetime import datetime
from typing import Annotated, Any, ClassVar, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    SerializerFunctionWrapHandler,
    Strict,
    StrictBool,
    StrictInt,
    StringConstraints,
    model_serializer,
    model_validator,
)

CONTRACT_VERSION = "0.3.0"


def _optional_not_null(schema: dict[str, Any], cls: type[BaseModel]) -> None:
    """JSON Schema: an optional field is `T`, not `T | null` (unless listed in `_nullable`)."""
    nullable: frozenset[str] = getattr(cls, "_nullable", frozenset())
    props = schema.get("properties", {})
    for name, info in cls.model_fields.items():
        key = info.alias or name
        prop = props.get(key)
        if prop is None or info.is_required() or name in nullable:
            continue
        variants = prop.get("anyOf")
        if isinstance(variants, list):
            rest = [v for v in variants if v != {"type": "null"}]
            if len(rest) == 1:
                del prop["anyOf"]
                prop.update(rest[0])
            else:
                prop["anyOf"] = rest
        if prop.get("default", 0) is None:
            del prop["default"]


class Strict_(BaseModel):
    """
    Base for every contract object. Unknown keys are rejected. An optional field (one with a
    default) may be left out but not sent as null, and is left out of the output when it has no
    value, exactly like Zod's `.optional()`. `_nullable` names optional fields where an explicit
    null means something (`StatePatch.effect: null` clears the effect).
    """

    model_config = ConfigDict(
        extra="forbid",
        json_schema_extra=_optional_not_null,
        # Output has the same shape as input (the serializer only drops unset optionals), so
        # one schema serves both directions and OpenAPI has no -Input/-Output pairs.
        json_schema_mode_override="validation",
    )
    _nullable: ClassVar[frozenset[str]] = frozenset()

    @model_validator(mode="after")
    def _no_null_optionals(self) -> Any:
        fields = type(self).model_fields
        for name in self.model_fields_set:
            if name in self._nullable or fields[name].is_required():
                continue
            if getattr(self, name) is None:
                raise ValueError(f"{fields[name].alias or name} may be left out but not null")
        return self

    @model_serializer(mode="wrap")
    def _drop_unset_optionals(self, handler: SerializerFunctionWrapHandler) -> Any:
        data = handler(self)
        if not isinstance(data, dict):
            return data
        fields = type(self).model_fields
        for name, info in fields.items():
            key = info.alias if info.alias and info.serialization_alias is None else name
            key = info.serialization_alias or key
            if info.is_required() or key not in data or data[key] is not None:
                continue
            if name in self._nullable and name in self.model_fields_set:
                continue
            del data[key]
        return data


# ---- Primitives ---------------------------------------------------------------------------------

_ISO_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})$")


def _check_iso(value: str) -> str:
    if not _ISO_RE.match(value):
        raise ValueError("Expected an ISO 8601 date and time with an offset")
    try:
        datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError as exc:  # e.g. month 13
        raise ValueError("Invalid date or time") from exc
    return value


DeviceId = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{1,40}$")]
EntityId = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_.:-]{1,64}$")]
IsoTime = Annotated[str, StringConstraints(max_length=40), AfterValidator(_check_iso)]
HHMM = Annotated[str, StringConstraints(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")]
Percent = Annotated[StrictInt, Field(ge=0, le=100)]
Kelvin = Annotated[StrictInt, Field(ge=1500, le=9000)]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]
Byte = Annotated[StrictInt, Field(ge=0, le=255)]
Num = Annotated[float, Strict()]


class Rgb(Strict_):
    r: Byte
    g: Byte
    b: Byte


Transport = Literal["ir", "ble", "rf", "wifi", "wired"]
StateFeedback = Literal["none", "readback"]
Confidence = Literal["confirmed", "assumed", "unknown"]
CommandSource = Literal[
    "panel", "phone", "tablet", "desktop", "scene", "routine", "master", "system"
]
StateSource = Literal[
    "panel",
    "phone",
    "tablet",
    "desktop",
    "scene",
    "routine",
    "master",
    "system",
    "initial",
    "restart",
    "readback",
    "correction",
]
ProfileStatus = Literal["provisional", "verified"]
ErrorCode = Literal[
    "offline",
    "hub_offline",
    "timeout",
    "rejected",
    "unsupported",
    "invalid",
    "state_unknown",
    "not_found",
    "forbidden",
    "conflict",
    "unauthenticated",
    "rate_limited",
]


class ApiErrorBody(Strict_):
    code: ErrorCode
    message: Annotated[str, StringConstraints(max_length=240)]


# ---- Devices ------------------------------------------------------------------------------------


class NamedColor(Strict_):
    name: Annotated[str, StringConstraints(min_length=1, max_length=24)]
    rgb: Rgb


class Effect(Strict_):
    id: Annotated[str, StringConstraints(pattern=r"^[a-z0-9-]{1,32}$")]
    name: Annotated[str, StringConstraints(min_length=1, max_length=32)]
    animated: StrictBool


class PowerCapability(Strict_):
    mode: Literal["discrete", "toggle"]


class BrightnessCapability(Strict_):
    mode: Literal["continuous", "stepped"]
    min: Percent
    max: Percent
    steps: Annotated[StrictInt, Field(ge=2, le=100)] | None = None


class ColorCapability(Strict_):
    mode: Literal["rgb", "presets"]
    presets: Annotated[list[NamedColor], Field(max_length=32)] | None = None


class ColorTempCapability(Strict_):
    mode: Literal["continuous", "presets"]
    minK: Kelvin
    maxK: Kelvin
    presets: Annotated[list[Kelvin], Field(max_length=8)] | None = None


class EffectsCapability(Strict_):
    list: Annotated[list[Effect], Field(min_length=1, max_length=64)]


class Capabilities(Strict_):
    power: PowerCapability
    brightness: BrightnessCapability | None = None
    color: ColorCapability | None = None
    colorTemp: ColorTempCapability | None = None
    effects: EffectsCapability | None = None


Alias = Annotated[str, StringConstraints(min_length=1, max_length=40)]


class Device(Strict_):
    id: DeviceId
    name: Name
    location: Annotated[str, StringConstraints(max_length=40)]
    kind: Literal["light"]
    controller: Annotated[str, StringConstraints(min_length=1, max_length=60)]
    model: Annotated[str, StringConstraints(max_length=80)]
    transport: Transport
    hubId: Annotated[str, StringConstraints(max_length=40)] | None
    feedback: StateFeedback
    capabilities: Capabilities
    profileStatus: ProfileStatus
    aliases: Annotated[list[Alias], Field(max_length=8)]
    groupIds: Annotated[list[EntityId], Field(max_length=16)]
    simulated: StrictBool
    notes: Annotated[str, StringConstraints(max_length=280)]


class DeviceUpdate(Strict_):
    name: Name | None = None
    location: Annotated[str, StringConstraints(max_length=40)] | None = None
    aliases: Annotated[list[Alias], Field(max_length=8)] | None = None


class Sensor(Strict_):
    id: DeviceId
    name: Name
    model: Annotated[str, StringConstraints(max_length=80)]
    hubId: Annotated[str, StringConstraints(max_length=40)] | None
    metrics: Annotated[list[Literal["temperature", "humidity"]], Field(min_length=1)]
    online: StrictBool
    simulated: StrictBool


LightMode = Literal["white", "color", "effect"]


class StatePatch(Strict_):
    """A requested change. Setting brightness, colour, white or an effect implies power on."""

    power: StrictBool | None = None
    brightness: Percent | None = None
    color: Rgb | None = None
    colorTemp: Kelvin | None = None
    #: `null` clears the effect.
    effect: Annotated[str, StringConstraints(max_length=32)] | None = None

    _nullable: ClassVar[frozenset[str]] = frozenset({"effect"})

    @model_validator(mode="after")
    def _not_empty(self) -> StatePatch:
        if not self.model_fields_set:
            raise ValueError("A patch must change something")
        return self

    def fields(self) -> dict[str, object]:
        """Only the fields the sender set (`effect: null` is meaningful)."""
        return self.model_dump(mode="json", include=self.model_fields_set)


class PendingCommand(Strict_):
    commandId: EntityId
    requested: StatePatch
    stage: Literal["queued", "sending", "verifying"]
    since: IsoTime


class StateError(Strict_):
    code: ErrorCode
    message: Annotated[str, StringConstraints(max_length=240)]
    at: IsoTime


class DeviceState(Strict_):
    """
    What ROOM OS believes about a light, and how it knows: confirmed (read back), assumed (sent,
    one-way or not read back) or unknown (no information, e.g. after a restart).
    """

    deviceId: DeviceId
    online: StrictBool
    power: StrictBool | None
    brightness: Percent | None
    mode: LightMode | None
    color: Rgb | None
    colorTemp: Kelvin | None
    effect: Annotated[str, StringConstraints(max_length=32)] | None
    confidence: Confidence
    source: StateSource
    updatedAt: IsoTime
    pending: PendingCommand | None
    lastError: StateError | None


# ---- Commands -----------------------------------------------------------------------------------


class CommandRequest(Strict_):
    deviceId: DeviceId
    patch: StatePatch
    source: CommandSource


class CommandAck(Strict_):
    commandId: EntityId
    deviceId: DeviceId
    status: Literal["pending"]


CommandStatus = Literal["confirmed", "assumed", "failed", "superseded"]


class CommandResult(Strict_):
    commandId: EntityId
    deviceId: DeviceId
    source: CommandSource
    status: CommandStatus
    error: ApiErrorBody | None
    note: Annotated[str, StringConstraints(max_length=240)] | None
    latencyMs: Annotated[StrictInt, Field(ge=0, le=120_000)]
    at: IsoTime


class StateCorrection(Strict_):
    """ "Set state" for one-way devices: corrects what ROOM OS believes; sends nothing."""

    power: StrictBool
    brightness: Percent | None = None
    color: Rgb | None = None
    colorTemp: Kelvin | None = None


class AllLightsRequest(Strict_):
    power: StrictBool
    source: CommandSource


# ---- Groups and scenes --------------------------------------------------------------------------

IconName = Annotated[str, StringConstraints(pattern=r"^[a-z0-9-]{1,32}$")]


class Group(Strict_):
    id: EntityId
    name: Name
    icon: IconName
    deviceIds: Annotated[list[DeviceId], Field(min_length=1, max_length=32)]


class SceneAction(Strict_):
    deviceId: DeviceId
    patch: StatePatch


class Scene(Strict_):
    id: EntityId
    name: Name
    icon: IconName
    builtIn: StrictBool
    favorite: StrictBool
    actions: Annotated[list[SceneAction], Field(min_length=1, max_length=32)]
    updatedAt: IsoTime
    lastUsedAt: IsoTime | None


class SceneResult(Strict_):
    deviceId: DeviceId
    commandId: EntityId | None
    outcome: Literal["sent", "skipped", "failed"]
    reason: Annotated[str, StringConstraints(max_length=240)] | None


class SceneActivation(Strict_):
    sceneId: EntityId
    at: IsoTime
    source: CommandSource
    results: list[SceneResult]


class SourceRequest(Strict_):
    source: CommandSource


# ---- Routines -----------------------------------------------------------------------------------

Weekday = Annotated[StrictInt, Field(ge=0, le=6)]  # 0 = Sunday
Days = Annotated[list[Weekday], Field(min_length=1, max_length=7)]


class TimeTrigger(Strict_):
    type: Literal["time"]
    time: HHMM
    days: Days


class SunTrigger(Strict_):
    type: Literal["sun"]
    event: Literal["sunrise", "sunset"]
    offsetMin: Annotated[StrictInt, Field(ge=-180, le=180)]
    days: Days


class SensorTrigger(Strict_):
    type: Literal["sensor"]
    metric: Literal["temperature", "humidity"]
    op: Literal["above", "below"]
    value: Annotated[Num, Field(ge=-20, le=100)]


class ManualTrigger(Strict_):
    type: Literal["manual"]


Trigger = Annotated[
    TimeTrigger | SunTrigger | SensorTrigger | ManualTrigger, Field(discriminator="type")
]


class TimeWindowCondition(Strict_):
    type: Literal["timeWindow"]
    from_: HHMM = Field(alias="from")
    to: HHMM

    model_config = ConfigDict(
        extra="forbid",
        populate_by_name=True,
        serialize_by_alias=True,
        json_schema_extra=_optional_not_null,
        json_schema_mode_override="validation",
    )


class AnyLightOnCondition(Strict_):
    type: Literal["anyLightOn"]
    value: StrictBool


class TemperatureCondition(Strict_):
    type: Literal["temperature"]
    op: Literal["above", "below"]
    value: Annotated[Num, Field(ge=-20, le=60)]


Condition = Annotated[
    TimeWindowCondition | AnyLightOnCondition | TemperatureCondition,
    Field(discriminator="type"),
]


class SceneRoutineAction(Strict_):
    type: Literal["scene"]
    sceneId: EntityId


class DeviceRoutineAction(Strict_):
    type: Literal["device"]
    deviceId: DeviceId
    patch: StatePatch


class AllOffAction(Strict_):
    type: Literal["allOff"]


class AllOnAction(Strict_):
    type: Literal["allOn"]


RoutineAction = Annotated[
    SceneRoutineAction | DeviceRoutineAction | AllOffAction | AllOnAction,
    Field(discriminator="type"),
]


class RoutineOptions(Strict_):
    catchUpMin: Annotated[StrictInt, Field(ge=0, le=60)]
    skipNext: StrictBool
    pausedUntil: IsoTime | None


class Routine(Strict_):
    id: EntityId
    name: Name
    enabled: StrictBool
    trigger: Trigger
    conditions: Annotated[list[Condition], Field(max_length=8)]
    actions: Annotated[list[RoutineAction], Field(min_length=1, max_length=20)]
    options: RoutineOptions
    createdAt: IsoTime
    updatedAt: IsoTime


class RoutineRun(Strict_):
    id: EntityId
    routineId: EntityId
    routineName: Name
    at: IsoTime
    scheduledFor: IsoTime | None
    status: Literal["ran", "skipped", "missed", "held", "failed"]
    trigger: Literal["schedule", "sensor", "manual", "catch-up"]
    reason: Annotated[str, StringConstraints(max_length=240)] | None


# ---- Settings and system ------------------------------------------------------------------------


class NightDim(Strict_):
    enabled: StrictBool
    from_: HHMM = Field(alias="from")
    to: HHMM
    level: Annotated[StrictInt, Field(ge=5, le=100)]

    model_config = ConfigDict(
        extra="forbid",
        populate_by_name=True,
        serialize_by_alias=True,
        json_schema_extra=_optional_not_null,
        json_schema_mode_override="validation",
    )


class DisplaySettings(Strict_):
    brightness: Annotated[StrictInt, Field(ge=5, le=100)]
    sleepAfterWallSec: Annotated[StrictInt, Field(ge=0, le=3600)]
    sleepAfterBatterySec: Annotated[StrictInt, Field(ge=0, le=600)]
    dimBeforeSleep: StrictBool
    dimLevel: Annotated[StrictInt, Field(ge=5, le=60)]
    ambientClock: StrictBool
    ambientMinutes: Annotated[StrictInt, Field(ge=0, le=60)]
    nightDim: NightDim


class Units(Strict_):
    temperature: Literal["C", "F"]
    clock: Literal["12h", "24h"]


class SunSettings(Strict_):
    sunrise: HHMM
    sunset: HHMM
    source: Literal["simulated", "location"]


class Settings(Strict_):
    homeName: Name
    display: DisplaySettings
    units: Units
    pinOnPanel: StrictBool
    sun: SunSettings


class Hub(Strict_):
    id: Annotated[str, StringConstraints(max_length=40)]
    name: Annotated[str, StringConstraints(max_length=60)]
    transport: Transport
    online: StrictBool
    simulated: StrictBool
    note: Annotated[str, StringConstraints(max_length=200)]


class ClockStatus(Strict_):
    trusted: StrictBool
    #: ntp: network time; rtc: the Pi's battery-backed clock; manual: set by the owner;
    #: host: assumed correct because the host is a development machine; none: not trusted.
    source: Literal["ntp", "rtc", "manual", "host", "none"]
    #: ROOM OS time minus the client's clock, in ms. The server reports its manual offset from
    #: the host clock; the HTTP client replaces it with the measured difference to its own clock.
    offsetMs: StrictInt


class PowerStatus(Strict_):
    provider: Literal["wall", "simulated_battery"]
    source: Literal["wall", "battery"]
    batteryPercent: Annotated[StrictInt, Field(ge=0, le=100)] | None
    charging: StrictBool
    minutesRemaining: Annotated[StrictInt, Field(ge=0)] | None


class SystemStatus(Strict_):
    mode: Literal["simulation", "hardware"]
    version: Annotated[str, StringConstraints(max_length=40)]
    contractVersion: Annotated[str, StringConstraints(max_length=20)]
    clock: ClockStatus
    power: PowerStatus
    hubs: list[Hub]
    setupComplete: StrictBool
    pinSet: StrictBool
    routinesHeld: StrictBool
    startedAt: IsoTime


class ClimateReading(Strict_):
    sensorId: DeviceId
    at: IsoTime
    temperatureC: Annotated[Num, Field(ge=-20, le=60)]
    humidity: Annotated[Num, Field(ge=0, le=100)]
    simulated: StrictBool


LogCategory = Literal["command", "scene", "routine", "system", "drift", "device", "security"]


class LogEntry(Strict_):
    id: EntityId
    at: IsoTime
    level: Literal["info", "warn", "error"]
    category: LogCategory
    message: Annotated[str, StringConstraints(max_length=240)]
    deviceId: DeviceId | None


class UpdateInfo(Strict_):
    current: Annotated[str, StringConstraints(max_length=40)]
    available: Annotated[str, StringConstraints(max_length=40)] | None
    notes: Annotated[str, StringConstraints(max_length=500)]
    simulated: StrictBool


Pin = Annotated[str, StringConstraints(pattern=r"^\d{4,8}$")]


class SetupData(Strict_):
    homeName: Name
    ownerName: Annotated[str, StringConstraints(strip_whitespace=True, max_length=40)]
    pin: Pin
    temperatureUnit: Literal["C", "F"]
    clock: Literal["12h", "24h"]
    sleepAfterWallSec: Annotated[StrictInt, Field(ge=0, le=3600)]
    ambientClock: StrictBool


# ---- Auth and system requests -------------------------------------------------------------------

# A wrong-length PIN is still a wrong PIN (it counts as an attempt), so the bound is loose.
AnyPin = Annotated[str, StringConstraints(min_length=1, max_length=16)]


class PinRequest(Strict_):
    pin: AnyPin


class PinResult(Strict_):
    ok: StrictBool


class ChangePinRequest(Strict_):
    currentPin: AnyPin
    newPin: Pin


ClientKind = Literal["panel", "personal"]


class SignInRequest(Strict_):
    pin: AnyPin
    #: "panel": the wall touchscreen (the "PIN on the panel" setting applies to it).
    kind: ClientKind


class AuthStatus(Strict_):
    setupComplete: StrictBool
    authenticated: StrictBool
    kind: ClientKind | None
    #: Owner unlock (after a correct PIN) lasts until this time, sliding with each owner action.
    ownerUntil: IsoTime | None
    contractVersion: str


class SessionInfo(Strict_):
    id: Annotated[str, StringConstraints(max_length=16)]
    kind: ClientKind
    createdAt: IsoTime
    lastSeenAt: IsoTime
    current: StrictBool


class ClockRequest(Strict_):
    time: IsoTime
    pin: AnyPin


class RoomVersionInfo(Strict_):
    n: Annotated[StrictInt, Field(ge=1)]
    savedAt: IsoTime
    by: Annotated[str, StringConstraints(max_length=40)]


class ImportRequest(Strict_):
    pin: AnyPin
    #: The exported configuration document (format "room-os-config").
    config: dict[str, object]


class Health(Strict_):
    status: Literal["ok"]
    version: str
    contractVersion: str
    mode: Literal["simulation", "hardware"]
