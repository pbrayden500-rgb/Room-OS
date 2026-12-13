"""
Groups, scenes and routine definitions: validation, persistence and scene activation.

Every definition is validated against the live registry: a scene or routine action must suit the
device's capabilities (contract §7), names are unique where the contract says so, and a scene used
by a routine cannot be deleted.
"""

from __future__ import annotations

import logging
from typing import Any

from pydantic import BaseModel

from ..core.clock import ClockService
from ..core.db import Database
from ..core.errors import ApiError
from ..core.events import EventBus
from ..domain.lightlogic import PatchRejected, normalize_patch
from ..models.contracts import (
    CommandRequest,
    CommandSource,
    DeviceRoutineAction,
    Group,
    Routine,
    RoutineAction,
    Scene,
    SceneAction,
    SceneActivation,
    SceneResult,
    SceneRoutineAction,
    StatePatch,
)
from ..timeutil import iso_from_ms
from .activity import ActivityLog
from .commands import CommandService
from .registry import Registry

log = logging.getLogger("roomos.library")

MAX_GROUPS = 32
MAX_SCENES = 64
MAX_ROUTINES = 64


class Library:
    def __init__(
        self,
        db: Database,
        bus: EventBus,
        clock: ClockService,
        activity: ActivityLog,
        registry: Registry,
        commands: CommandService,
    ) -> None:
        self.db = db
        self.bus = bus
        self.clock = clock
        self.activity = activity
        self.registry = registry
        self.commands = commands
        self.groups: list[Group] = []
        self.scenes: list[Scene] = []
        self.routines: list[Routine] = []

    # ---- loading --------------------------------------------------------------------------------
    async def load(self, first_run: bool) -> None:
        if first_run:
            d = self.registry.inventory.defaults
            self.groups = [self._clean_group(g) for g in d.groups]
            self.groups = [g for g in self.groups if g.deviceIds]
            self.scenes = [s for s in d.scenes if self._scene_ok(s)]
            self.routines = [r for r in d.routines if self._routine_ok(r)]
            await self._save_all("groups", self.groups)
            await self._save_all("scenes", self.scenes)
            await self._save_all("routines", self.routines)
        else:
            self.groups = [
                Group.model_validate_json(r["data"])
                for r in await self.db.fetchall("SELECT data FROM groups ORDER BY position")
            ]
            self.scenes = [
                Scene.model_validate_json(r["data"])
                for r in await self.db.fetchall("SELECT data FROM scenes ORDER BY position")
            ]
            self.routines = [
                Routine.model_validate_json(r["data"])
                for r in await self.db.fetchall("SELECT data FROM routines ORDER BY position")
            ]
            await self._migrate_legacy_ids()
            # Devices removed from the inventory leave their groups and scenes.
            cleaned = [self._clean_group(g) for g in self.groups]
            if cleaned != self.groups:
                self.groups = [g for g in cleaned if g.deviceIds]
                await self._save_all("groups", self.groups)
            scenes = [self._clean_scene(x) for x in self.scenes]
            if scenes != self.scenes:
                for old, new in zip(self.scenes, scenes, strict=True):
                    if new is None:
                        self.activity.write(
                            "warn",
                            "scene",
                            f"Scene “{old.name}” removed: none of its lights remain.",
                        )
                self.scenes = [x for x in scenes if x is not None]
                await self._save_all("scenes", self.scenes)
        self._sync_memberships()

    async def _migrate_legacy_ids(self) -> None:
        """Rewrites earlier device ids (inventory `legacyIds`) in stored groups, scenes, routines."""
        current = {d.id for d in self.registry.devices}
        legacy = {o: n for o, n in self.registry.inventory.legacyIds.items() if n in current}
        if not legacy:
            return

        def ids(xs: list[str]) -> list[str]:
            return list(dict.fromkeys(legacy.get(i, i) for i in xs))

        def scene_actions(actions: list[SceneAction]) -> list[SceneAction]:
            out: dict[str, SceneAction] = {}
            for a in actions:
                new = legacy.get(a.deviceId, a.deviceId)
                if new not in out:
                    out[new] = a.model_copy(
                        update={"deviceId": new, "patch": self._fit_patch(new, a.patch)}
                    )
            return list(out.values())

        def routine_actions(r: Routine) -> Routine:
            acts: list[RoutineAction] = []
            for a in r.actions:
                if isinstance(a, DeviceRoutineAction) and a.deviceId in legacy:
                    new = legacy[a.deviceId]
                    a = a.model_copy(
                        update={"deviceId": new, "patch": self._fit_patch(new, a.patch)}
                    )
                acts.append(a)
            return r.model_copy(update={"actions": acts})

        groups = [g.model_copy(update={"deviceIds": ids(g.deviceIds)}) for g in self.groups]
        scenes = [s.model_copy(update={"actions": scene_actions(s.actions)}) for s in self.scenes]
        routines = [routine_actions(r) for r in self.routines]
        changed = False
        if groups != self.groups:
            self.groups, changed = groups, True
            await self._save_all("groups", self.groups)
        if scenes != self.scenes:
            self.scenes, changed = scenes, True
            await self._save_all("scenes", self.scenes)
        if routines != self.routines:
            self.routines, changed = routines, True
            await self._save_all("routines", self.routines)
        if changed:
            self.activity.write(
                "info", "system", "Saved groups, scenes and routines now use the renamed light ids."
            )

    def _fit_patch(self, device_id: str, patch: StatePatch) -> StatePatch:
        """Drops the parts of a stored patch the (new) device cannot do."""
        d = self.registry.find(device_id)
        if d is None:
            return patch
        caps = d.capabilities
        data = patch.model_dump(exclude_unset=True)
        if caps.brightness is None:
            data.pop("brightness", None)
        if caps.color is None:
            data.pop("color", None)
        if caps.colorTemp is None:
            data.pop("colorTemp", None)
        if caps.effects is None:
            data.pop("effect", None)
        return StatePatch.model_validate(data) if data else StatePatch(power=True)

    def _clean_group(self, g: Group) -> Group:
        ids = [i for i in g.deviceIds if self.registry.find(i) is not None]
        return g.model_copy(update={"deviceIds": ids})

    def _clean_scene(self, s: Scene) -> Scene | None:
        actions = [a for a in s.actions if self.registry.find(a.deviceId) is not None]
        if len(actions) == len(s.actions):
            return s
        return s.model_copy(update={"actions": actions}) if actions else None

    def _scene_ok(self, s: Scene) -> bool:
        try:
            self._validate_scene(s)
            return True
        except ApiError as exc:
            self.activity.write("warn", "scene", f"Default scene “{s.name}” skipped: {exc.message}")
            return False

    def _routine_ok(self, r: Routine) -> bool:
        try:
            self._validate_routine(r)
            return True
        except ApiError as exc:
            self.activity.write(
                "warn", "routine", f"Default routine “{r.name}” skipped: {exc.message}"
            )
            return False

    async def _save_all(self, table: str, items: list[Any]) -> None:
        assert table in ("groups", "scenes", "routines")
        rows = [(it.id, i, it.model_dump_json()) for i, it in enumerate(items)]

        def job(conn: Any) -> None:
            conn.execute(f"DELETE FROM {table}")  # noqa: S608 - fixed table names only
            conn.executemany(
                f"INSERT INTO {table} (id, position, data) VALUES (?, ?, ?)",  # noqa: S608
                rows,
            )

        await self.db.run(job)

    def _publish(self, kind: str, items: list[Any]) -> None:
        self.bus.publish({"type": kind, kind: [i.model_dump(mode="json") for i in items]})

    def _sync_memberships(self) -> None:
        members: dict[str, list[str]] = {}
        for g in self.groups:
            for d in g.deviceIds:
                members.setdefault(d, []).append(g.id)
        self.registry.set_group_ids(members)

    # ---- groups ---------------------------------------------------------------------------------
    async def save_group(self, group: Group) -> Group:
        for i in group.deviceIds:
            self.registry.device(i)
        if len(set(group.deviceIds)) != len(group.deviceIds):
            raise ApiError("invalid", "A light is listed twice in the group.")
        existing = any(g.id == group.id for g in self.groups)
        if not existing and len(self.groups) >= MAX_GROUPS:
            raise ApiError("invalid", f"ROOM OS keeps at most {MAX_GROUPS} groups.")
        self.groups = (
            [group if g.id == group.id else g for g in self.groups]
            if existing
            else [*self.groups, group]
        )
        await self._save_all("groups", self.groups)
        self._sync_memberships()
        await self.registry.save_devices()
        self._publish("groups", self.groups)
        return group

    async def delete_group(self, group_id: str) -> None:
        self.groups = [g for g in self.groups if g.id != group_id]
        await self._save_all("groups", self.groups)
        self._sync_memberships()
        await self.registry.save_devices()
        self._publish("groups", self.groups)

    # ---- scenes ---------------------------------------------------------------------------------
    def _validate_scene(self, s: Scene) -> None:
        seen: set[str] = set()
        for a in s.actions:
            if a.deviceId in seen:
                raise ApiError("invalid", "A scene can set each light only once.")
            seen.add(a.deviceId)
            d = self.registry.device(a.deviceId)
            try:
                normalize_patch(d, a.patch)
            except PatchRejected as exc:
                raise ApiError(exc.error.code, exc.error.message) from exc

    async def save_scene(self, scene: Scene) -> Scene:
        s = scene.model_copy(update={"updatedAt": iso_from_ms(self.clock.now_ms())})
        self._validate_scene(s)
        if any(x.id != s.id and x.name.lower() == s.name.lower() for x in self.scenes):
            raise ApiError("conflict", f"A scene called “{s.name}” already exists.")
        existing = any(x.id == s.id for x in self.scenes)
        if not existing and len(self.scenes) >= MAX_SCENES:
            raise ApiError("invalid", f"ROOM OS keeps at most {MAX_SCENES} scenes.")
        self.scenes = (
            [s if x.id == s.id else x for x in self.scenes] if existing else [*self.scenes, s]
        )
        await self._save_all("scenes", self.scenes)
        self._publish("scenes", self.scenes)
        self.activity.write("info", "scene", f"Scene “{s.name}” saved.")
        return s

    async def delete_scene(self, scene_id: str) -> None:
        s = next((x for x in self.scenes if x.id == scene_id), None)
        if s is None:
            raise ApiError("not_found", "Scene not found.")
        used = [
            r
            for r in self.routines
            if any(isinstance(a, SceneRoutineAction) and a.sceneId == scene_id for a in r.actions)
        ]
        if used:
            names = ", ".join(f"“{r.name}”" for r in used)
            raise ApiError(
                "conflict", f"“{s.name}” is used by {names}. Change those routines first."
            )
        self.scenes = [x for x in self.scenes if x.id != scene_id]
        await self._save_all("scenes", self.scenes)
        self._publish("scenes", self.scenes)
        self.activity.write("info", "scene", f"Scene “{s.name}” deleted.")

    async def activate_scene(self, scene_id: str, source: CommandSource) -> SceneActivation:
        scene = next((x for x in self.scenes if x.id == scene_id), None)
        if scene is None:
            raise ApiError("not_found", "Scene not found.")
        results: list[SceneResult] = []
        for a in scene.actions:
            d = self.registry.find(a.deviceId)
            if d is None:
                results.append(
                    SceneResult(
                        deviceId=a.deviceId,
                        commandId=None,
                        outcome="skipped",
                        reason="Device no longer exists.",
                    )
                )
                continue
            st = self.registry.state(d.id)
            if not st.online or not self.registry.reachable(d):
                results.append(
                    SceneResult(
                        deviceId=d.id,
                        commandId=None,
                        outcome="skipped",
                        reason=f"{d.name} is offline.",
                    )
                )
                continue
            try:
                ack = self.commands.send(
                    CommandRequest(deviceId=d.id, patch=a.patch, source=source)
                )
                results.append(
                    SceneResult(deviceId=d.id, commandId=ack.commandId, outcome="sent", reason=None)
                )
            except ApiError as exc:
                results.append(
                    SceneResult(deviceId=d.id, commandId=None, outcome="failed", reason=exc.message)
                )
        now = iso_from_ms(self.clock.now_ms())
        updated = scene.model_copy(update={"lastUsedAt": now})
        self.scenes = [updated if x.id == scene_id else x for x in self.scenes]
        await self._save_all("scenes", self.scenes)
        activation = SceneActivation(sceneId=scene_id, at=now, source=source, results=results)
        self._publish("scenes", self.scenes)
        self.bus.publish(
            {"type": "scene.activated", "activation": activation.model_dump(mode="json")}
        )
        not_sent = sum(1 for r in results if r.outcome != "sent")
        self.activity.write(
            "warn" if not_sent else "info",
            "scene",
            f"Scene “{scene.name}” activated{f' ({not_sent} not sent)' if not_sent else ''}.",
        )
        return activation

    # ---- routines -------------------------------------------------------------------------------
    def _validate_routine(self, r: Routine) -> None:
        for a in r.actions:
            if isinstance(a, SceneRoutineAction) and not any(
                s.id == a.sceneId for s in self.scenes
            ):
                raise ApiError("invalid", "A routine action uses a scene that no longer exists.")
            if isinstance(a, DeviceRoutineAction):
                d = self.registry.device(a.deviceId)
                try:
                    normalize_patch(d, a.patch)
                except PatchRejected as exc:
                    raise ApiError(exc.error.code, exc.error.message) from exc

    async def save_routine(self, routine: Routine) -> Routine:
        r = routine.model_copy(update={"updatedAt": iso_from_ms(self.clock.now_ms())})
        self._validate_routine(r)
        existing = any(x.id == r.id for x in self.routines)
        if not existing and len(self.routines) >= MAX_ROUTINES:
            raise ApiError("invalid", f"ROOM OS keeps at most {MAX_ROUTINES} routines.")
        self.routines = (
            [r if x.id == r.id else x for x in self.routines] if existing else [*self.routines, r]
        )
        await self._save_all("routines", self.routines)
        self._publish("routines", self.routines)
        self.activity.write("info", "routine", f"Routine “{r.name}” saved.")
        return r

    async def delete_routine(self, routine_id: str) -> None:
        r = next((x for x in self.routines if x.id == routine_id), None)
        self.routines = [x for x in self.routines if x.id != routine_id]
        await self._save_all("routines", self.routines)
        self._publish("routines", self.routines)
        if r is not None:
            self.activity.write("info", "routine", f"Routine “{r.name}” deleted.")

    async def update_routine_options(self, routine_id: str, **changes: Any) -> None:
        r = next((x for x in self.routines if x.id == routine_id), None)
        if r is None:
            return
        updated = r.model_copy(update={"options": r.options.model_copy(update=changes)})
        self.routines = [updated if x.id == routine_id else x for x in self.routines]
        await self._save_all("routines", self.routines)
        self._publish("routines", self.routines)

    # ---- import ---------------------------------------------------------------------------------
    async def replace_all(
        self, groups: list[Group], scenes: list[Scene], routines: list[Routine]
    ) -> None:
        """Configuration import: everything is validated before anything is replaced."""
        ids = {d.id for d in self.registry.devices}
        if any(i not in ids for g in groups for i in g.deviceIds):
            raise ApiError("invalid", "Import rejected: a group refers to an unknown device.")
        old_scenes = self.scenes
        self.scenes = scenes
        try:
            for s in scenes:
                self._validate_scene(s)
            for r in routines:
                self._validate_routine(r)
        except ApiError as exc:
            self.scenes = old_scenes
            raise ApiError("invalid", f"Import rejected: {exc.message}") from exc
        self.groups, self.routines = groups, routines
        await self._save_all("groups", self.groups)
        await self._save_all("scenes", self.scenes)
        await self._save_all("routines", self.routines)
        self._sync_memberships()
        await self.registry.save_devices()
        self._publish("groups", self.groups)
        self._publish("scenes", self.scenes)
        self._publish("routines", self.routines)


def dump(items: list[BaseModel]) -> list[Any]:
    return [i.model_dump(mode="json") for i in items]
