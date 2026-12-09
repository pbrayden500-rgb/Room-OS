"""SQLite persistence, restart recovery and inventory changes."""

from __future__ import annotations

import json
import sqlite3
from dataclasses import replace
from pathlib import Path
from typing import Any

import pytest

from roomos.config import AppConfig
from roomos.core.db import MIGRATIONS, Database
from roomos.core.room_core import RoomCore
from roomos.domain.inventory import InventoryError, load_inventory
from roomos.models.contracts import DeviceUpdate, Group
from roomos.services.settings import DEFAULT_SETTINGS

from .conftest import FakeTime, make_clock, restart, write_inventory
from .helpers import send


# ---- database ---------------------------------------------------------------------------------------
async def test_database_uses_wal_and_migrates(tmp_path: Path) -> None:
    db = Database(tmp_path / "x.db")
    await db.open()
    row = await db.fetchone("PRAGMA journal_mode")
    assert row is not None
    assert row[0] == "wal"
    version = await db.fetchone("PRAGMA user_version")
    assert version is not None
    assert version[0] >= 1
    await db.set_meta("k", "v")
    assert await db.get_meta("k") == "v"
    await db.close()
    # Reopening keeps the data and does not migrate again.
    db2 = Database(tmp_path / "x.db")
    await db2.open()
    assert await db2.get_meta("k") == "v"
    await db2.close()


async def test_database_refuses_a_newer_schema(tmp_path: Path) -> None:
    path = tmp_path / "future.db"
    conn = sqlite3.connect(path)
    conn.execute("PRAGMA user_version = 999")
    conn.close()
    db = Database(path)
    with pytest.raises(RuntimeError, match="newer"):
        await db.open()


async def test_transaction_rolls_back_on_error(tmp_path: Path) -> None:
    db = Database(tmp_path / "x.db")
    await db.open()

    def job(conn: Any) -> None:
        conn.execute("INSERT INTO meta (key, value) VALUES ('a', '1')")
        raise ValueError("boom")

    with pytest.raises(ValueError, match="boom"):
        await db.run(job)
    assert await db.get_meta("a") is None
    await db.close()


# ---- restart recovery -------------------------------------------------------------------------------
async def test_restart_marks_states_unknown_and_rereads(
    core: RoomCore, fake_time: FakeTime
) -> None:
    send(core, "L-03", brightness=33)
    send(core, "L-04", power=True)
    await core.commands.idle()
    nc = await restart(core, fake_time)
    try:
        for d in nc.registry.devices:
            st = nc.registry.state(d.id)
            assert (st.confidence, st.source, st.power) == ("unknown", "restart", None)
        # Read-back devices report their real state again; one-way devices stay unknown.
        await nc.commands.poll_readback()
        s3 = nc.registry.state("L-03")
        assert (s3.confidence, s3.brightness) == ("confirmed", 33)
        assert nc.registry.state("L-04").confidence == "unknown"
        # The simulated light kept its physical state across the restart.
        assert nc.sim.truth["L-04"].power is True
    finally:
        await nc.stop()


async def test_all_on_memory_survives_restart(core: RoomCore, fake_time: FakeTime) -> None:
    send(core, "L-04", power=True, brightness=30)
    await core.commands.idle()
    nc = await restart(core, fake_time)
    try:
        assert nc.commands.restore_patch(nc.registry.device("L-04")) == {
            "power": True,
            "brightness": 30,
            "colorTemp": 4000,
        }
    finally:
        await nc.stop()


async def test_definitions_persist(core: RoomCore, fake_time: FakeTime) -> None:
    await core.registry.update_device("L-04", DeviceUpdate(name="Big light", location="Centre"))
    await core.library.save_group(
        Group(id="desk", name="Desk", icon="lamp-desk", deviceIds=["L-06", "L-03"])
    )
    await core.library.delete_scene("scene-gaming")
    s = core.settings.settings
    await core.settings.save_settings(
        s.model_copy(
            update={"homeName": "Den", "units": s.units.model_copy(update={"clock": "24h"})}
        )
    )
    nc = await restart(core, fake_time)
    try:
        d = nc.registry.device("L-04")
        assert (d.name, d.location) == ("Big light", "Centre")
        assert "desk" in nc.registry.device("L-06").groupIds
        assert [g.id for g in nc.library.groups] == ["ceiling", "accents", "desk"]
        assert "scene-gaming" not in {x.id for x in nc.library.scenes}
        assert nc.settings.settings.homeName == "Den"
        assert nc.settings.settings.units.clock == "24h"
    finally:
        await nc.stop()


