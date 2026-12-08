"""Time helpers. ISO strings match JavaScript's `Date.prototype.toISOString()` exactly."""

from __future__ import annotations

import secrets
from datetime import UTC, datetime


def iso_from_ms(ms: float) -> str:
    dt = datetime.fromtimestamp(ms / 1000, tz=UTC)
    return dt.strftime("%Y-%m-%dT%H:%M:%S.") + f"{dt.microsecond // 1000:03d}Z"


def ms_from_iso(value: str) -> float:
    return datetime.fromisoformat(value.replace("Z", "+00:00")).timestamp() * 1000


def new_id(prefix: str) -> str:
    """Random identifier such as `cmd_3f9a1c0b2d7e`. Matches the contract's EntityId pattern."""
    return f"{prefix}_{secrets.token_hex(6)}"
