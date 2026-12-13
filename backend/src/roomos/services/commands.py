"""
Command delivery through independent per-transport queues ("lanes").

- One lane per IR hub and per RF hub: a blaster sends one code at a time, with a short gap.
- One lane per Bluetooth light, with at most two Bluetooth operations at once `[PROPOSED]`
  (Pi 5 limits are `[NEEDS-TEST]`).
- One lane per Wi-Fi or wired device.
A slow or failing lane never blocks another: an IR timeout does not delay the RF ceiling lights.

Rules (docs/API_CONTRACT.md §3): a newer command for a device replaces its queued command that
has not started (the older one is reported `superseded` and the newer carries both changes);
one-way devices only ever reach `assumed`; a read-back device is `confirmed` only after reading
its state back, never from a write acknowledgement alone.
"""

from __future__ import annotations

import asyncio
import contextlib
import logging
from dataclasses import dataclass, field
from typing import Any

from ..adapters.base import AdapterError, DeviceCommand
from ..core.clock import ClockService
from ..core.errors import ApiError
from ..core.events import EventBus
from ..domain.lightlogic import (
    PatchRejected,
    apply_to_state,
    differs,
    merge_patches,
    normalize_patch,
)
from ..models.contracts import (
    ApiErrorBody,
    CommandAck,
    CommandRequest,
    CommandResult,
    CommandSource,
    CommandStatus,
    Device,
    DeviceState,
    ErrorCode,
    PendingCommand,
    StateCorrection,
    StateError,
    StatePatch,
)
from ..timeutil import iso_from_ms, new_id
from .activity import ActivityLog
from .registry import Registry

log = logging.getLogger("roomos.commands")

#: Gap between two commands on one IR or RF hub, in ms (simulation value; `[NEEDS-TEST]`).
HUB_GAP_MS = 90
#: Safety-net timeouts per transport, in seconds, on top of each adapter's own handling.
TRANSPORT_TIMEOUT_S = {"ir": 8.0, "rf": 8.0, "ble": 15.0, "wifi": 10.0, "wired": 10.0}
LANE_DEPTH = 64
BLE_CONCURRENCY = 2


@dataclass
class QueueItem:
    command_id: str
    device_id: str
    patch: StatePatch
    notes: list[str]
    source: CommandSource
    enqueued_ms: float
    started: bool = False
    superseded: bool = False


@dataclass
class Lane:
    key: str
    gap_ms: float
    semaphore: asyncio.Semaphore | None = None
    queue: asyncio.Queue[QueueItem] = field(default_factory=lambda: asyncio.Queue(LANE_DEPTH))
    task: asyncio.Task[None] | None = None