async def test_first_run_defaults_only_once(core: RoomCore, fake_time: FakeTime) -> None:
    for g in list(core.library.groups):
        await core.library.delete_group(g.id)
    nc = await restart(core, fake_time)
    try:
        assert nc.library.groups == []  # the owner's deletion is kept; defaults are not re-added
    finally:
        await nc.stop()


async def test_defaults_are_fahrenheit_and_12h(core: RoomCore) -> None:
    s = core.settings.settings
    assert (s.units.temperature, s.units.clock) == ("F", "12h")


async def test_phase5_database_drops_pin_sessions_and_retired_settings(
    config: AppConfig, fake_time: FakeTime
) -> None:
    """A database written before the PIN was removed (schema 1) upgrades without losing data."""
    path = config.db_path
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path)
    conn.executescript(MIGRATIONS[0])
    conn.execute("PRAGMA user_version = 1")
    conn.execute("INSERT INTO auth VALUES (1, '$argon2id$v=19$m=19456,t=2,p=1$x$y', 0)")
    conn.execute("INSERT INTO sessions VALUES ('h', 'p', 'panel', 0, 0, 9999999999999)")
    conn.execute("INSERT INTO meta VALUES ('setupComplete', '1')")
    old = {**DEFAULT_SETTINGS, "homeName": "Loft", "pinOnPanel": False}
    conn.execute("INSERT INTO settings VALUES (1, ?)", (json.dumps(old),))
    conn.commit()
    conn.close()

    c = RoomCore(config, clock=make_clock(fake_time))
    await c.start()
    try:
        assert c.settings.settings.homeName == "Loft"  # kept
        tables = {r["name"] for r in await c.db.fetchall("SELECT name FROM sqlite_master")}
        assert {"auth", "sessions"}.isdisjoint(tables)
        assert await c.db.get_meta("setupComplete") is None
        row = await c.db.fetchone("SELECT data FROM settings WHERE id = 1")
        assert row is not None
        assert "pinOnPanel" not in json.loads(row["data"])  # rewritten without the retired key
    finally:
        await c.stop()


async def test_climate_history_backfilled(core: RoomCore) -> None:
    day = await core.climate.history(24)
    assert 140 <= len(day) <= 145
    assert all(r.simulated for r in day)
    week = await core.climate.history(24 * 7)
    assert 160 <= len(week) <= 170


# ---- inventory ---------------------------------------------------------------------------------------
async def _core_with(config: AppConfig, fake_time: FakeTime, inv: Path) -> RoomCore:
    c = RoomCore(replace(config, inventory_path=inv), clock=make_clock(fake_time))
    await c.start()
    return c


async def test_single_device_inventory(
    config: AppConfig, fake_time: FakeTime, tmp_path: Path
) -> None:
    def one(d: dict[str, Any]) -> None:
        d["devices"] = [x for x in d["devices"] if x["id"] == "L-03"]
        d["defaults"]["groups"] = []
        d["defaults"]["scenes"] = []
        d["defaults"]["routines"] = []

    c = await _core_with(config, fake_time, write_inventory(tmp_path, one))
    try:
        assert [d.id for d in c.registry.devices] == ["L-03"]
        acks = c.commands.set_all(False, "panel")
        assert len(acks) == 1
        await c.commands.idle()
    finally:
        await c.stop()


async def test_twelve_device_inventory(
    config: AppConfig, fake_time: FakeTime, tmp_path: Path
) -> None:
    def twelve(d: dict[str, Any]) -> None:
        base = next(x for x in d["devices"] if x["id"] == "L-04")
        for i in range(8, 13):
            d["devices"].append({**base, "id": f"L-{i:02d}", "name": f"Extra {i}"})

    c = await _core_with(config, fake_time, write_inventory(tmp_path, twelve))
    try:
        assert len(c.registry.devices) == 12
        acks = c.commands.set_all(True, "panel")
        await c.commands.idle()
        assert len(acks) == 11  # L-02 is skipped (toggle, unknown)
        assert c.registry.state("L-12").power is True
    finally:
        await c.stop()


