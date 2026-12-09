"""
SQLite storage (WAL) behind a single worker thread.

All database work runs on one dedicated thread, so the asyncio event loop never blocks on disk I/O
and SQLite sees a single writer (no lock contention). Callers `await` each operation, so an API
call returns only after its change is committed.

Durability: WAL with `synchronous=NORMAL`. A power cut can lose the last fraction of a second of
committed changes but cannot corrupt the database (SQLite documentation, "WAL mode"). Device state
is flushed on a short debounce; definitions (scenes, routines, settings) are written immediately.
"""

from __future__ import annotations

import asyncio
import logging
import sqlite3
from collections.abc import Callable, Iterable, Sequence
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any, TypeVar

log = logging.getLogger("roomos.db")

T = TypeVar("T")

# Each entry upgrades the schema by one version (PRAGMA user_version). Never edit a released
# entry: append a new one.
MIGRATIONS: list[str] = [
    # 1 — Phase 5 initial schema
    """
    CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);

    -- Device registry: the inventory plus the owner's edits (name, location, aliases).
    CREATE TABLE devices (
        id TEXT PRIMARY KEY, position INTEGER NOT NULL, data TEXT NOT NULL);
    -- Believed state and the last "on" settings (for All Lights On), per device.
    CREATE TABLE device_state (
        device_id TEXT PRIMARY KEY, data TEXT NOT NULL, memory TEXT, updated_at TEXT NOT NULL);

    CREATE TABLE groups (id TEXT PRIMARY KEY, position INTEGER NOT NULL, data TEXT NOT NULL);
    CREATE TABLE scenes (id TEXT PRIMARY KEY, position INTEGER NOT NULL, data TEXT NOT NULL);
    CREATE TABLE routines (id TEXT PRIMARY KEY, position INTEGER NOT NULL, data TEXT NOT NULL);
    CREATE TABLE settings (id INTEGER PRIMARY KEY CHECK (id = 1), data TEXT NOT NULL);

    -- Room manifests: the current one plus up to five earlier versions.
    CREATE TABLE room_versions (n INTEGER PRIMARY KEY, data TEXT NOT NULL);

    CREATE TABLE routine_runs (id TEXT PRIMARY KEY, at_ms INTEGER NOT NULL, data TEXT NOT NULL);
    CREATE INDEX routine_runs_at ON routine_runs (at_ms);
    -- Scheduled occurrences already handled, so none runs twice (clock jumps, restarts).
    CREATE TABLE sched_keys (key TEXT PRIMARY KEY, at_ms INTEGER NOT NULL);

    CREATE TABLE event_log (id TEXT PRIMARY KEY, at_ms INTEGER NOT NULL, data TEXT NOT NULL);
    CREATE INDEX event_log_at ON event_log (at_ms);

    CREATE TABLE climate (
        sensor_id TEXT NOT NULL, at_s INTEGER NOT NULL,
        temperature_c REAL NOT NULL, humidity REAL NOT NULL, simulated INTEGER NOT NULL,
        PRIMARY KEY (sensor_id, at_s)) WITHOUT ROWID;

    -- Owner PIN (Argon2id hash) and client sessions (SHA-256 of the token; never the token).
    CREATE TABLE auth (id INTEGER PRIMARY KEY CHECK (id = 1), pin_hash TEXT NOT NULL,
        changed_at_ms INTEGER NOT NULL);
    CREATE TABLE sessions (
        token_hash TEXT PRIMARY KEY, public_id TEXT NOT NULL UNIQUE, kind TEXT NOT NULL,
        created_ms INTEGER NOT NULL, last_seen_ms INTEGER NOT NULL, expires_ms INTEGER NOT NULL);
    """,
    # 2 — The owner PIN, sign-in sessions and first-run setup were removed (owner, 2026-12-09):
    # ROOM OS is open to the trusted home network only. The stored PIN hash and sessions go.
    """
    DROP TABLE IF EXISTS sessions;
    DROP TABLE IF EXISTS auth;
    DELETE FROM meta WHERE key = 'setupComplete';
    """,
]


