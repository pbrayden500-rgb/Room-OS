"""REST API: setup, sign-in, owner gating, validation, commands and configuration."""

from __future__ import annotations

import json
import time
from typing import Any

from fastapi.testclient import TestClient

from .conftest import SETUP, phone_for

API = "/api/v1"


def wait_for(c: TestClient, pred: Any, timeout: float = 5.0) -> Any:
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        snap = c.get(f"{API}/snapshot").json()
        if (v := pred(snap)) is not None and v is not False:
            return v
        time.sleep(0.02)
    raise AssertionError("condition not met in time")


def state(snap: dict[str, Any], device_id: str) -> dict[str, Any]:
    return next(s for s in snap["states"] if s["deviceId"] == device_id)


# ---- health, setup and sign-in -----------------------------------------------------------------------
def test_health_needs_no_session(panel: TestClient) -> None:
    r = panel.get(f"{API}/health")
    assert r.status_code == 200
    body = r.json()
    assert (body["status"], body["mode"], body["contractVersion"]) == ("ok", "simulation", "0.3.0")


def test_security_headers(panel: TestClient) -> None:
    r = panel.get(f"{API}/health")
    assert r.headers["cache-control"] == "no-store"
    assert r.headers["x-content-type-options"] == "nosniff"
    assert r.headers["x-frame-options"] == "DENY"
    assert "server" not in r.headers


def test_setup_mode_is_local_only(panel: TestClient) -> None:
    st = panel.get(f"{API}/auth/status").json()
    assert (st["setupComplete"], st["authenticated"], st["kind"]) == (False, True, "panel")
    phone = phone_for(panel)
    assert phone.get(f"{API}/snapshot").json()["code"] == "forbidden"
    assert phone.post(f"{API}/setup", json=SETUP).status_code == 403


def test_setup_sets_cookie_and_only_once(panel: TestClient) -> None:
    r = panel.post(f"{API}/setup", json=SETUP)
    assert r.status_code == 200
    cookie = r.headers["set-cookie"]
    assert "roomos_session=" in cookie
    assert "HttpOnly" in cookie
    assert "SameSite=strict" in cookie
    assert "Path=/api" in cookie
    body = r.json()
    assert body["setupComplete"] is True
    assert body["ownerUntil"] is not None
    again = panel.post(f"{API}/setup", json=SETUP)
    assert again.status_code == 409
    snap = panel.get(f"{API}/snapshot").json()
    assert snap["system"]["setupComplete"] is True
    assert snap["system"]["pinSet"] is True
    assert snap["settings"]["units"] == {"temperature": "F", "clock": "12h"}


def test_unsigned_client_gets_401_after_setup(ready_panel: TestClient) -> None:
    phone = phone_for(ready_panel)
    r = phone.get(f"{API}/snapshot")
    assert r.status_code == 401
    assert r.json()["code"] == "unauthenticated"
    st = phone.get(f"{API}/auth/status").json()
    assert (st["authenticated"], st["kind"]) == (False, None)


def test_phone_signs_in_with_pin(ready_panel: TestClient) -> None:
    phone = phone_for(ready_panel)
    bad = phone.post(f"{API}/auth/session", json={"pin": "0000", "kind": "personal"})
    assert bad.status_code == 403
    ok = phone.post(f"{API}/auth/session", json={"pin": "2468", "kind": "personal"})
    assert ok.status_code == 200
    assert ok.json()["kind"] == "personal"
    assert phone.get(f"{API}/snapshot").status_code == 200
    # Sign out ends the session.
    assert phone.delete(f"{API}/auth/session").status_code == 204
    assert phone.get(f"{API}/snapshot").status_code == 401


def test_pin_lockout(ready_panel: TestClient) -> None:
    phone = phone_for(ready_panel)
    for _ in range(5):
        r = phone.post(f"{API}/auth/session", json={"pin": "1111", "kind": "personal"})
        assert r.status_code == 403
    locked = phone.post(f"{API}/auth/session", json={"pin": "2468", "kind": "personal"})
    assert locked.status_code == 429
    assert locked.json()["code"] == "rate_limited"
    assert int(locked.headers["retry-after"]) > 0
    # The lock is per client: the panel can still check the PIN.
    assert ready_panel.post(f"{API}/auth/pin", json={"pin": "2468"}).json() == {"ok": True}


