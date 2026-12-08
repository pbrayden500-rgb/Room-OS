"""WebSocket sync: snapshot first, ordered events, resync after restart, auth and Origin checks."""

from __future__ import annotations

import json
import time
from typing import Any

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from roomos.api import ws as ws_mod
from roomos.core import events as events_mod

from .conftest import phone_for, ws_headers

API = "/api/v1"
WS = "/api/v1/ws"


def recv(ws: Any) -> dict[str, Any]:
    out: dict[str, Any] = json.loads(ws.receive_text())
    return out


def drain(ws: Any, limit: int = 500) -> None:
    """Reads until the server closes the socket (raises WebSocketDisconnect)."""
    for _ in range(limit):
        ws.receive_text()


def until(ws: Any, pred: Any, limit: int = 200) -> list[dict[str, Any]]:
    seen = []
    for _ in range(limit):
        m = recv(ws)
        seen.append(m)
        if pred(m):
            return seen
    raise AssertionError("message not received")


def test_snapshot_first_then_ordered_events(ready_panel: TestClient) -> None:
    c = ready_panel
    with c.websocket_connect(WS, headers=ws_headers(c)) as ws:
        first = recv(ws)
        assert first["type"] == "snapshot"
        assert {"seq", "serverTime", "snapshot"} <= first.keys()
        assert len(first["snapshot"]["devices"]) == 7
        seq = first["seq"]
        ack = c.post(
            f"{API}/commands",
            json={"deviceId": "L-03", "patch": {"brightness": 64}, "source": "panel"},
        ).json()
        msgs = until(
            ws,
            lambda m: (
                m["event"]["type"] == "command"
                and m["event"]["result"]["commandId"] == ack["commandId"]
            ),
        )
        seqs = [m["seq"] for m in msgs]
        assert seqs == list(range(seq + 1, seq + 1 + len(seqs)))  # no gaps, no repeats
        assert msgs[-1]["event"]["result"]["status"] == "confirmed"


def test_ping_pong(ready_panel: TestClient) -> None:
    c = ready_panel
    with c.websocket_connect(WS, headers=ws_headers(c)) as ws:
        recv(ws)
        ws.send_text(json.dumps({"type": "ping"}))
        msgs = until(ws, lambda m: m.get("type") == "pong")
        assert isinstance(msgs[-1]["serverTime"], float | int)


def test_unauthenticated_socket_is_closed_4401(ready_panel: TestClient) -> None:
    phone = phone_for(ready_panel)
    with pytest.raises(WebSocketDisconnect) as exc, phone.websocket_connect(WS) as ws:
        ws.receive_text()
    assert exc.value.code == 4401


def test_cross_site_socket_is_closed_4403(ready_panel: TestClient) -> None:
    c = ready_panel
    headers = {**ws_headers(c), "origin": "http://evil.example"}
    with pytest.raises(WebSocketDisconnect) as exc, c.websocket_connect(WS, headers=headers) as ws:
        ws.receive_text()
    assert exc.value.code == 4403


def test_two_clients_see_the_same_events(ready_panel: TestClient) -> None:
    c = ready_panel
    phone = phone_for(c)
    phone.post(f"{API}/auth/session", json={"pin": "2468", "kind": "personal"})
    with (
        c.websocket_connect(WS, headers=ws_headers(c)) as a,
        phone.websocket_connect(WS, headers=ws_headers(phone)) as b,
    ):
        recv(a)
        recv(b)
        phone.patch(f"{API}/devices/L-05", json={"name": "Side ceiling"})
        for ws in (a, b):
            msgs = until(ws, lambda m: m["event"]["type"] == "devices")
            names = {d["id"]: d["name"] for d in msgs[-1]["event"]["devices"]}
            assert names["L-05"] == "Side ceiling"


def test_restart_closes_sockets_for_resync(ready_panel: TestClient) -> None:
    c = ready_panel
    with c.websocket_connect(WS, headers=ws_headers(c)) as ws:
        recv(ws)
        c.post(f"{API}/system/restart", json={"pin": "2468"})
        with pytest.raises(WebSocketDisconnect) as exc:
            drain(ws)
        assert exc.value.code == 4503
    # Reconnecting (as the client does, retrying while the service restarts) gives a fresh
    # snapshot: every one-way light is unknown after the restart.
    snap: dict[str, Any] | None = None
    refused: list[int] = []
    for _ in range(100):
        try:
            with c.websocket_connect(WS, headers=ws_headers(c)) as ws2:
                snap = recv(ws2)
                break
        except WebSocketDisconnect as closed:
            refused.append(closed.code)
            time.sleep(0.02)
    assert set(refused) <= {4503}
    assert snap is not None
    assert snap["type"] == "snapshot"
    l04 = next(s for s in snap["snapshot"]["states"] if s["deviceId"] == "L-04")
    assert (l04["confidence"], l04["source"]) == ("unknown", "restart")


def test_signed_out_socket_is_closed(ready_panel: TestClient) -> None:
    c = ready_panel
    phone = phone_for(c)
    phone.post(f"{API}/auth/session", json={"pin": "2468", "kind": "personal"})
    with phone.websocket_connect(WS, headers=ws_headers(phone)) as ws:
        recv(ws)
        c.delete(f"{API}/auth/sessions")  # the owner signs out every other device
        ws.send_text(json.dumps({"type": "ping"}))
        with pytest.raises(WebSocketDisconnect) as exc:
            drain(ws)
        assert exc.value.code == 4401


def test_silent_socket_is_closed_4408(
    ready_panel: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(ws_mod, "IDLE_TIMEOUT_S", 0.2)
    with ready_panel.websocket_connect(WS, headers=ws_headers(ready_panel)) as ws:
        recv(ws)
        with pytest.raises(WebSocketDisconnect) as exc:
            drain(ws)  # no ping is sent
        assert exc.value.code == 4408


async def test_slow_subscriber_is_dropped(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(events_mod, "QUEUE_LIMIT", 4)
    bus = events_mod.EventBus()
    slow = bus.subscribe()
    fast = bus.subscribe()
    for i in range(10):
        bus.publish({"type": "test", "i": i})
        while not fast.queue.empty():
            fast.queue.get_nowait()
    assert slow.overflowed
    assert bus.subscriber_count == 1
    # The slow reader is woken with a None marker so it closes and resyncs.
    items = []
    while not slow.queue.empty():
        items.append(slow.queue.get_nowait())
    assert items[-1] is None


def test_events_are_serialised_once() -> None:
    bus = events_mod.EventBus()
    a, b = bus.subscribe(), bus.subscribe()
    bus.publish({"type": "x"})
    ta, tb = a.queue.get_nowait(), b.queue.get_nowait()
    assert ta is not None
    assert tb is not None
    assert ta[1] is tb[1]
