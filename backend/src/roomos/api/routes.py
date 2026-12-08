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
    AuthStatus,
    ChangePinRequest,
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
    PinRequest,
    PinResult,
    RoomVersionInfo,
    Routine,
    RoutineRun,
    Scene,
    SceneActivation,
    SessionInfo,
    Settings,
    SetupData,
    SignInRequest,
    SourceRequest,
    StateCorrection,
    SystemStatus,
    UpdateInfo,
)
from ..models.events import Snapshot
from ..models.room import RoomManifest
from ..services.auth import SESSION_IDLE_MS
from ..timeutil import iso_from_ms, ms_from_iso
from .security import (
    Client,
    RateLimiter,
    clear_session_cookie,
    core_of,
    require_owner,
    require_settings_access,
    resolve_client,
    set_session_cookie,
    verify_pin_for,
)

ERRORS: dict[int | str, dict[str, Any]] = {
    401: {"model": ApiErrorBody, "description": "Not signed in"},
    403: {"model": ApiErrorBody, "description": "PIN required, wrong or locked"},
    404: {"model": ApiErrorBody},
    409: {"model": ApiErrorBody},
    422: {"model": ApiErrorBody, "description": "Invalid or unsupported request"},
    429: {"model": ApiErrorBody, "description": "Too many requests"},
}

router = APIRouter(prefix="/api/v1", responses=ERRORS)
command_limiter = RateLimiter(rate_per_s=20, burst=40)

DeviceIdPath = Annotated[str, Path(pattern=r"^[A-Za-z0-9_-]{1,40}$")]
EntityIdPath = Annotated[str, Path(pattern=r"^[A-Za-z0-9_.:-]{1,64}$")]


async def client_dep(request: Request) -> Client:
    return await resolve_client(request)


async def optional_client_dep(request: Request) -> Client:
    return await resolve_client(request, required=False)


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


# ---- health and auth -------------------------------------------------------------------------------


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


def _auth_status(core: RoomCore, c: Client) -> AuthStatus:
    until = core.auth.owner_until_wall_ms(c.session)
    return AuthStatus(
        setupComplete=core.setup_complete,
        authenticated=c.session is not None or c.setup_mode,
        kind=c.kind if (c.session is not None or c.setup_mode) else None,
        ownerUntil=iso_from_ms(until) if until is not None else None,
        contractVersion=CONTRACT_VERSION,
    )


@router.get("/auth/status", response_model=AuthStatus, tags=["auth"])
async def auth_status(
    core: CoreDep, c: Annotated[Client, Depends(optional_client_dep)]
) -> Response:
    return out(_auth_status(core, c))


@router.post("/auth/session", response_model=AuthStatus, tags=["auth"])
async def sign_in(body: SignInRequest, request: Request, core: CoreDep) -> Response:
    """Makes this browser a trusted ROOM OS client (enter the owner PIN once)."""
    c = await resolve_client(request, required=False)
    if not core.setup_complete:
        raise ApiError("conflict", "Finish first-run setup on the ROOM OS touchscreen first.")
    await core.auth.require_pin(body.pin, c.ip)
    if c.session is not None:
        await core.auth.revoke(c.session.digest)
    token, session = await core.auth.create_session(body.kind)
    core.auth.unlock_owner(session)
    core.activity.write(
        "info", "security", f"A {'panel' if body.kind == 'panel' else 'personal device'} signed in."
    )
    c2 = Client(session=session, ip=c.ip, local=c.local, setup_mode=False)
    response = out(_auth_status(core, c2))
    set_session_cookie(
        response, token, core.config.secure_cookies, SESSION_IDLE_MS[body.kind] // 1000
    )
    return response


@router.delete("/auth/session", status_code=204, tags=["auth"])
async def sign_out(request: Request, core: CoreDep) -> Response:
    c = await resolve_client(request, required=False)
    if c.session is not None:
        await core.auth.revoke(c.session.digest)
    response = no_content()
    clear_session_cookie(response, core.config.secure_cookies)
    return response


@router.get("/auth/sessions", response_model=list[SessionInfo], tags=["auth"])
async def list_sessions(core: CoreDep, c: ClientDep) -> Response:
    require_owner(core, c)
    current = c.session.digest if c.session else None
    items = sorted(core.auth.sessions.values(), key=lambda s: -s.last_seen_ms)
    return out(
        [
            SessionInfo(
                id=s.public_id,
                kind=s.kind,
                createdAt=iso_from_ms(s.created_ms),
                lastSeenAt=iso_from_ms(s.last_seen_ms),
                current=s.digest == current,
            )
            for s in items
        ]
    )


@router.delete("/auth/sessions", status_code=204, tags=["auth"])
async def sign_out_others(core: CoreDep, c: ClientDep) -> Response:
    """Signs out every other screen and phone (for example after changing the PIN)."""
    require_owner(core, c)
    n = await core.auth.revoke_others(c.session.digest if c.session else None)
    core.activity.write("warn", "security", f"Signed out {n} other screen(s) and phone(s).")
    return no_content()


