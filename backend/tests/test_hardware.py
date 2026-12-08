"""
Hardware tests run only on the Raspberry Pi with real devices (Phase 7), never in CI.

Select them with `pytest -m hardware`. Nothing here sends a command to a real light yet: real
adapters do not exist in Phase 5, and every hardware claim stays `[NEEDS-TEST]` until measured.
"""

from __future__ import annotations

import pytest


@pytest.mark.hardware
def test_placeholder_for_phase_7() -> None:
    pytest.skip("Real adapters arrive in Phase 7; nothing to test on hardware yet.")
