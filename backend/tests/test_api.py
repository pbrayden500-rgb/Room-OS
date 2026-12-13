"""REST API: local-network access, validation, commands, library and configuration."""

from __future__ import annotations

import json
import time
from typing import Any

from fastapi.testclient import TestClient

from .conftest import outsider_for, phone_for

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


# ---- health and access -----------------------------------------------------------------------
def test_health(panel: TestClient) -> None:
    r = panel.get(f"{API}/health")
    assert r.status_code == 200
    body = r.json()
    assert (body["status"], body["mode"], body["contractVersion"]) == ("ok", "simulation", "0.4.0")


def test_security_headers(panel: TestClient) -> None:
    r = panel.get(f"{API}/health")
    assert r.headers["cache-control"] == "no-store"
    assert r.headers["x-content-type-options"] == "nosniff"
    assert r.headers["x-frame-options"] == "DENY"
    assert "server" not in r.headers


def test_phone_on_the_home_network_needs_no_pin_or_account(panel: TestClient) -> None:
    phone = phone_for(panel)
    snap = phone.get(f"{API}/snapshot")
    assert snap.status_code == 200
    assert "pinSet" not in snap.json()["system"]
    assert "setupComplete" not in snap.json()["system"]
    body = {"deviceId": "L06", "patch": {"brightness": 30}, "source": "phone"}
    assert phone.post(f"{API}/commands", json=body).status_code == 202
    settings = snap.json()["settings"]
    assert phone.put(f"{API}/settings", json=dict(settings, homeName="Loft")).status_code == 200
    assert "set-cookie" not in snap.headers


def test_sign_in_and_setup_endpoints_are_gone(panel: TestClient) -> None:
    for method, path in [
        ("GET", "/auth/status"),
        ("POST", "/auth/session"),
        ("POST", "/auth/pin"),
        ("POST", "/setup"),
        ("POST", "/system/reset"),
    ]:
        r = panel.request(method, f"{API}{path}", json={})
        assert r.status_code in (404, 405), (method, path, r.status_code)


def test_clients_outside_the_home_network_are_refused(panel: TestClient) -> None:
    outsider = outsider_for(panel)
    for r in (
        outsider.get(f"{API}/health"),
        outsider.get(f"{API}/snapshot"),
        outsider.post(f"{API}/commands/all", json={"power": False, "source": "phone"}),
    ):
        assert (r.status_code, r.json()["code"]) == (403, "forbidden")


def test_tailnet_or_other_networks_only_when_configured(tmp_path: Any) -> None:
    from dataclasses import replace

    from roomos.api.app import create_app
    from roomos.config import DEFAULT_NETWORKS, AppConfig

    cfg = replace(
        AppConfig(data_dir=tmp_path / "d", sim_latency_scale=0, readback_interval_s=0),
        allowed_networks=(*DEFAULT_NETWORKS, "100.64.0.0/10"),
    )
    with TestClient(
        create_app(cfg), base_url="http://100.101.102.103:8000", client=("100.100.1.2", 5)
    ) as c:
        assert c.get(f"{API}/health").status_code == 200


def test_unknown_host_names_are_refused(panel: TestClient) -> None:
    """DNS rebinding: a page on the internet points its own name at the Pi's address."""
    ok_hosts = ["127.0.0.1:8000", "192.168.1.20:8000", "[::1]:8000", "localhost:8000"]
    for host in ok_hosts:
        assert panel.get(f"{API}/health", headers={"host": host}).status_code == 200, host
    for host in ["evil.example", "evil.example:8000", "192.168.1.20.nip.io:8000", ""]:
        r = panel.get(f"{API}/health", headers={"host": host})
        assert r.status_code == 403, host


def test_ipv4_mapped_ipv6_clients_are_checked_as_ipv4() -> None:
    from roomos.api.security import AccessPolicy
    from roomos.config import DEFAULT_NETWORKS

    policy = AccessPolicy.build(DEFAULT_NETWORKS, (), ())
    assert policy.client_allowed("::ffff:192.168.1.9")
    assert not policy.client_allowed("::ffff:8.8.8.8")
    assert policy.client_allowed("fe80::1%eth0")
    assert not policy.client_allowed("2001:db8::1")
    assert not policy.client_allowed("unknown")


def test_state_changes_need_a_json_body(panel: TestClient) -> None:
    """A web form or a "simple" cross-site request cannot send JSON, so it cannot act."""
    body = '{"deviceId":"L04","patch":{"power":true},"source":"panel"}'
    for ctype in ("text/plain", "application/x-www-form-urlencoded", "multipart/form-data"):
        r = panel.post(f"{API}/commands", content=body, headers={"content-type": ctype})
        assert r.status_code == 403, ctype
    ok = panel.post(f"{API}/commands", content=body, headers={"content-type": "application/json"})
    assert ok.status_code == 202


