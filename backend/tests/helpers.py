"""Small helpers shared by the test modules."""

from __future__ import annotations

from typing import Any

from roomos.core.room_core import RoomCore
from roomos.models.contracts import CommandAck, CommandRequest, StatePatch


class Events:
    """Records every event the core publishes."""

    def __init__(self, core: RoomCore) -> None:
        self.items: list[dict[str, Any]] = []
        core.bus.listen(self.items.append)

    def of(self, kind: str) -> list[dict[str, Any]]:
        return [e for e in self.items if e["type"] == kind]

    def results(self, command_id: str | None = None) -> list[dict[str, Any]]:
        out = [e["result"] for e in self.of("command")]
        return [r for r in out if command_id is None or r["commandId"] == command_id]

    def result(self, command_id: str) -> dict[str, Any]:
        found = self.results(command_id)
        assert len(found) == 1, found
        return found[0]


def send(core: RoomCore, device_id: str, source: str = "panel", **patch: Any) -> CommandAck:
    return core.commands.send(
        CommandRequest.model_validate(
            {
                "deviceId": device_id,
                "patch": StatePatch.model_validate(patch).fields(),
                "source": source,
            }
        )
    )
