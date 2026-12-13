"""Upgrading a database from the Phase 4/5 seven-light ids to the nine B13 zone lights."""

from __future__ import annotations

import json
import sqlite3
from dataclasses import replace

from roomos.config import REPO_ROOT, AppConfig
from roomos.core.room_core import RoomCore
from roomos.domain.inventory import load_inventory

from .conftest import FakeTime, make_clock, restart

INV = load_inventory(REPO_ROOT / "config" / "inventory" / "simulated-bedroom.json")
OLD = {new: old for old, new in INV.legacyIds.items()}


def _to_old_ids(text: str) -> str:
    for new, old in OLD.items():
        text = text.replace(f'"{new}"', f'"{old}"')
    return text


def _rewrite(db: sqlite3.Connection, table: str) -> None:
    for rowid, data in db.execute(f"SELECT rowid, data FROM {table}").fetchall():  # noqa: S608
        db.execute(f"UPDATE {table} SET data = ? WHERE rowid = ?", (_to_old_ids(data), rowid))  # noqa: S608


def test_legacy_ids_cover_the_seven_earlier_lights() -> None:
    assert sorted(INV.legacyIds) == ["L-01", "L-02", "L-03", "L-04", "L-05", "L-06", "L-07"]
    assert sorted(INV.legacyIds.values()) == ["L01", "L02", "L03", "L04", "L05", "L06", "L07"]
    assert not {"L10", "L11"} & {d.id for d in INV.devices}  # retired zones have no device


async def test_stored_definitions_move_to_the_new_ids(core: RoomCore, fake_time: FakeTime) -> None:
    db_path = core.config.db_path
    await core.stop()
    with sqlite3.connect(db_path) as db:
        for table in ("groups", "scenes", "routines"):
            _rewrite(db, table)
        stored = db.execute("SELECT data FROM scenes").fetchall()
        assert any('"L-05"' in d for (d,) in stored)  # the database really holds the old ids

    nc = RoomCore(core.config, clock=make_clock(fake_time))
    await nc.start()
    try:
        ids = {d.id for d in nc.registry.devices}
        for g in nc.library.groups:
            assert set(g.deviceIds) <= ids
        for s in nc.library.scenes:
            acted = [a.deviceId for a in s.actions]
            assert set(acted) <= ids
            assert len(acted) == len(set(acted))
        for r in nc.library.routines:
            for a in r.actions:
                assert getattr(a, "deviceId", "L01") in ids
        relax = next(x for x in nc.library.scenes if x.id == "scene-relax")
        assert "L01" in {a.deviceId for a in relax.actions}
        assert any("renamed light ids" in e.message for e in nc.activity.recent(50))
    finally:
        await nc.stop()
    with sqlite3.connect(db_path) as db:  # saved back, so the next start has nothing to do
        assert not any('"L-0' in d for (d,) in db.execute("SELECT data FROM scenes").fetchall())


async def test_a_room_without_lighting_adopts_the_bedroom_package(
    config: AppConfig, fake_time: FakeTime
) -> None:
    placeholder = REPO_ROOT / "config" / "room" / "placeholder-room.json"
    c = RoomCore(replace(config, room_path=placeholder), clock=make_clock(fake_time))
    await c.start()
    assert c.settings.current_room.lighting is None
    old_n = c.settings.current_room.version.n
    nc = await restart(c, fake_time, room_path=REPO_ROOT / "config" / "room" / "bedroom.json")
    try:
        room = nc.settings.current_room
        assert room.lighting is not None
        assert room.lighting.method == "rgbe-atlas-v1"
        assert [e.id for e in room.elements] == [f"L0{i}" for i in range(1, 10)]
        assert room.defaultViewpointId == "main_iso"
        assert room.version.by == "room package"
        assert old_n in [v.n for v in nc.settings.versions()]  # the old layout is kept
    finally:
        await nc.stop()


def test_bedroom_package_maps_each_zone_to_its_light() -> None:
    raw = json.loads((REPO_ROOT / "config" / "room" / "bedroom.json").read_text())
    pairs = {e["id"]: e.get("deviceId") for e in raw["elements"]}
    assert pairs == {f"L0{i}": f"L0{i}" for i in range(1, 10)}