def test_nothing_secret_in_the_export(panel: TestClient) -> None:
    exported = panel.get(f"{API}/config").text
    assert "pin" not in json.loads(exported)["settings"]
    assert "pinOnPanel" not in exported


# ---- origin checks --------------------------------------------------------------------------------------
def test_cross_site_requests_are_refused(panel: TestClient) -> None:
    c = panel
    body = {"deviceId": "L04", "patch": {"power": True}, "source": "panel"}
    evil = c.post(f"{API}/commands", json=body, headers={"origin": "http://evil.example"})
    assert evil.status_code == 403
    same = c.post(f"{API}/commands", json=body, headers={"origin": "http://127.0.0.1:8000"})
    assert same.status_code == 202
    blind = c.post(f"{API}/commands", json=body, headers={"sec-fetch-site": "cross-site"})
    assert blind.status_code == 403
    sandboxed = c.post(f"{API}/commands", json=body, headers={"origin": "null"})
    assert sandboxed.status_code == 403
    phone = phone_for(c)
    lan_page = phone.post(
        f"{API}/commands", json=body, headers={"origin": "http://192.168.1.20:8000"}
    )
    assert lan_page.status_code == 202
    # Reading is allowed (the response is protected by the browser's same-origin policy).
    assert c.get(f"{API}/health", headers={"origin": "http://evil.example"}).status_code == 200