def test_owner_gating_and_lock(ready_panel: TestClient) -> None:
    c = ready_panel
    settings = c.get(f"{API}/snapshot").json()["settings"]
    assert c.put(f"{API}/settings", json=settings).status_code == 200  # unlocked by setup
    assert c.post(f"{API}/auth/lock").status_code == 204
    st = c.get(f"{API}/auth/status").json()
    assert st["ownerUntil"] is None
    r = c.put(f"{API}/settings", json=settings)
    assert (r.status_code, r.json()["code"]) == (403, "forbidden")
    assert c.post(f"{API}/auth/pin", json={"pin": "2468"}).json() == {"ok": True}
    assert c.put(f"{API}/settings", json=settings).status_code == 200


def test_sessions_list_and_revoke_others(ready_panel: TestClient) -> None:
    phone = phone_for(ready_panel)
    phone.post(f"{API}/auth/session", json={"pin": "2468", "kind": "personal"})
    sessions = ready_panel.get(f"{API}/auth/sessions").json()
    assert len(sessions) == 2
    assert sum(1 for s in sessions if s["current"]) == 1
    assert all("token" not in s for s in sessions)
    assert ready_panel.delete(f"{API}/auth/sessions").status_code == 204
    assert phone.get(f"{API}/snapshot").status_code == 401
    assert ready_panel.get(f"{API}/snapshot").status_code == 200


def test_change_pin(ready_panel: TestClient) -> None:
    c = ready_panel
    bad = c.put(f"{API}/auth/pin", json={"currentPin": "0000", "newPin": "13579"})
    assert bad.status_code == 403
    assert (
        c.put(f"{API}/auth/pin", json={"currentPin": "2468", "newPin": "13579"}).status_code == 204
    )
    assert c.post(f"{API}/auth/pin", json={"pin": "2468"}).json() == {"ok": False}
    assert c.post(f"{API}/auth/pin", json={"pin": "13579"}).json() == {"ok": True}


def test_pin_is_never_stored_in_clear(ready_panel: TestClient) -> None:
    core = ready_panel.app.state.core  # type: ignore[attr-defined]
    assert core.auth.pin_hash.startswith("$argon2id$")
    assert "2468" not in core.auth.pin_hash
    exported = ready_panel.get(f"{API}/config").text
    assert "2468" not in exported
    assert "argon2" not in exported


# ---- origin checks --------------------------------------------------------------------------------------
def test_cross_site_requests_are_refused(ready_panel: TestClient) -> None:
    c = ready_panel
    body = {"deviceId": "L-04", "patch": {"power": True}, "source": "panel"}
    evil = c.post(f"{API}/commands", json=body, headers={"origin": "http://evil.example"})
    assert evil.status_code == 403
    same = c.post(f"{API}/commands", json=body, headers={"origin": "http://127.0.0.1:8000"})
    assert same.status_code == 202
    blind = c.post(f"{API}/commands", json=body, headers={"sec-fetch-site": "cross-site"})
    assert blind.status_code == 403
    # Reading is allowed (the response is protected by the browser's same-origin policy).
    assert c.get(f"{API}/health", headers={"origin": "http://evil.example"}).status_code == 200


# ---- validation --------------------------------------------------------------------------------------------
def test_invalid_requests(ready_panel: TestClient) -> None:
    c = ready_panel
    cases: list[tuple[dict[str, Any], str]] = [
        ({"deviceId": "L-04", "patch": {}, "source": "panel"}, "invalid"),
        ({"deviceId": "L-04", "patch": {"brightness": 500}, "source": "panel"}, "invalid"),
        ({"deviceId": "L-04", "patch": {"power": "yes"}, "source": "panel"}, "invalid"),
        ({"deviceId": "L-04", "patch": {"power": None}, "source": "panel"}, "invalid"),
        ({"deviceId": "L-04", "patch": {"power": True}, "source": "panel", "x": 1}, "invalid"),
        ({"deviceId": "../etc", "patch": {"power": True}, "source": "panel"}, "invalid"),
        ({"deviceId": "L-04", "patch": {"power": True}, "source": "shell"}, "invalid"),
        ({"deviceId": "L-99", "patch": {"power": True}, "source": "panel"}, "not_found"),
        ({"deviceId": "L-04", "patch": {"effect": "rainbow"}, "source": "panel"}, "unsupported"),
    ]
    for body, code in cases:
        r = c.post(f"{API}/commands", json=body)
        assert r.json()["code"] == code, (body, r.text)
        assert r.status_code in (400, 404, 409, 422)
    assert (
        c.post(
            f"{API}/commands", content=b"{not json", headers={"content-type": "application/json"}
        ).status_code
        == 422
    )
    assert c.get(f"{API}/nothing-here").status_code == 404
    assert c.get(f"{API}/climate/history?hours=abc").status_code == 422