class CommandService:
    def __init__(
        self,
        registry: Registry,
        bus: EventBus,
        clock: ClockService,
        activity: ActivityLog,
        latency_scale: float = 1.0,
    ) -> None:
        self.registry = registry
        self.bus = bus
        self.clock = clock
        self.activity = activity
        self.latency_scale = latency_scale
        self.lanes: dict[str, Lane] = {}
        self.queued: dict[str, QueueItem] = {}
        self._ble = asyncio.Semaphore(BLE_CONCURRENCY)
        self._tasks: set[asyncio.Task[Any]] = set()
        self._closed = False

    # ---- public ---------------------------------------------------------------------------------
    def send(self, request: CommandRequest) -> CommandAck:
        """Validates and queues a command. The outcome arrives later as a `command` event."""
        if self._closed:
            raise ApiError("offline", "ROOM OS is shutting down; nothing was sent.")
        device = self.registry.device(request.deviceId)
        state = self.registry.state(device.id)
        try:
            norm = normalize_patch(device, request.patch)
        except PatchRejected as exc:
            raise ApiError(exc.error.code, exc.error.message) from exc
        patch = norm.patch
        if (
            device.capabilities.power.mode == "toggle"
            and patch.power is not None
            and state.power is None
        ):
            raise ApiError(
                "state_unknown",
                f"{device.name} only has a power toggle and its state is unknown. "
                "Use “Set state” first so the toggle goes the right way.",
            )

        lane = self._lane(device)
        if lane.queue.full():
            raise ApiError("rate_limited", "Too many commands are waiting. Try again shortly.")
        command_id = new_id("cmd")
        merged = patch
        notes = list(norm.notes)
        prev = self.queued.get(device.id)
        if prev is not None and not prev.started:
            prev.superseded = True
            merged = merge_patches(prev.patch, patch)
            self._result(
                prev, "superseded", None, "Replaced by a newer command before it was sent."
            )
        item = QueueItem(
            command_id=command_id,
            device_id=device.id,
            patch=merged,
            notes=notes,
            source=request.source,
            enqueued_ms=self.clock.now_ms(),
        )
        self.queued[device.id] = item
        self.registry.set_state(
            state.model_copy(
                update={
                    "pending": PendingCommand(
                        commandId=command_id,
                        requested=merged,
                        stage="queued",
                        since=iso_from_ms(item.enqueued_ms),
                    )
                }
            ),
            persist=False,
        )
        lane.queue.put_nowait(item)
        return CommandAck(commandId=command_id, deviceId=device.id, status="pending")

    def set_all(self, power: bool, source: CommandSource) -> list[CommandAck]:
        """
        All Lights On / Off. Lights that are offline, or toggle-only with unknown state, are
        skipped. Turning on restores each light's previous brightness and colour or white where
        the light supports it (owner decision Q-30); a light already on only gets `power: on`.
        """
        acks: list[CommandAck] = []
        skipped = 0
        for d in self.registry.devices:
            st = self.registry.state(d.id)
            if not st.online or not self.registry.reachable(d):
                skipped += 1
                continue
            if d.capabilities.power.mode == "toggle" and st.power is None:
                skipped += 1
                continue
            patch = self.restore_patch(d) if power and st.power is not True else {"power": power}
            try:
                acks.append(
                    self.send(
                        CommandRequest(
                            deviceId=d.id, patch=StatePatch.model_validate(patch), source=source
                        )
                    )
                )
            except ApiError:
                skipped += 1
        extra = f", {skipped} skipped: offline or unknown" if skipped else ""
        self.activity.write(
            "info", "command", f"All lights {'on' if power else 'off'} ({len(acks)} sent{extra})."
        )
        return acks

    def restore_patch(self, device: Device) -> dict[str, Any]:
        """`power: on` plus the light's last settings, limited to what it supports."""
        patch: dict[str, Any] = {"power": True}
        mem = self.registry.memory.get(device.id)
        if not mem:
            return patch
        caps = device.capabilities
        if caps.brightness is not None and isinstance(mem.get("brightness"), int):
            patch["brightness"] = mem["brightness"]
        mode = mem.get("mode")
        effect_ids = {e.id for e in caps.effects.list} if caps.effects else set()
        if mode == "effect" and mem.get("effect") in effect_ids:
            patch["effect"] = mem["effect"]
        elif mode == "color" and caps.color is not None and mem.get("color"):
            patch["color"] = mem["color"]
        elif mode == "white" and caps.colorTemp is not None and mem.get("colorTemp"):
            patch["colorTemp"] = mem["colorTemp"]
        return patch

    async def idle(self) -> None:
        """Waits until every lane is empty (tests, shutdown)."""
        while True:
            lanes = list(self.lanes.values())
            await asyncio.gather(*(lane.queue.join() for lane in lanes))
            if len(lanes) == len(self.lanes) and all(lane.queue.empty() for lane in lanes):
                return

    async def stop(self) -> None:
        self._closed = True
        for lane in self.lanes.values():
            if lane.task:
                lane.task.cancel()
        for t in list(self._tasks):
            t.cancel()
        tasks = [lane.task for lane in self.lanes.values() if lane.task] + list(self._tasks)
        await asyncio.gather(*tasks, return_exceptions=True)
        # Commands that never ran: report them so no client waits forever.
        for item in list(self.queued.values()):
            if not item.started and not item.superseded:
                self._fail(item, "offline", "ROOM OS stopped before the command was sent.")
        self.queued.clear()

    # ---- lanes ----------------------------------------------------------------------------------
    def lane_key(self, device: Device) -> str:
        if device.transport in ("ir", "rf"):
            return f"{device.transport}:{device.hubId or device.id}"
        return f"{device.transport}:{device.id}"

    def _lane(self, device: Device) -> Lane:
        key = self.lane_key(device)
        lane = self.lanes.get(key)
        if lane is None:
            lane = Lane(
                key=key,
                gap_ms=HUB_GAP_MS if device.transport in ("ir", "rf") else 0,
                semaphore=self._ble if device.transport == "ble" else None,
            )
            lane.task = asyncio.create_task(self._run_lane(lane), name=f"lane:{key}")
            self.lanes[key] = lane
        return lane

    async def _run_lane(self, lane: Lane) -> None:
        while True:
            item = await lane.queue.get()
            try:
                if item.superseded:
                    continue
                if lane.semaphore is not None:
                    async with lane.semaphore:
                        await self._execute(item)
                else:
                    await self._execute(item)
                if lane.gap_ms:
                    await asyncio.sleep(lane.gap_ms * self.latency_scale / 1000)
            except asyncio.CancelledError:
                raise
            except Exception:
                log.exception("command failed unexpectedly", extra={"event": "command.crash"})
                with contextlib.suppress(Exception):
                    self._fail(item, "rejected", "ROOM OS could not send this command.")
            finally:
                lane.queue.task_done()

    # ---- execution ------------------------------------------------------------------------------
    async def _execute(self, item: QueueItem) -> None:
        item.started = True
        if self.queued.get(item.device_id) is item:
            del self.queued[item.device_id]
        device = self.registry.find(item.device_id)
        if device is None:
            return
        self._set_stage(item, "sending")
        adapter = self.registry.adapter_for(device)
        st = self.registry.state(device.id)
        toggle = (
            device.capabilities.power.mode == "toggle"
            and item.patch.power is not None
            and st.power != item.patch.power
        )
        timeout = TRANSPORT_TIMEOUT_S.get(device.transport, 10.0)
        # asyncio.timeout, not wait_for: on Python 3.11 wait_for can swallow a cancellation
        # that arrives as the send finishes, and the lane would then never stop.
        try:
            async with asyncio.timeout(timeout):
                report = await adapter.send(
                    DeviceCommand(device=device, patch=item.patch, toggle_power=toggle)
                )
        except AdapterError as exc:
            self._fail(item, exc.code, exc.message)
            return
        except TimeoutError:
            self._fail(item, "timeout", f"{device.name} did not respond in time.")
            return

        st = self.registry.state(device.id)
        now = iso_from_ms(self.clock.now_ms())
        believed = apply_to_state(st, item.patch).model_copy(
            update={
                "confidence": "assumed",
                "source": item.source,
                "updatedAt": now,
                "online": True,
                "lastError": None,
            }
        )
        notes = [*item.notes, *report.notes]

        if device.feedback == "none":
            believed = self._clear_pending(believed, item)
            notes.append(
                "Sent by infrared. The light cannot report back, so the state is assumed."
                if device.transport == "ir"
                else "Sent by radio. The light cannot report back, so the state is assumed."
            )
            self.registry.set_state(believed)
            self._result(item, "assumed", None, " ".join(notes))
            return

        # A read-back device: the write was acknowledged; confirm it by reading the state back.
        if believed.pending is not None and believed.pending.commandId == item.command_id:
            believed = believed.model_copy(
                update={"pending": believed.pending.model_copy(update={"stage": "verifying"})}
            )
        self.registry.set_state(believed)
        try:
            async with asyncio.timeout(timeout):
                values = await adapter.read_back(device)
        except (AdapterError, TimeoutError):
            st = self._clear_pending(self.registry.state(device.id), item)
            self.registry.set_state(st)
            notes.append("Sent, but reading the state back failed, so it is not confirmed.")
            self._result(item, "assumed", None, " ".join(notes))
            self.activity.write(
                "warn", "command", f"{device.name}: read-back failed; state assumed.", device.id
            )
            return
        st = self._clear_pending(self.registry.state(device.id), item)
        self.registry.set_state(
            st.model_copy(
                update={
                    **values.state_fields(),
                    "confidence": "confirmed",
                    "updatedAt": iso_from_ms(self.clock.now_ms()),
                }
            )
        )
        self._result(
            item,
            "confirmed",
            None,
            " ".join(notes) if notes else "Confirmed by reading the state back.",
        )

    def _set_stage(self, item: QueueItem, stage: str) -> None:
        st = self.registry.state(item.device_id)
        if st.pending is not None and st.pending.commandId == item.command_id:
            self.registry.set_state(
                st.model_copy(update={"pending": st.pending.model_copy(update={"stage": stage})}),
                persist=False,
            )

    @staticmethod
    def _clear_pending(st: Any, item: QueueItem) -> Any:
        if st.pending is not None and st.pending.commandId == item.command_id:
            return st.model_copy(update={"pending": None})
        return st

    def _fail(self, item: QueueItem, code: ErrorCode, message: str) -> None:
        device = self.registry.find(item.device_id)
        st = self._clear_pending(self.registry.state(item.device_id), item)
        upd: dict[str, Any] = {
            "lastError": StateError(
                code=code, message=message[:240], at=iso_from_ms(self.clock.now_ms())
            )
        }
        if code in ("offline", "hub_offline"):
            upd["online"] = False
        self.registry.set_state(st.model_copy(update=upd), persist=False)
        self._result(item, "failed", ApiErrorBody(code=code, message=message[:240]), None)
        name = device.name if device else item.device_id
        self.activity.write("error", "command", f"{name}: {message}", item.device_id)

    def _result(
        self,
        item: QueueItem,
        status: CommandStatus,
        error: ApiErrorBody | None,
        note: str | None,
    ) -> None:
        latency = max(0, min(120_000, round(self.clock.now_ms() - item.enqueued_ms)))
        result = CommandResult(
            commandId=item.command_id,
            deviceId=item.device_id,
            source=item.source,
            status=status,
            error=error,
            note=note[:240] if note else None,
            latencyMs=latency,
            at=iso_from_ms(self.clock.now_ms()),
        )
        self.bus.publish({"type": "command", "result": result.model_dump(mode="json")})
        device = self.registry.find(item.device_id)
        log.info(
            "command %s",
            status,
            extra={
                "event": "command.result",
                "command_id": item.command_id,
                "device_id": item.device_id,
                "status": status,
                "latency_ms": latency,
                "source": item.source,
                "error": error.code if error else None,
                "simulated": device.simulated if device else None,
            },
        )

    # ---- read-back ------------------------------------------------------------------------------
    async def poll_readback(self, only: str | None = None) -> None:
        """Reads back every idle, reachable read-back device; corrects drift."""
        for d in list(self.registry.devices):
            if d.feedback != "readback" or (only is not None and d.id != only):
                continue
            st = self.registry.state(d.id)
            if st.pending is not None or not st.online or not self.registry.reachable(d):
                continue
            try:
                values = await self.registry.adapter_for(d).read_back(d)
            except AdapterError:
                continue
            st = self.registry.state(d.id)
            if st.pending is not None:
                continue  # a command started meanwhile; it will confirm itself
            drift = differs(st, values)
            if drift or st.confidence != "confirmed":
                self.registry.set_state(
                    st.model_copy(
                        update={
                            **values.state_fields(),
                            "confidence": "confirmed",
                            "source": "readback",
                            "updatedAt": iso_from_ms(self.clock.now_ms()),
                        }
                    )
                )
                if drift and st.confidence != "unknown":
                    self.activity.write(
                        "info",
                        "drift",
                        f"{d.name} changed outside ROOM OS (detected by read-back).",
                        d.id,
                    )

    def poll_soon(self, device_id: str | None = None, delay_s: float = 0.6) -> None:
        async def later() -> None:
            await asyncio.sleep(delay_s * self.latency_scale)
            await self.poll_readback(device_id)

        if self._closed:
            return
        t = asyncio.create_task(later())
        self._tasks.add(t)
        t.add_done_callback(self._tasks.discard)

    # ---- "Set state" ----------------------------------------------------------------------------
    def correct_state(self, device_id: str, correction: StateCorrection) -> DeviceState:
        """Corrects what ROOM OS believes about a one-way light. Nothing is sent."""
        d = self.registry.device(device_id)
        if d.feedback == "readback":
            raise ApiError(
                "invalid", f"{d.name} reports its own state; it cannot be corrected by hand."
            )
        st = self.registry.state(device_id)
        upd: dict[str, Any] = {"power": correction.power}
        if correction.color is not None and correction.colorTemp is not None:
            raise ApiError("invalid", "Choose a colour or a white, not both.")
        if correction.brightness is not None:
            upd["brightness"] = correction.brightness
        if correction.color is not None:
            upd.update(color=correction.color, mode="color")
        if correction.colorTemp is not None:
            upd.update(colorTemp=correction.colorTemp, mode="white")
        brightness = upd.get("brightness", st.brightness)
        mode = upd.get("mode", st.mode)
        if correction.power and brightness is None:
            upd["brightness"] = d.capabilities.brightness.max if d.capabilities.brightness else 100
        if correction.power and mode is None:
            upd["mode"] = "color" if d.capabilities.color else "white"
        upd.update(
            confidence="assumed",
            source="correction",
            updatedAt=iso_from_ms(self.clock.now_ms()),
            lastError=None,
        )
        nxt = st.model_copy(update=upd)
        self.registry.set_state(nxt)
        self.activity.write(
            "info", "device", f"{d.name}: shown state corrected by hand (nothing sent).", device_id
        )
        return nxt