async def test_owner_names_survive_inventory_changes(
    config: AppConfig, fake_time: FakeTime, tmp_path: Path
) -> None:
    c = RoomCore(config, clock=make_clock(fake_time))
    await c.start()
    await c.registry.update_device("L-03", DeviceUpdate(name="Headboard"))
    await c.stop()

    def drop_l07(d: dict[str, Any]) -> None:
        d["devices"] = [x for x in d["devices"] if x["id"] != "L-07"]
        d["defaults"]["groups"][0]["deviceIds"].remove("L-07")
        for s in d["defaults"]["scenes"]:
            s["actions"] = [a for a in s["actions"] if a["deviceId"] != "L-07"]

    c2 = await _core_with(config, fake_time, write_inventory(tmp_path, drop_l07))
    try:
        assert c2.registry.device("L-03").name == "Headboard"
        assert "L-07" not in {d.id for d in c2.registry.devices}
        # Groups and scenes that mentioned the removed light are cleaned on load.
        assert all("L-07" not in g.deviceIds for g in c2.library.groups)
        act = await c2.library.activate_scene("scene-movie", "panel")
        assert "L-07" not in {r.deviceId for r in act.results}
        await c2.commands.idle()
        row = await c2.db.fetchone("SELECT 1 FROM device_state WHERE device_id = 'L-07'")
        assert row is None
    finally:
        await c2.stop()


async def test_hardware_adapters_are_unavailable(
    config: AppConfig, fake_time: FakeTime, tmp_path: Path
) -> None:
    """Real adapters arrive in Phase 7: their devices show offline and nothing is sent."""

    def real(d: dict[str, Any]) -> None:
        d["hubs"].append(
            {"id": "rm4-real", "name": "RM4", "transport": "ir", "adapter": "broadlink_ir"}
        )
        base = next(x for x in d["devices"] if x["id"] == "L-01")
        d["devices"].append(
            {
                **base,
                "id": "L-08",
                "name": "Real IR",
                "hubId": "rm4-real",
                "adapter": "broadlink_ir",
            }
        )

    c = await _core_with(config, fake_time, write_inventory(tmp_path, real))
    try:
        dev = c.registry.device("L-08")
        assert dev.simulated is False
        assert c.registry.state("L-08").online is False
        assert c.mode == "simulation"  # other devices are still simulated
        from roomos.core.errors import ApiError

        ack = send(c, "L-08", power=True)
        await c.commands.idle()
        assert ack.status == "pending"
        hubs = {h.id: (h.online, h.simulated) for h in c.registry.hubs()}
        assert hubs["rm4-real"] == (False, False)
        del ApiError
    finally:
        await c.stop()


def test_eleven_zones_map_to_fewer_devices(tmp_path: Path) -> None:
    """The room has more lighting zones than controllers; several zones can share one device."""
    from roomos.config import REPO_ROOT
    from roomos.models.room import RoomManifest

    raw = (REPO_ROOT / "config" / "room" / "placeholder-room.json").read_text()
    m = RoomManifest.model_validate_json(raw)
    first = m.elements[0]
    extra = [first.model_copy(update={"id": f"zone-{i}", "deviceId": "L-04"}) for i in range(11)]
    m2 = RoomManifest.model_validate(
        {
            **m.model_dump(mode="json", by_alias=True),
            "elements": [e.model_dump(mode="json", by_alias=True) for e in [*m.elements, *extra]],
        }
    )
    assert len({e.deviceId for e in m2.elements}) < len(m2.elements)


@pytest.mark.parametrize(
    ("mutate", "match"),
    [
        (lambda d: d["devices"][0].update(hubId="nope"), "hub"),
        (lambda d: d["devices"][0].update(profile="nope"), "profile"),
        (lambda d: d["devices"].append(dict(d["devices"][0])), "unique"),
    ],
)
def test_bad_inventory_is_refused(tmp_path: Path, mutate: Any, match: str) -> None:
    with pytest.raises(InventoryError, match=match):
        load_inventory(write_inventory(tmp_path, mutate))
