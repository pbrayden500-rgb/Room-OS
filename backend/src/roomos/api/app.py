"""FastAPI application: lifespan, error mapping, security middleware, OpenAPI and static files."""

from __future__ import annotations

import asyncio
import logging
from collections.abc import AsyncIterator, Coroutine
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.openapi.utils import get_openapi
from fastapi.responses import FileResponse, JSONResponse, Response
from pydantic import TypeAdapter
from starlette.exceptions import HTTPException as StarletteHTTPException

from .. import __version__
from ..config import AppConfig
from ..core.errors import ApiError
from ..core.room_core import RoomCore
from ..models.contracts import CONTRACT_VERSION
from ..models.events import ApiEvent, Snapshot, WsEventMessage, WsPong, WsSnapshotMessage
from . import routes, ws
from .security import AccessPolicy, SecurityMiddleware

log = logging.getLogger("roomos.api")

DESCRIPTION = """
The local ROOM OS service. Runs on the Raspberry Pi; no internet or cloud account is needed.

- REST under `/api/v1`; live events on the WebSocket `/api/v1/ws` (first message: a snapshot).
- Open to the trusted home network only: no PIN or account. Requests from other networks,
  unknown host names or other web sites are refused (403).
- Errors are `{code, message}` (`ApiErrorBody`).
- Simulated devices and readings carry `simulated: true`.
"""


def create_app(config: AppConfig | None = None, core: RoomCore | None = None) -> FastAPI:
    cfg = config or AppConfig.from_env()

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        room = core or RoomCore(cfg)
        app.state.core = room
        await room.start()
        log.info("ROOM OS ready", extra={"event": "api.ready", "mode": room.mode})
        try:
            yield
        finally:
            for t in list(app.state.tasks):
                t.cancel()
            await asyncio.gather(*app.state.tasks, return_exceptions=True)
            await room.stop()

    app = FastAPI(
        title="ROOM OS",
        version=__version__,
        description=DESCRIPTION,
        lifespan=lifespan,
        openapi_url="/api/v1/openapi.json",
        docs_url=None,  # the Swagger UI loads from a CDN; ROOM OS works offline
        redoc_url=None,
        separate_input_output_schemas=False,
    )
    app.state.tasks = set()

    def spawn(coro: Coroutine[Any, Any, Any]) -> None:
        t = asyncio.get_running_loop().create_task(coro)
        app.state.tasks.add(t)
        t.add_done_callback(app.state.tasks.discard)

    app.state.spawn = spawn
    policy = AccessPolicy.build(cfg.allowed_networks, cfg.allowed_hosts, cfg.allowed_origins)
    app.add_middleware(SecurityMiddleware, policy=policy)

    @app.exception_handler(ApiError)
    async def api_error(_: Request, exc: ApiError) -> Response:
        headers = {"Retry-After": str(exc.retry_after_s)} if exc.retry_after_s else None
        return JSONResponse(
            {"code": exc.code, "message": exc.message}, status_code=exc.status, headers=headers
        )

    @app.exception_handler(RequestValidationError)
    async def validation_error(_: Request, exc: RequestValidationError) -> Response:
        errors = exc.errors()
        first = errors[0] if errors else {"msg": "Invalid request", "loc": ()}
        where = ".".join(str(p) for p in first.get("loc", ()) if p not in ("body",))
        msg = str(first.get("msg", "Invalid request")).removeprefix("Value error, ")
        text = f"{where}: {msg}" if where else msg
        return JSONResponse({"code": "invalid", "message": text[:240]}, status_code=422)

    @app.exception_handler(StarletteHTTPException)
    async def http_error(_: Request, exc: StarletteHTTPException) -> Response:
        code = "not_found" if exc.status_code == 404 else "invalid"
        message = "Not found." if exc.status_code == 404 else str(exc.detail)[:240]
        return JSONResponse({"code": code, "message": message}, status_code=exc.status_code)

    @app.exception_handler(Exception)
    async def internal_error(_: Request, exc: Exception) -> Response:
        log.exception("unhandled error", extra={"event": "api.error"})
        return JSONResponse(
            {"code": "rejected", "message": "ROOM OS hit an internal error; nothing was changed."},
            status_code=500,
        )

    app.include_router(routes.router)
    app.include_router(ws.router)

    def openapi() -> dict[str, Any]:
        if app.openapi_schema:
            return app.openapi_schema
        schema = get_openapi(
            title=app.title,
            version=app.version,
            description=app.description,
            routes=app.routes,
            separate_input_output_schemas=False,
        )
        schema["info"]["x-contract-version"] = CONTRACT_VERSION
        components = schema.setdefault("components", {}).setdefault("schemas", {})
        # WebSocket messages are not routes; publish their schemas so clients can generate types.
        adapters: dict[str, TypeAdapter[Any]] = {
            "Snapshot": TypeAdapter(Snapshot),
            "ApiEvent": TypeAdapter(ApiEvent),
            "WsSnapshotMessage": TypeAdapter(WsSnapshotMessage),
            "WsEventMessage": TypeAdapter(WsEventMessage),
            "WsPong": TypeAdapter(WsPong),
        }
        for name, ta in adapters.items():
            js = ta.json_schema(ref_template="#/components/schemas/{model}")
            for def_name, d in js.pop("$defs", {}).items():
                components.setdefault(def_name, d)
            components.setdefault(name, js)
        app.openapi_schema = schema
        return schema

    app.openapi = openapi  # type: ignore[method-assign]

    _mount_room_assets(app, cfg.room_assets_dir)
    if cfg.static_dir is not None:
        _mount_frontend(app, cfg.static_dir)
    return app


#: File types the private room package may contain (data and images only).
ROOM_ASSET_TYPES = {".png": "image/png", ".json": "application/json", ".webp": "image/webp"}


def _mount_room_assets(app: FastAPI, root: Path) -> None:
    """
    Serves the owner's private room package (installed outside Git and outside any build) at
    `/room-private/`. Read-only, local network only (the security middleware applies), images
    and JSON only, no directory listings. Missing files are a plain 404: the app then shows the
    list of lights instead of the room image.
    """

    @app.get("/room-private/{path:path}", include_in_schema=False)
    def room_asset(path: str) -> Response:  # sync: file checks run in the threadpool
        base = root.resolve()
        target = (base / path).resolve()
        kind = ROOM_ASSET_TYPES.get(target.suffix.lower())
        if kind is None or not target.is_relative_to(base) or not target.is_file():
            raise StarletteHTTPException(404)
        return FileResponse(target, media_type=kind, headers={"Cache-Control": "no-cache"})


def _mount_frontend(app: FastAPI, root: Path) -> None:
    """Serves the built single-page app; unknown paths get index.html (client-side routes)."""
    root = root.resolve()
    index = root / "index.html"

    @app.get("/{path:path}", include_in_schema=False)
    async def frontend(path: str) -> Response:
        if path.startswith("api/"):
            raise StarletteHTTPException(404)
        target = (root / path).resolve()
        if path and target.is_file() and target.is_relative_to(root):
            headers = (
                {"Cache-Control": "public, max-age=31536000, immutable"}
                if path.startswith("assets/")
                else {"Cache-Control": "no-cache"}
            )
            return FileResponse(target, headers=headers)
        if not index.is_file():
            raise StarletteHTTPException(404)
        return FileResponse(index, headers={"Cache-Control": "no-cache"})