@router.post("/auth/pin", response_model=PinResult, tags=["auth"])
async def verify_pin(body: PinRequest, core: CoreDep, c: ClientDep) -> Response:
    """Checks the owner PIN. A correct PIN unlocks owner actions for 5 minutes."""
    ok = await core.auth.verify_pin(body.pin, c.ip)
    if ok:
        core.auth.unlock_owner(c.session)
    return out(PinResult(ok=ok))


@router.post("/auth/lock", status_code=204, tags=["auth"])
async def lock_owner(core: CoreDep, c: ClientDep) -> Response:
    core.auth.lock_owner(c.session)
    return no_content()


@router.put("/auth/pin", status_code=204, tags=["auth"])
async def change_pin(body: ChangePinRequest, core: CoreDep, c: ClientDep) -> Response:
    await verify_pin_for(core, c, body.currentPin)
    await core.change_pin(body.newPin)
    return no_content()


@router.post("/setup", response_model=AuthStatus, tags=["auth"])
async def complete_setup(body: SetupData, request: Request, core: CoreDep) -> Response:
    """First-run setup. Allowed once, from the ROOM OS touchscreen itself (by default)."""
    c = await resolve_client(request)
    if core.setup_complete:
        raise ApiError("conflict", "Setup is already complete.")
    await core.complete_setup(body)
    token, session = await core.auth.create_session("panel")
    core.auth.unlock_owner(session)
    response = out(
        _auth_status(core, Client(session=session, ip=c.ip, local=c.local, setup_mode=False))
    )
    set_session_cookie(
        response, token, core.config.secure_cookies, SESSION_IDLE_MS["panel"] // 1000
    )
    return response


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
    require_settings_access(core, c)
    return out(await core.settings.save_room(body))


@router.get("/room/versions", response_model=list[RoomVersionInfo], tags=["room"])
async def room_versions(core: CoreDep, c: ClientDep) -> Response:
    return out(core.settings.versions())


@router.post("/room/versions/{n}/restore", response_model=RoomManifest, tags=["room"])
async def restore_room(
    n: Annotated[int, Path(ge=1, le=1_000_000)], core: CoreDep, c: ClientDep
) -> Response:
    require_settings_access(core, c)
    return out(await core.settings.restore_room(n))


# ---- settings and system ------------------------------------------------------------------------------------


@router.put("/settings", response_model=Settings, tags=["settings"])
async def save_settings(body: Settings, core: CoreDep, c: ClientDep) -> Response:
    require_settings_access(core, c)
    saved = await core.settings.save_settings(body)
    core.routines.poke()
    return out(saved)


@router.put("/system/clock", response_model=SystemStatus, tags=["system"])
async def set_clock(body: ClockRequest, core: CoreDep, c: ClientDep) -> Response:
    """Sets ROOM OS time by hand (an offset; the OS clock is changed only from Phase 6)."""
    await verify_pin_for(core, c, body.pin)
    return out(core.set_clock(ms_from_iso(body.time)))


@router.get("/system/log", response_model=list[LogEntry], tags=["system"])
async def system_log(
    core: CoreDep, c: ClientDep, limit: Annotated[int, Query(ge=1, le=300)] = 100
) -> Response:
    return out(core.activity.recent(limit))


@router.get("/system/update", response_model=UpdateInfo, tags=["system"])
async def check_update(core: CoreDep, c: ClientDep) -> Response:
    return out(core.update_info())


@router.post("/system/update", response_model=UpdateInfo, tags=["system"])
async def apply_update(body: PinRequest, core: CoreDep, c: ClientDep) -> Response:
    await verify_pin_for(core, c, body.pin)
    return out(core.update_info())


@router.post("/system/restart", status_code=202, tags=["system"])
async def restart(body: PinRequest, request: Request, core: CoreDep, c: ClientDep) -> Response:
    """Restarts the ROOM OS service (in-process). Clients reconnect and resync."""
    await verify_pin_for(core, c, body.pin)
    request.app.state.spawn(core.restart_service())
    return Response(status_code=202)


@router.post("/system/shutdown", status_code=202, tags=["system"])
async def shutdown(body: PinRequest, core: CoreDep, c: ClientDep) -> Response:
    await verify_pin_for(core, c, body.pin)
    core.request_shutdown()
    return Response(status_code=202)


@router.post("/system/reset", status_code=202, tags=["system"])
async def reset_all(body: PinRequest, request: Request, core: CoreDep, c: ClientDep) -> Response:
    """Erases everything (PIN, sessions, scenes, routines, history) and starts first-run setup."""
    await verify_pin_for(core, c, body.pin)
    await core.reset_all()
    response = Response(status_code=202)
    clear_session_cookie(response, core.config.secure_cookies)
    return response


@router.get("/config", tags=["system"])
async def export_config(core: CoreDep, c: ClientDep) -> Response:
    """The configuration backup (scenes, routines, groups, room, settings, light names). No secrets."""
    require_settings_access(core, c)
    return out(core.export_config())


@router.put("/config", status_code=204, tags=["system"])
async def import_config(body: ImportRequest, core: CoreDep, c: ClientDep) -> Response:
    await verify_pin_for(core, c, body.pin)
    await core.import_config(body.config)
    return no_content()