def test_body_id_must_match_path(ready_panel: TestClient) -> None:
    g = {"id": "desk", "name": "Desk", "icon": "lamp-desk", "deviceIds": ["L-06"]}
    r = ready_panel.put(f"{API}/groups/other", json=g)
    assert r.json()["code"] == "invalid"


# ---- commands and library ----------------------------------------------------------------------------------
def test_command_round_trip(ready_panel: TestClient) -> None:
    c = ready_panel
    r = c.post(
        f"{API}/commands", json={"deviceId": "L-03", "patch": {"brightness": 42}, "source": "panel"}
    )
    assert r.status_code == 202
    assert r.json()["status"] == "pending"
    st = wait_for(
        c, lambda s: (x := state(s, "L-03"))["brightness"] == 42 and x["pending"] is None and x
    )
    assert st["confidence"] == "confirmed"


def test_all_lights_and_scene(ready_panel: TestClient) -> None:
    c = ready_panel
    acks = c.post(f"{API}/commands/all", json={"power": False, "source": "master"})
    assert acks.status_code == 202
    assert len(acks.json()) == 6
    wait_for(c, lambda s: all(x["pending"] is None for x in s["states"]) or None)
    act = c.post(f"{API}/scenes/scene-relax/activate", json={"source": "panel"})
    assert act.status_code == 200
    assert act.json()["sceneId"] == "scene-relax"


def test_rename_device_and_conflict(ready_panel: TestClient) -> None:
    c = ready_panel
    r = c.patch(f"{API}/devices/L-04", json={"name": "Main light"})
    assert r.status_code == 200
    assert r.json()["name"] == "Main light"
    dup = c.patch(f"{API}/devices/L-05", json={"name": "main light"})
    assert (dup.status_code, dup.json()["code"]) == (409, "conflict")


def test_set_state_correction(ready_panel: TestClient) -> None:
    r = ready_panel.put(f"{API}/devices/L-02/state", json={"power": True, "brightness": 40})
    assert r.status_code == 200
    assert (r.json()["confidence"], r.json()["source"]) == ("assumed", "correction")


def test_scene_crud(ready_panel: TestClient) -> None:
    c = ready_panel
    scene = {
        "id": "scene-reading",
        "name": "Reading",
        "icon": "book",
        "builtIn": False,
        "favorite": False,
        "actions": [{"deviceId": "L-06", "patch": {"power": True, "brightness": 100}}],
        "updatedAt": "2026-12-09T12:00:00.000Z",
        "lastUsedAt": None,
    }
    assert c.put(f"{API}/scenes/scene-reading", json=scene).status_code == 200
    assert "scene-reading" in {s["id"] for s in c.get(f"{API}/snapshot").json()["scenes"]}
    in_use = c.delete(f"{API}/scenes/scene-morning")  # used by the wake-up routine
    assert in_use.json()["code"] == "conflict"
    assert c.delete(f"{API}/scenes/scene-reading").status_code == 204


def test_routine_run_and_history(ready_panel: TestClient) -> None:
    c = ready_panel
    r = c.post(f"{API}/routines/routine-lights-out/run")
    assert r.status_code == 200
    assert r.json()["trigger"] == "manual"
    runs = c.get(f"{API}/routines/runs?limit=5").json()
    assert runs[0]["routineId"] == "routine-lights-out"


def test_climate_history(ready_panel: TestClient) -> None:
    day = ready_panel.get(f"{API}/climate/history?hours=24").json()
    assert len(day) >= 140
    assert day[0]["simulated"] is True


def test_room_versions(ready_panel: TestClient) -> None:
    c = ready_panel
    room = c.get(f"{API}/snapshot").json()["room"]
    room["name"] = "Bedroom v2"
    assert c.put(f"{API}/room", json=room).status_code == 200
    versions = c.get(f"{API}/room/versions").json()
    assert len(versions) >= 1
    bad = dict(room, elements=[dict(room["elements"][0], deviceId="L-99")])
    assert c.put(f"{API}/room", json=bad).json()["code"] == "invalid"


