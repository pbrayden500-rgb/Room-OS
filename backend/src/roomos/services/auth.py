"""
Owner authentication (docs/SECURITY_PLAN.md §3).

- The owner PIN is stored only as an Argon2id hash (argon2-cffi; time cost 2, 19 MiB, one lane:
  the OWASP minimum profile). Hashing runs off the event loop.
- A screen or phone becomes a trusted client by entering the owner PIN once. It receives a random
  256-bit session token in an HttpOnly, SameSite=Strict cookie. Only a SHA-256 digest of the token
  is stored. Sessions expire after 30 days unused (a year for the wall panel) and can be revoked.
- A correct PIN also unlocks owner actions for 5 minutes, extended by each owner action (owner
  decision Q-32). The unlock lives in memory only, so a restart locks everything again.
- Wrong PINs are rate limited per client (5 tries, then a lock of 60 s that doubles up to 15 min)
  and globally (20 failures in 10 minutes lock PIN entry for everyone for 5 minutes), because a
  4-digit PIN is otherwise easy to guess.
"""

from __future__ import annotations

import asyncio
import hashlib
import logging
import secrets
from dataclasses import dataclass, field
from typing import Literal

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError

from ..core.clock import ClockService
from ..core.db import Database
from ..core.errors import ApiError
from .activity import ActivityLog

log = logging.getLogger("roomos.auth")

ClientKind = Literal["panel", "personal"]

OWNER_UNLOCK_MS = 5 * 60_000
SESSION_IDLE_MS = {"panel": 365 * 86_400_000, "personal": 30 * 86_400_000}
#: Write `last_seen` to the database at most this often per session.
TOUCH_PERSIST_MS = 3_600_000
CLIENT_MAX_FAILURES = 5
LOCK_BASE_MS = 60_000
LOCK_MAX_MS = 15 * 60_000
GLOBAL_WINDOW_MS = 10 * 60_000
GLOBAL_MAX_FAILURES = 20
GLOBAL_LOCK_MS = 5 * 60_000
MAX_SESSIONS = 32

_hasher = PasswordHasher(time_cost=2, memory_cost=19_456, parallelism=1, hash_len=32, salt_len=16)


def token_digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


@dataclass
class Session:
    digest: str
    public_id: str
    kind: ClientKind
    created_ms: float
    last_seen_ms: float
    expires_ms: float
    persisted_seen_ms: float = 0.0
    owner_until_ms: float = 0.0


@dataclass
class _Attempts:
    failures: int = 0
    locks: int = 0
    locked_until_ms: float = 0.0


@dataclass
class _Global:
    failures: list[float] = field(default_factory=list)
    locked_until_ms: float = 0.0


