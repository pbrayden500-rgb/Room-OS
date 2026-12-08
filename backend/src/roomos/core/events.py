"""
Event bus: every change in ROOM OS becomes one `ApiEvent` with a global, increasing `seq`.

The event is serialised to JSON once and shared by every WebSocket client (cheap with many
clients). Each subscriber has a bounded queue; a subscriber that falls too far behind is dropped
and reconnects, receiving a fresh snapshot, so a slow phone can never stall the service.
"""

from __future__ import annotations

import asyncio
import json
import logging
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

log = logging.getLogger("roomos.events")

QUEUE_LIMIT = 512


@dataclass(eq=False)
class Subscriber:
    queue: asyncio.Queue[tuple[int, str] | None] = field(
        default_factory=lambda: asyncio.Queue(maxsize=QUEUE_LIMIT)
    )
    overflowed: bool = False


class EventBus:
    def __init__(self) -> None:
        self.seq = 0
        self._subscribers: set[Subscriber] = set()
        self._listeners: list[Callable[[dict[str, Any]], None]] = []

    def publish(self, event: dict[str, Any]) -> int:
        self.seq += 1
        text = json.dumps({"seq": self.seq, "event": event}, separators=(",", ":"))
        for sub in list(self._subscribers):
            if sub.overflowed:
                continue
            try:
                sub.queue.put_nowait((self.seq, text))
            except asyncio.QueueFull:
                sub.overflowed = True
                log.warning("event subscriber too slow; dropping it", extra={"event": "ws.drop"})
                self._subscribers.discard(sub)
                # Wake the reader so it can close the socket.
                try:
                    sub.queue.get_nowait()
                    sub.queue.put_nowait(None)
                except (asyncio.QueueEmpty, asyncio.QueueFull):
                    pass
        for listener in self._listeners:
            try:
                listener(event)
            except Exception:
                log.exception("event listener failed", extra={"event": "bus.listener_error"})
        return self.seq

    def subscribe(self) -> Subscriber:
        sub = Subscriber()
        self._subscribers.add(sub)
        return sub

    def unsubscribe(self, sub: Subscriber) -> None:
        self._subscribers.discard(sub)

    def listen(self, fn: Callable[[dict[str, Any]], None]) -> None:
        """In-process listener (tests, diagnostics). Called synchronously for every event."""
        self._listeners.append(fn)

    def close_all(self) -> None:
        """Ends every subscription (service restart): clients reconnect and resync."""
        for sub in list(self._subscribers):
            sub.overflowed = True
            while True:
                try:
                    sub.queue.put_nowait(None)
                    break
                except asyncio.QueueFull:
                    sub.queue.get_nowait()
        self._subscribers.clear()

    @property
    def subscriber_count(self) -> int:
        return len(self._subscribers)
