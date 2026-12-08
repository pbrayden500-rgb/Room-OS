"""
WebSocket `/api/v1/ws`: live events for one client.

1. The connection is checked like a request (session cookie, Origin) and closed with code 4401
   (not signed in) or 4403 (refused) otherwise.
2. The first message is a full snapshot with the current event `seq`. The subscription starts in
   the same step, so no event can fall between the snapshot and the stream.
3. Every later message is `{seq, event}`, `seq` rising by one. A client that sees a gap, or whose
   connection drops, reconnects and receives a fresh snapshot (automatic resynchronisation).
4. Clients send `{"type":"ping"}` about every 15 s and get `{"type":"pong"}`; the server closes a
   connection that stays silent for 60 s, and a client too slow to keep up, with code 4408, rather
   than let it hold memory.
"""

from __future__ import annotations

import asyncio
import contextlib
import json
import logging

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from ..core.errors import ApiError
from ..core.room_core import RoomCore
from ..services.auth import Session
from .security import core_of, origin_allowed, resolve_client

log = logging.getLogger("roomos.ws")
router = APIRouter()

IDLE_TIMEOUT_S = 60.0
CLOSE_UNAUTHENTICATED = 4401
CLOSE_FORBIDDEN = 4403
CLOSE_TOO_SLOW = 4408
CLOSE_RESTART = 4503


@router.websocket("/api/v1/ws")
async def events(ws: WebSocket) -> None:
    core = core_of(ws)
    if not origin_allowed(ws, core.config.allowed_origins):
        await ws.accept()
        await ws.close(CLOSE_FORBIDDEN, "Origin refused")
        return
    try:
        client = await resolve_client(ws)
    except ApiError as exc:
        await ws.accept()
        code = (
            CLOSE_UNAUTHENTICATED
            if exc.code == "unauthenticated"
            else CLOSE_RESTART
            if exc.code == "offline"
            else CLOSE_FORBIDDEN
        )
        await ws.close(code, exc.message[:120])
        return
    await ws.accept()
    bus = core.bus
    sub = bus.subscribe()
    try:
        message = {
            "type": "snapshot",
            "seq": bus.seq,
            "serverTime": core.clock.now_ms(),
            "snapshot": core.snapshot(),
        }
        await ws.send_text(json.dumps(message, separators=(",", ":")))
        log.info("client connected", extra={"event": "ws.connect", "clients": bus.subscriber_count})
        reader = asyncio.create_task(_read(ws, core, client.session))
        try:
            while True:
                getter = asyncio.create_task(sub.queue.get())
                done, _ = await asyncio.wait({getter, reader}, return_when=asyncio.FIRST_COMPLETED)
                if reader in done:
                    getter.cancel()
                    # A client that stopped pinging is told why; one that already left, or was
                    # signed out (4401, sent by the reader), makes this a no-op.
                    with contextlib.suppress(Exception):
                        await ws.close(CLOSE_TOO_SLOW, "No ping for 60 s")
                    break
                item = getter.result()
                if item is None:
                    await ws.close(
                        CLOSE_TOO_SLOW if core.ready else CLOSE_RESTART,
                        "Reconnect for a fresh snapshot",
                    )
                    break
                await ws.send_text(item[1])
        finally:
            reader.cancel()
            with contextlib.suppress(BaseException):
                await reader
    except (WebSocketDisconnect, RuntimeError):
        pass
    finally:
        bus.unsubscribe(sub)
        log.info(
            "client disconnected", extra={"event": "ws.disconnect", "clients": bus.subscriber_count}
        )


async def _read(ws: WebSocket, core: RoomCore, session: Session | None) -> None:
    """Answers pings; ends when the client goes quiet, disconnects or its session ends."""
    while True:
        try:
            text = await asyncio.wait_for(ws.receive_text(), IDLE_TIMEOUT_S)
        except (TimeoutError, WebSocketDisconnect, RuntimeError):
            return
        if len(text) > 512:
            return
        try:
            msg = json.loads(text)
        except ValueError:
            continue
        if session is not None:
            if core.auth.sessions.get(session.digest) is None:
                with contextlib.suppress(Exception):
                    await ws.close(CLOSE_UNAUTHENTICATED, "Signed out")
                return
            await core.auth.touch(session)
        if isinstance(msg, dict) and msg.get("type") == "ping":
            await ws.send_text(json.dumps({"type": "pong", "serverTime": core.clock.now_ms()}))
