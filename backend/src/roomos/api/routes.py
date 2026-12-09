"""
REST endpoints under /api/v1 (docs/API_CONTRACT.md §4). Every body is validated by the Pydantic
contract models (unknown keys rejected, every number bounded). There is no endpoint that runs
commands, code or shell: every change is one of these typed actions.
"""

from __future__ import annotations

from typing import Annotated, Any

from fastapi import APIRouter, Depends, Path, Query, Request
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel

from .. import __version__
from ..core.errors import ApiError
from ..core.room_core import RoomCore
from ..models.contracts import (
    CONTRACT_VERSION,
    AllLightsRequest,
    ApiErrorBody,
    ClimateReading,
    ClockRequest,
    CommandAck,
    CommandRequest,
    Device,
    DeviceState,
    DeviceUpdate,
    Group,
    Health,
    ImportRequest,
    LogEntry,
    RoomVersionInfo,
    Routine,
    RoutineRun,
    Scene,
    SceneActivation,
    Settings,
    SourceRequest,
    StateCorrection,
    SystemStatus,
    UpdateInfo,
)
from ..models.events import Snapshot
from ..models.room import RoomManifest
from ..timeutil import ms_from_iso
from .security import Client, RateLimiter, core_of, resolve_client

ERRORS: dict[int | str, dict[str, Any]] = {
    403: {
        "model": ApiErrorBody,
        "description": "Refused: not from the local network, an unknown host name or another site",
    },
    404: {"model": ApiErrorBody},
    409: {"model": ApiErrorBody},
    422: {"model": ApiErrorBody, "description": "Invalid or unsupported request"},
    429: {"model": ApiErrorBody, "description": "Too many requests"},
}

router = APIRouter(prefix="/api/v1", responses=ERRORS)
command_limiter = RateLimiter(rate_per_s=20, burst=40)

DeviceIdPath = Annotated[str, Path(pattern=r"^[A-Za-z0-9_-]{1,40}$")]
EntityIdPath = Annotated[str, Path(pattern=r"^[A-Za-z0-9_.:-]{1,64}$")]


def client_dep(request: Request) -> Client:
    return resolve_client(request)


ClientDep = Annotated[Client, Depends(client_dep)]


def core_dep(request: Request) -> RoomCore:
    return core_of(request)


CoreDep = Annotated[RoomCore, Depends(core_dep)]


def out(
    data: BaseModel | list[BaseModel] | dict[str, Any] | list[Any], status: int = 200
) -> JSONResponse:
    if isinstance(data, BaseModel):
        content: Any = data.model_dump(mode="json", by_alias=True)
    elif isinstance(data, list):
        content = [
            d.model_dump(mode="json", by_alias=True) if isinstance(d, BaseModel) else d
            for d in data
        ]
    else:
        content = data
    return JSONResponse(content, status_code=status)


def no_content() -> Response:
    return Response(status_code=204)


# ---- health -------------------------------------------------------------------------------


@router.get("/health", response_model=Health, tags=["system"])
async def health(core: CoreDep) -> Response:
    return out(
        Health(
            status="ok",
            version=__version__,
            contractVersion=CONTRACT_VERSION,
            mode="simulation" if core.mode == "simulation" else "hardware",
        )
    )


# ---- snapshot ----------------------------------------------------------------------------------------


@router.get("/snapshot", response_model=Snapshot, tags=["sync"])
async def snapshot(core: CoreDep, c: ClientDep) -> Response:
    """Everything the UI needs. The WebSocket sends the same snapshot as its first message."""
    response = out(core.snapshot())
    response.headers["X-RoomOS-Seq"] = str(core.bus.seq)
    response.headers["X-RoomOS-Time"] = str(int(core.clock.now_ms()))
    return response


# ---- devices and commands ----------------------------------------------------------------------------


@router.post("/commands", response_model=CommandAck, status_code=202, tags=["devices"])
async def send_command(body: CommandRequest, core: CoreDep, c: ClientDep) -> Response:
    """Queues a command. Its outcome arrives as a `command` event on the WebSocket."""
    command_limiter.take(c.rate_key)
    return out(core.commands.send(body), 202)


@router.post("/commands/all", response_model=list[CommandAck], status_code=202, tags=["devices"])
async def set_all_lights(body: AllLightsRequest, core: CoreDep, c: ClientDep) -> Response:
    """All Lights On (restoring each light's last settings where supported) or Off."""
    command_limiter.take(c.rate_key, 4)
    return out(core.commands.set_all(body.power, body.source), 202)


@router.put("/devices/{device_id}/state", response_model=DeviceState, tags=["devices"])
async def correct_state(
    device_id: DeviceIdPath, body: StateCorrection, core: CoreDep, c: ClientDep
) -> Response:
    """“Set state” for a one-way light: corrects what ROOM OS believes. Nothing is sent."""
    return out(core.commands.correct_state(device_id, body))


@router.patch("/devices/{device_id}", response_model=Device, tags=["devices"])
async def update_device(
    device_id: DeviceIdPath, body: DeviceUpdate, core: CoreDep, c: ClientDep
) -> Response:
    return out(await core.registry.update_device(device_id, body))


# ---- groups and scenes ---------------------------------------------------------------------------------


def _same_id(path_id: str, body_id: str) -> None:
    if path_id != body_id:
        raise ApiError("invalid", "The id in the address and in the body differ.")


@router.put("/groups/{group_id}", response_model=Group, tags=["groups"])
async def save_group(group_id: EntityIdPath, body: Group, core: CoreDep, c: ClientDep) -> Response:
    _same_id(group_id, body.id)
    return out(await core.library.save_group(body))