def test_config_export_import(ready_panel: TestClient) -> None:
    c = ready_panel
    cfg = c.get(f"{API}/config").json()
    assert cfg["format"] == "room-os-config"
    cfg["scenes"] = [s for s in cfg["scenes"] if s["id"] != "scene-gaming"]
    wrong = c.put(f"{API}/config", json={"pin": "0000", "config": cfg})
    assert wrong.status_code == 403
    assert c.put(f"{API}/config", json={"pin": "2468", "config": cfg}).status_code == 204
    assert "scene-gaming" not in {s["id"] for s in c.get(f"{API}/snapshot").json()["scenes"]}
    bad = c.put(f"{API}/config", json={"pin": "2468", "config": {"format": "other"}})
    assert bad.json()["code"] == "invalid"


def test_system_actions_are_honest(ready_panel: TestClient) -> None:
    c = ready_panel
    upd = c.get(f"{API}/system/update").json()
    assert upd["available"] is None
    assert upd["simulated"] is False
    assert c.post(f"{API}/system/shutdown", json={"pin": "2468"}).status_code == 202
    log = c.get(f"{API}/system/log?limit=20").json()
    assert any("nothing was powered off" in e["message"] for e in log)
    assert c.post(f"{API}/system/shutdown", json={"pin": "1"}).status_code in (403, 422)


def test_set_clock_requires_pin(ready_panel: TestClient) -> None:
    c = ready_panel
    r = c.put(f"{API}/system/clock", json={"pin": "2468", "time": "2026-12-09T12:00:00.000Z"})
    assert r.status_code == 200
    assert r.json()["clock"]["source"] == "manual"
    early = c.put(f"{API}/system/clock", json={"pin": "2468", "time": "2020-01-01T00:00:00.000Z"})
    assert early.status_code in (400, 422)


def test_reset_returns_to_setup(ready_panel: TestClient) -> None:
    c = ready_panel
    assert c.post(f"{API}/system/reset", json={"pin": "2468"}).status_code == 202
    st = c.get(f"{API}/auth/status").json()
    assert st["setupComplete"] is False
    assert c.post(f"{API}/setup", json=SETUP).status_code == 200


def test_restart_endpoint(ready_panel: TestClient) -> None:
    c = ready_panel
    assert c.post(f"{API}/system/restart", json={"pin": "2468"}).status_code == 202
    snap = wait_for(c, lambda s: "system" in s and s)
    assert snap["system"]["setupComplete"] is True
    assert c.get(f"{API}/snapshot").status_code == 200  # the session survives a restart


def test_command_rate_limit(ready_panel: TestClient) -> None:
    c = ready_panel
    body = {"deviceId": "L-03", "patch": {"brightness": 50}, "source": "panel"}
    codes = [c.post(f"{API}/commands", json=body).status_code for _ in range(80)]
    assert 429 in codes
    assert codes[0] == 202


def test_openapi_is_served_and_docs_ui_is_off(panel: TestClient) -> None:
    spec = panel.get(f"{API}/openapi.json").json()
    assert spec["info"]["version"]
    assert "/api/v1/commands" in spec["paths"]
    assert "WsEventMessage" in spec["components"]["schemas"]
    assert panel.get("/docs").status_code == 404


def test_requests_during_restart_get_503(ready_panel: TestClient) -> None:
    core = ready_panel.app.state.core  # type: ignore[attr-defined]
    core.ready = False
    try:
        r = ready_panel.get(f"{API}/snapshot")
        assert (r.status_code, r.json()["code"]) == (503, "offline")
        assert r.headers["retry-after"] == "2"
    finally:
        core.ready = True


def test_committed_openapi_is_current() -> None:
    """docs/api/openapi.json is the contract the frontend types come from; keep it in step."""
    from roomos.__main__ import OPENAPI_PATH, openapi_text

    assert OPENAPI_PATH.read_text(encoding="utf-8") == openapi_text(), (
        "Run `uv run room-os export-openapi` and commit docs/api/openapi.json."
    )


def test_openapi_schemas_are_complete() -> None:
    """Every component has a real schema (none empty) and inputs and outputs share one schema."""
    from roomos.__main__ import openapi_text

    schemas = json.loads(openapi_text())["components"]["schemas"]
    assert [k for k, v in schemas.items() if not v] == []
    assert [k for k in schemas if k.endswith(("-Input", "-Output"))] == []
    hub = schemas["Hub"]
    assert set(hub["required"]) == {"id", "name", "transport", "online", "simulated", "note"}