class AuthService:
    def __init__(self, db: Database, clock: ClockService, activity: ActivityLog) -> None:
        self.db = db
        self.clock = clock
        self.activity = activity
        self.pin_hash: str | None = None
        self.sessions: dict[str, Session] = {}
        self._attempts: dict[str, _Attempts] = {}
        self._global = _Global()
        self._lock = asyncio.Lock()

    # Rate limits use the host's monotonic clock, so changing the time cannot lift a lockout.
    def _mono_ms(self) -> float:
        return self.clock.monotonic() * 1000

    async def load(self) -> None:
        row = await self.db.fetchone("SELECT pin_hash FROM auth WHERE id = 1")
        self.pin_hash = None if row is None else str(row["pin_hash"])
        now = self.clock.now_ms()
        await self.db.execute("DELETE FROM sessions WHERE expires_ms < ?", (int(now),))
        for r in await self.db.fetchall("SELECT * FROM sessions"):
            kind: ClientKind = "panel" if r["kind"] == "panel" else "personal"
            self.sessions[r["token_hash"]] = Session(
                digest=r["token_hash"],
                public_id=r["public_id"],
                kind=kind,
                created_ms=float(r["created_ms"]),
                last_seen_ms=float(r["last_seen_ms"]),
                expires_ms=float(r["expires_ms"]),
                persisted_seen_ms=float(r["last_seen_ms"]),
            )

    @property
    def pin_set(self) -> bool:
        return self.pin_hash is not None

    # ---- PIN ------------------------------------------------------------------------------------
    async def set_pin(self, pin: str) -> None:
        digest = await asyncio.to_thread(_hasher.hash, pin)
        self.pin_hash = digest
        await self.db.execute(
            "INSERT INTO auth (id, pin_hash, changed_at_ms) VALUES (1, ?, ?) "
            "ON CONFLICT(id) DO UPDATE SET pin_hash = excluded.pin_hash, "
            "changed_at_ms = excluded.changed_at_ms",
            (digest, int(self.clock.now_ms())),
        )

    def _check_locked(self, client: str) -> None:
        now = self._mono_ms()
        until = max(
            self._global.locked_until_ms, self._attempts.get(client, _Attempts()).locked_until_ms
        )
        if now < until:
            secs = int((until - now) // 1000) + 1
            raise ApiError(
                "rate_limited", f"Too many attempts. Try again in {secs} s.", retry_after_s=secs
            )

    async def verify_pin(self, pin: str, client: str) -> bool:
        """Checks the owner PIN with rate limiting. True when no PIN is set yet (first-run setup)."""
        async with self._lock:  # one check at a time: no parallel guessing
            self._check_locked(client)
            if self.pin_hash is None:
                return True
            ok = await asyncio.to_thread(_verify, self.pin_hash, pin)
            if ok:
                self._attempts.pop(client, None)
                if _hasher.check_needs_rehash(self.pin_hash):
                    await self.set_pin(pin)
                return True
            self._record_failure(client)
            return False

    def _record_failure(self, client: str) -> None:
        now = self._mono_ms()
        a = self._attempts.setdefault(client, _Attempts())
        a.failures += 1
        if a.failures >= CLIENT_MAX_FAILURES:
            lock_ms = min(LOCK_MAX_MS, LOCK_BASE_MS * (2**a.locks))
            a.locks += 1
            a.failures = 0
            a.locked_until_ms = now + lock_ms
            self.activity.write(
                "warn",
                "security",
                f"PIN entry locked for {int(lock_ms // 1000)} s after {CLIENT_MAX_FAILURES} wrong attempts.",
            )
        g = self._global
        g.failures = [t for t in g.failures if now - t < GLOBAL_WINDOW_MS] + [now]
        if len(g.failures) >= GLOBAL_MAX_FAILURES:
            g.failures.clear()
            g.locked_until_ms = now + GLOBAL_LOCK_MS
            self.activity.write(
                "warn",
                "security",
                "Too many wrong PINs from several screens: PIN entry locked for 5 min.",
            )

    async def require_pin(self, pin: str, client: str) -> None:
        if not await self.verify_pin(pin, client):
            raise ApiError("forbidden", "Incorrect PIN.")

    # ---- sessions -------------------------------------------------------------------------------
    async def create_session(self, kind: ClientKind) -> tuple[str, Session]:
        token = secrets.token_urlsafe(32)
        now = self.clock.now_ms()
        s = Session(
            digest=token_digest(token),
            public_id=secrets.token_hex(4),
            kind=kind,
            created_ms=now,
            last_seen_ms=now,
            expires_ms=now + SESSION_IDLE_MS[kind],
            persisted_seen_ms=now,
        )
        self.sessions[s.digest] = s
        await self.db.execute(
            "INSERT INTO sessions (token_hash, public_id, kind, created_ms, last_seen_ms, expires_ms) "
            "VALUES (?, ?, ?, ?, ?, ?)",
            (s.digest, s.public_id, s.kind, int(now), int(now), int(s.expires_ms)),
        )
        if len(self.sessions) > MAX_SESSIONS:
            oldest = sorted(self.sessions.values(), key=lambda x: x.last_seen_ms)
            for old in oldest[: len(self.sessions) - MAX_SESSIONS]:
                await self.revoke(old.digest)
        return token, s

    def session_for(self, token: str | None) -> Session | None:
        if not token or len(token) > 128:
            return None
        s = self.sessions.get(token_digest(token))
        if s is None:
            return None
        if self.clock.now_ms() > s.expires_ms:
            self.sessions.pop(s.digest, None)
            return None
        return s

    async def touch(self, s: Session) -> None:
        now = self.clock.now_ms()
        s.last_seen_ms = now
        s.expires_ms = now + SESSION_IDLE_MS[s.kind]
        if now - s.persisted_seen_ms >= TOUCH_PERSIST_MS:
            s.persisted_seen_ms = now
            await self.db.execute(
                "UPDATE sessions SET last_seen_ms = ?, expires_ms = ? WHERE token_hash = ?",
                (int(now), int(s.expires_ms), s.digest),
            )

    async def revoke(self, digest: str) -> None:
        self.sessions.pop(digest, None)
        await self.db.execute("DELETE FROM sessions WHERE token_hash = ?", (digest,))

    async def revoke_others(self, keep: str | None) -> int:
        others = [d for d in self.sessions if d != keep]
        for d in others:
            self.sessions.pop(d, None)
        await self.db.execute("DELETE FROM sessions WHERE token_hash != ?", (keep or "",))
        return len(others)

    # ---- owner unlock ---------------------------------------------------------------------------
    def unlock_owner(self, s: Session | None) -> None:
        if s is not None:
            s.owner_until_ms = self._mono_ms() + OWNER_UNLOCK_MS

    def owner_active(self, s: Session | None) -> bool:
        return s is not None and self._mono_ms() < s.owner_until_ms

    def owner_until_wall_ms(self, s: Session | None) -> float | None:
        if not self.owner_active(s):
            return None
        assert s is not None
        return self.clock.now_ms() + (s.owner_until_ms - self._mono_ms())

    def lock_owner(self, s: Session | None) -> None:
        if s is not None:
            s.owner_until_ms = 0.0

    def extend_owner(self, s: Session | None) -> None:
        if self.owner_active(s):
            self.unlock_owner(s)

    def reset_memory(self) -> None:
        self.pin_hash = None
        self.sessions.clear()
        self._attempts.clear()
        self._global = _Global()


def _verify(digest: str, pin: str) -> bool:
    try:
        return _hasher.verify(digest, pin)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False
