"""The private room package is served read-only at /room-private/ (never part of a build)."""

from __future__ import annotations

from fastapi.testclient import TestClient

from roomos.config import AppConfig

from .conftest import outsider_for, phone_for


def _install(cfg: AppConfig) -> None:
    root = cfg.room_assets_dir / "b13"
    (root / "main_iso" / "480").mkdir(parents=True)
    (root / "dashboard.json").write_text('{"zone_order": []}', encoding="utf-8")
    (root / "main_iso" / "480" / "hits.png").write_bytes(b"\x89PNG\r\n\x1a\nfake")
    (root / "notes.txt").write_text("not served", encoding="utf-8")
    (cfg.room_assets_dir.parent / "secret.json").write_text("{}", encoding="utf-8")


def test_serves_package_files_to_the_panel_and_phones(
    panel: TestClient, api_config: AppConfig
) -> None:
    _install(api_config)
    r = panel.get("/room-private/b13/dashboard.json")
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("application/json")
    assert r.headers["cache-control"] == "no-cache"
    img = phone_for(panel).get("/room-private/b13/main_iso/480/hits.png")
    assert img.status_code == 200
    assert img.headers["content-type"] == "image/png"


def test_refuses_other_types_traversal_and_missing_files(
    panel: TestClient, api_config: AppConfig
) -> None:
    _install(api_config)
    assert panel.get("/room-private/b13/notes.txt").status_code == 404
    assert panel.get("/room-private/b13/../../secret.json").status_code == 404
    assert panel.get("/room-private/%2e%2e/secret.json").status_code == 404
    assert panel.get("/room-private/b13/").status_code == 404
    assert panel.get("/room-private/b13/main_iso/960/layers.png").status_code == 404


def test_not_reachable_from_outside_the_home_network(
    panel: TestClient, api_config: AppConfig
) -> None:
    _install(api_config)
    assert outsider_for(panel).get("/room-private/b13/dashboard.json").status_code == 403


def test_not_in_the_api_schema(panel: TestClient) -> None:
    paths = panel.get("/api/v1/openapi.json").json()["paths"]
    assert not any("room-private" in p for p in paths)