# ---- validation --------------------------------------------------------------------------------------------
def test_invalid_requests(panel: TestClient) -> None:
    c = panel
    cases: list[tuple[dict[str, Any], str]] = [
        ({"deviceId": "L04", "patch": {}, "source": "panel"}, "invalid"),
        ({"deviceId": "L04", "patch": {"brightness": 500}, "source": "panel"}, "invalid"),
        ({"deviceId": "L04", "patch": {"power": "yes"}, "source": "panel"}, "invalid"),
        ({"deviceId": "L04", "patch": {"power": None}, "source": "panel"}, "invalid"),
        ({"deviceId": "L04", "patch": {"power": True}, "source": "panel", "x": 1}, "invalid"),
        ({"deviceId": "../etc", "patch": {"power": True}, "source": "panel"}, "invalid"),
        ({"deviceId": "L04", "patch": {"power": True}, "source": "shell"}, "invalid"),
        ({"deviceId": "L-99", "patch": {"power": True}, "source": "panel"}, "not_found"),
        ({"deviceId": "L04", "patch": {"effect": "rainbow"}, "source": "panel"}, "unsupported"),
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


def test_body_id_must_match_path(panel: TestClient) -> None:
    g = {"id": "desk", "name": "Suspended desk light", "icon": "lamp-desk", "deviceIds": ["L02"]}
    r = panel.put(f"{API}/groups/other", json=g)
    assert r.json()["code"] == "invalid"


# ---- commands and library ----------------------------------------------------------------------------------
def test_command_round_trip(panel: TestClient) -> None:
    c = panel
    r = c.post(
        f"{API}/commands", json={"deviceId": "L06", "patch": {"brightness": 42}, "source": "panel"}
    )
    assert r.status_code == 202
    assert r.json()["status"] == "pending"
    st = wait_for(
        c, lambda s: (x := state(s, "L06"))["brightness"] == 42 and x["pending"] is None and x
    )
    assert st["confidence"] == "confirmed"


def test_all_lights_and_scene(panel: TestClient) -> None:
    c = panel
    acks = c.post(f"{API}/commands/all", json={"power": False, "source": "master"})
    assert acks.status_code == 202
    assert len(acks.json()) == 8  # L07 (toggle, unknown) is skipped
    wait_for(c, lambda s: all(x["pending"] is None for x in s["states"]) or None)
    act = c.post(f"{API}/scenes/scene-relax/activate", json={"source": "panel"})
    assert act.status_code == 200
    assert act.json()["sceneId"] == "scene-relax"


def test_rename_device_and_conflict(panel: TestClient) -> None:
    c = panel
    r = c.patch(f"{API}/devices/L04", json={"name": "Main light"})
    assert r.status_code == 200
    assert r.json()["name"] == "Main light"
    dup = c.patch(f"{API}/devices/L01", json={"name": "main light"})
    assert (dup.status_code, dup.json()["code"]) == (409, "conflict")


def test_set_state_correction(panel: TestClient) -> None:
    r = panel.put(f"{API}/devices/L07/state", json={"power": True, "brightness": 40})
    assert r.status_code == 200
    assert (r.json()["confidence"], r.json()["source"]) == ("assumed", "correction")


def test_scene_crud(panel: TestClient) -> None:
    c = panel
    scene = {
        "id": "scene-reading",
        "name": "Reading",
        "icon": "book",
        "builtIn": False,
        "favorite": False,
        "actions": [{"deviceId": "L02", "patch": {"power": True, "brightness": 100}}],
        "updatedAt": "2026-12-09T12:00:00.000Z",
        "lastUsedAt": None,
    }
    assert c.put(f"{API}/scenes/scene-reading", json=scene).status_code == 200
    assert "scene-reading" in {s["id"] for s in c.get(f"{API}/snapshot").json()["scenes"]}
    in_use = c.delete(f"{API}/scenes/scene-morning")  # used by the wake-up routine
    assert in_use.json()["code"] == "conflict"
    assert c.delete(f"{API}/scenes/scene-reading").status_code == 204


def test_routine_run_and_history(panel: TestClient) -> None:
    c = panel
    r = c.post(f"{API}/routines/routine-lights-out/run")
    assert r.status_code == 200
    assert r.json()["trigger"] == "manual"
    runs = c.get(f"{API}/routines/runs?limit=5").json()
    assert runs[0]["routineId"] == "routine-lights-out"


def test_climate_history(panel: TestClient) -> None:
    day = panel.get(f"{API}/climate/history?hours=24").json()
    assert len(day) >= 140
    assert day[0]["simulated"] is True


def test_room_versions(panel: TestClient) -> None:
    c = panel
    room = c.get(f"{API}/snapshot").json()["room"]
    room["name"] = "Bedroom v2"
    assert c.put(f"{API}/room", json=room).status_code == 200
    versions = c.get(f"{API}/room/versions").json()
    assert len(versions) >= 1
    bad = dict(room, elements=[dict(room["elements"][0], deviceId="L-99")])
    assert c.put(f"{API}/room", json=bad).json()["code"] == "invalid"


def test_config_export_import(panel: TestClient) -> None:
    c = panel
    cfg = c.get(f"{API}/config").json()
    assert cfg["format"] == "room-os-config"
    cfg["scenes"] = [s for s in cfg["scenes"] if s["id"] != "scene-gaming"]
    assert c.put(f"{API}/config", json={"config": cfg}).status_code == 204
    assert "scene-gaming" not in {s["id"] for s in c.get(f"{API}/snapshot").json()["scenes"]}
    # A backup made before the PIN was removed still imports.
    old = dict(cfg, settings=dict(cfg["settings"], pinOnPanel=True))
    assert c.put(f"{API}/config", json={"config": old}).status_code == 204
    bad = c.put(f"{API}/config", json={"config": {"format": "other"}})
    assert bad.json()["code"] == "invalid"


def test_system_actions_are_honest(panel: TestClient) -> None:
    c = panel
    upd = c.get(f"{API}/system/update").json()
    assert upd["available"] is None
    assert upd["simulated"] is False
    assert c.post(f"{API}/system/shutdown").status_code == 202
    log = c.get(f"{API}/system/log?limit=20").json()
    assert any("nothing was powered off" in e["message"] for e in log)


def test_set_clock(panel: TestClient) -> None:
    c = panel
    r = c.put(f"{API}/system/clock", json={"time": "2026-12-09T12:00:00.000Z"})
    assert r.status_code == 200
    assert r.json()["clock"]["source"] == "manual"
    early = c.put(f"{API}/system/clock", json={"time": "2020-01-01T00:00:00.000Z"})
    assert early.status_code in (400, 422)


def test_restart_endpoint(panel: TestClient) -> None:
    c = panel
    assert c.post(f"{API}/system/restart").status_code == 202
    snap = wait_for(c, lambda s: "system" in s and s)
    assert snap["system"]["mode"] == "simulation"


def test_command_rate_limit(panel: TestClient) -> None:
    c = panel
    body = {"deviceId": "L06", "patch": {"brightness": 50}, "source": "panel"}
    codes = [c.post(f"{API}/commands", json=body).status_code for _ in range(80)]
    assert 429 in codes
    assert codes[0] == 202


def test_openapi_is_served_and_docs_ui_is_off(panel: TestClient) -> None:
    spec = panel.get(f"{API}/openapi.json").json()
    assert spec["info"]["version"]
    assert "/api/v1/commands" in spec["paths"]
    assert "WsEventMessage" in spec["components"]["schemas"]
    assert panel.get("/docs").status_code == 404


def test_requests_during_restart_get_503(panel: TestClient) -> None:
    core = panel.app.state.core  # type: ignore[attr-defined]
    core.ready = False
    try:
        r = panel.get(f"{API}/snapshot")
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