@router.delete("/groups/{group_id}", status_code=204, tags=["groups"])
async def delete_group(group_id: EntityIdPath, core: CoreDep, c: ClientDep) -> Response:
    await core.library.delete_group(group_id)
    return no_content()


@router.put("/scenes/{scene_id}", response_model=Scene, tags=["scenes"])
async def save_scene(scene_id: EntityIdPath, body: Scene, core: CoreDep, c: ClientDep) -> Response:
    _same_id(scene_id, body.id)
    return out(await core.library.save_scene(body))


@router.delete("/scenes/{scene_id}", status_code=204, tags=["scenes"])
async def delete_scene(scene_id: EntityIdPath, core: CoreDep, c: ClientDep) -> Response:
    await core.library.delete_scene(scene_id)
    return no_content()


@router.post("/scenes/{scene_id}/activate", response_model=SceneActivation, tags=["scenes"])
async def activate_scene(
    scene_id: EntityIdPath, body: SourceRequest, core: CoreDep, c: ClientDep
) -> Response:
    command_limiter.take(c.rate_key, 4)
    return out(await core.library.activate_scene(scene_id, body.source))


# ---- routines --------------------------------------------------------------------------------------------


@router.get("/routines/runs", response_model=list[RoutineRun], tags=["routines"])
async def routine_runs(
    core: CoreDep, c: ClientDep, limit: Annotated[int, Query(ge=1, le=200)] = 20
) -> Response:
    return out(core.routines.recent_runs(limit))


@router.put("/routines/{routine_id}", response_model=Routine, tags=["routines"])
async def save_routine(
    routine_id: EntityIdPath, body: Routine, core: CoreDep, c: ClientDep
) -> Response:
    _same_id(routine_id, body.id)
    saved = await core.library.save_routine(body)
    core.routines.poke()
    return out(saved)


@router.delete("/routines/{routine_id}", status_code=204, tags=["routines"])
async def delete_routine(routine_id: EntityIdPath, core: CoreDep, c: ClientDep) -> Response:
    await core.library.delete_routine(routine_id)
    core.routines.poke()
    return no_content()


@router.post("/routines/{routine_id}/run", response_model=RoutineRun, tags=["routines"])
async def run_routine(routine_id: EntityIdPath, core: CoreDep, c: ClientDep) -> Response:
    command_limiter.take(c.rate_key, 4)
    return out(await core.routines.run_now(routine_id))


# ---- climate ----------------------------------------------------------------------------------------------


@router.get("/climate/history", response_model=list[ClimateReading], tags=["climate"])
async def climate_history(
    core: CoreDep, c: ClientDep, hours: Annotated[float, Query(ge=0, le=100_000)] = 24
) -> Response:
    """Oldest first. `hours` is clamped to 1–720; points are 10 min, 1 h or 3 h apart."""
    return out(await core.climate.history(hours))


# ---- room -------------------------------------------------------------------------------------------------


@router.put("/room", response_model=RoomManifest, tags=["room"])
async def save_room(body: RoomManifest, core: CoreDep, c: ClientDep) -> Response:
    return out(await core.settings.save_room(body))


@router.get("/room/versions", response_model=list[RoomVersionInfo], tags=["room"])
async def room_versions(core: CoreDep, c: ClientDep) -> Response:
    return out(core.settings.versions())


@router.post("/room/versions/{n}/restore", response_model=RoomManifest, tags=["room"])
async def restore_room(
    n: Annotated[int, Path(ge=1, le=1_000_000)], core: CoreDep, c: ClientDep
) -> Response:
    return out(await core.settings.restore_room(n))


# ---- settings and system ------------------------------------------------------------------------------------


@router.put("/settings", response_model=Settings, tags=["settings"])
async def save_settings(body: Settings, core: CoreDep, c: ClientDep) -> Response:
    saved = await core.settings.save_settings(body)
    core.routines.poke()
    return out(saved)


@router.put("/system/clock", response_model=SystemStatus, tags=["system"])
async def set_clock(body: ClockRequest, core: CoreDep, c: ClientDep) -> Response:
    """Sets ROOM OS time by hand (an offset; the OS clock is changed only from Phase 6)."""
    return out(core.set_clock(ms_from_iso(body.time)))


@router.get("/system/log", response_model=list[LogEntry], tags=["system"])
async def system_log(
    core: CoreDep, c: ClientDep, limit: Annotated[int, Query(ge=1, le=300)] = 100
) -> Response:
    return out(core.activity.recent(limit))


@router.get("/system/update", response_model=UpdateInfo, tags=["system"])
async def check_update(core: CoreDep, c: ClientDep) -> Response:
    return out(core.update_info())


@router.post("/system/restart", status_code=202, tags=["system"])
async def restart(request: Request, core: CoreDep, c: ClientDep) -> Response:
    """Restarts the ROOM OS service (in-process). Clients reconnect and resync."""
    request.app.state.spawn(core.restart_service())
    return Response(status_code=202)


@router.post("/system/shutdown", status_code=202, tags=["system"])
async def shutdown(core: CoreDep, c: ClientDep) -> Response:
    """Logged only until Phase 6: nothing is powered off."""
    core.request_shutdown()
    return Response(status_code=202)


@router.get("/config", tags=["system"])
async def export_config(core: CoreDep, c: ClientDep) -> Response:
    """The configuration backup (scenes, routines, groups, room, settings, light names). No secrets."""
    return out(core.export_config())


@router.put("/config", status_code=204, tags=["system"])
async def import_config(body: ImportRequest, core: CoreDep, c: ClientDep) -> Response:
    await core.import_config(body.config)
    return no_content()