class Database:
    def __init__(self, path: Path | str) -> None:
        self.path = str(path)
        self._executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="roomos-db")
        self._conn: sqlite3.Connection | None = None

    # ---- lifecycle ------------------------------------------------------------------------------
    async def open(self) -> None:
        await self._submit(self._open_sync)

    def _open_sync(self) -> None:
        if self.path != ":memory:":
            Path(self.path).parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(self.path, isolation_level=None, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL")
        conn.execute("PRAGMA synchronous=NORMAL")
        conn.execute("PRAGMA foreign_keys=ON")
        conn.execute("PRAGMA busy_timeout=5000")
        conn.execute("PRAGMA temp_store=MEMORY")
        self._conn = conn
        self._migrate(conn)

    def _migrate(self, conn: sqlite3.Connection) -> None:
        version = int(conn.execute("PRAGMA user_version").fetchone()[0])
        if version > len(MIGRATIONS):
            raise RuntimeError(
                f"Database schema {version} is newer than this ROOM OS build "
                f"({len(MIGRATIONS)}). Refusing to start rather than damage it."
            )
        for i in range(version, len(MIGRATIONS)):
            conn.execute("BEGIN IMMEDIATE")
            try:
                for statement in _split(MIGRATIONS[i]):
                    conn.execute(statement)
                conn.execute(f"PRAGMA user_version = {i + 1}")
                conn.execute("COMMIT")
            except Exception:
                conn.execute("ROLLBACK")
                raise
            log.info("database migrated", extra={"event": "db.migrate", "version": i + 1})

    async def close(self) -> None:
        if self._conn is not None:
            await self._submit(self._close_sync)
        self._executor.shutdown(wait=True)

    def _close_sync(self) -> None:
        assert self._conn is not None
        try:
            self._conn.execute("PRAGMA optimize")
            self._conn.execute("PRAGMA wal_checkpoint(TRUNCATE)")
        finally:
            self._conn.close()
            self._conn = None

    # ---- operations -----------------------------------------------------------------------------
    async def _submit(self, fn: Callable[[], T]) -> T:
        loop = asyncio.get_running_loop()
        return await loop.run_in_executor(self._executor, fn)

    async def run(self, fn: Callable[[sqlite3.Connection], T]) -> T:
        """Runs `fn(conn)` in one transaction on the database thread."""

        def job() -> T:
            conn = self._require()
            conn.execute("BEGIN IMMEDIATE")
            try:
                result = fn(conn)
                conn.execute("COMMIT")
                return result
            except BaseException:
                conn.execute("ROLLBACK")
                raise

        return await self._submit(job)

    async def execute(self, sql: str, params: Sequence[Any] = ()) -> None:
        await self.run(lambda c: c.execute(sql, params))

    async def executemany(self, sql: str, rows: Iterable[Sequence[Any]]) -> None:
        batch = list(rows)
        await self.run(lambda c: c.executemany(sql, batch))

    async def fetchall(self, sql: str, params: Sequence[Any] = ()) -> list[sqlite3.Row]:
        return await self._submit(lambda: self._require().execute(sql, params).fetchall())

    async def fetchone(self, sql: str, params: Sequence[Any] = ()) -> sqlite3.Row | None:
        row: sqlite3.Row | None = await self._submit(
            lambda: self._require().execute(sql, params).fetchone()
        )
        return row

    def _require(self) -> sqlite3.Connection:
        if self._conn is None:
            raise RuntimeError("Database is not open")
        return self._conn

    # ---- small key/value helpers ----------------------------------------------------------------
    async def get_meta(self, key: str) -> str | None:
        row = await self.fetchone("SELECT value FROM meta WHERE key = ?", (key,))
        return None if row is None else str(row["value"])

    async def set_meta(self, key: str, value: str) -> None:
        await self.execute(
            "INSERT INTO meta (key, value) VALUES (?, ?) "
            "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            (key, value),
        )

    async def size_bytes(self) -> int:
        def job() -> int:
            conn = self._require()
            pages = int(conn.execute("PRAGMA page_count").fetchone()[0])
            size = int(conn.execute("PRAGMA page_size").fetchone()[0])
            return pages * size

        return await self._submit(job)


def _split(script: str) -> list[str]:
    """Splits a migration into statements. Whole-line `--` comments are dropped first."""
    code = "\n".join(ln for ln in script.splitlines() if not ln.strip().startswith("--"))
    return [s.strip() for s in code.split(";") if s.strip()]
