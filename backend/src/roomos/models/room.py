"""
Room manifest (schema 2): the room artwork and how lights appear on it. Mirrors
`frontend/src/contracts/room.ts`.

Lighting zones are the manifest's `elements`: each is a visual light source (a strip, a fixture,
one of three picture lights) bound to one device. Several elements may share one device, so the
visual zones need not match the physical controllers one-to-one. A manifest with a `lighting`
package (the B13 bedroom) uses the nine zone ids L01–L09 as element ids; L10 and L11 are retired.
"""

from __future__ import annotations

from typing import Annotated, Literal

from pydantic import ConfigDict, Field, StrictInt, StringConstraints, model_validator

from .contracts import DeviceId, EntityId, IsoTime, Name, Num, Strict_, _optional_not_null

ROOM_SCHEMA = 2

Unit = Annotated[Num, Field(ge=0, le=1)]
PositiveUnit = Annotated[Num, Field(gt=0, le=1)]


def _no_parent(value: str) -> str:
    if ".." in value:
        raise ValueError("Parent paths are not allowed")
    return value


AssetSrc = Annotated[
    str,
    StringConstraints(
        min_length=1,
        max_length=400,
        pattern=r"^(local:[A-Za-z0-9_-]{1,64}|[A-Za-z0-9_][A-Za-z0-9_./-]{0,399})$",
    ),
    Field(description="Relative path inside the room package, or local:<id>. No URLs."),
]


class NormPoint(Strict_):
    x: Unit
    y: Unit


class NormRect(Strict_):
    x: Unit
    y: Unit
    w: PositiveUnit
    h: PositiveUnit


class AssetRef(Strict_):
    src: AssetSrc
    width: Annotated[StrictInt, Field(ge=1, le=16384)]
    height: Annotated[StrictInt, Field(ge=1, le=16384)]

    @model_validator(mode="after")
    def _paths(self) -> AssetRef:
        _no_parent(self.src)
        return self


Surface = Literal["ceiling", "wall", "floor", "furniture", "fixture", "other"]


class MaskOverlay(Strict_):
    type: Literal["mask"]
    id: EntityId
    src: AssetSrc
    box: NormRect
    weight: Annotated[Num, Field(ge=0, le=2)]
    surface: Surface
    placeholder: bool

    @model_validator(mode="after")
    def _paths(self) -> MaskOverlay:
        _no_parent(self.src)
        return self


class RadialOverlay(Strict_):
    type: Literal["radial"]
    id: EntityId
    cx: Unit
    cy: Unit
    rx: Annotated[Num, Field(gt=0, le=2)]
    ry: Annotated[Num, Field(gt=0, le=2)]
    rotDeg: Annotated[Num, Field(ge=-180, le=180)]
    falloff: Literal["soft", "medium", "hard"]
    weight: Annotated[Num, Field(ge=0, le=2)]
    surface: Surface
    placeholder: bool


Overlay = Annotated[MaskOverlay | RadialOverlay, Field(discriminator="type")]


class Aspect(Strict_):
    w: Annotated[Num, Field(gt=0, le=10)]
    h: Annotated[Num, Field(gt=0, le=10)]


class Variants(Strict_):
    night: AssetRef
    day: AssetRef | None = None


class Artwork(Strict_):
    kind: Literal["placeholder", "render", "photo", "transparent-render"]
    aspect: Aspect
    focal: NormPoint
    safeArea: NormRect
    background: Literal["opaque", "transparent"]
    edgeFade: Annotated[Num, Field(ge=0, le=0.3)]
    variants: Variants


class Hotspot(Strict_):
    id: EntityId
    deviceId: DeviceId
    elementId: EntityId | None
    x: Unit
    y: Unit
    labelSide: Literal["auto", "above", "below", "left", "right"]


class ElementLayer(Strict_):
    elementId: EntityId
    overlays: Annotated[list[Overlay], Field(max_length=4)]


class Viewpoint(Strict_):
    id: EntityId
    name: Name
    artwork: Artwork
    hotspots: Annotated[list[Hotspot], Field(max_length=64)]
    layers: Annotated[list[ElementLayer], Field(max_length=64)]


class LightElement(Strict_):
    id: EntityId
    deviceId: DeviceId
    name: Name
    kind: Literal["ceiling-fixture", "strip", "bar", "picture-light", "lamp", "other"]
    placeholder: bool


Vec3 = tuple[Num, Num, Num]


class Model3dCamera(Strict_):
    viewpointId: EntityId
    position: Vec3
    target: Vec3
    fovDeg: Annotated[Num, Field(ge=10, le=120)]


class Model3dBinding(Strict_):
    elementId: EntityId
    nodeNames: Annotated[
        list[Annotated[str, StringConstraints(min_length=1, max_length=64)]],
        Field(min_length=1, max_length=16),
    ]


class Model3d(Strict_):
    src: AssetSrc
    format: Literal["glb", "gltf"]
    scaleToMeters: Annotated[Num, Field(gt=0, le=1000)]
    cameras: Annotated[list[Model3dCamera], Field(max_length=8)]
    lightBindings: Annotated[list[Model3dBinding], Field(max_length=64)]


class RoomVersion(Strict_):
    n: Annotated[StrictInt, Field(ge=1)]
    savedAt: IsoTime
    by: Annotated[str, StringConstraints(max_length=40)]


class RoomLighting(Strict_):
    """
    The room is drawn by the WebGL compositor from a lighting package (Dashboard runtime format,
    B13 export): a folder with dashboard.json, the RGBE atlases, hit masks and the display lookup.
    The owner's package is private and installed outside Git; `synthetic` marks the test package.
    """

    method: Literal["rgbe-atlas-v1"]
    package: AssetSrc
    synthetic: bool

    @model_validator(mode="after")
    def _paths(self) -> RoomLighting:
        _no_parent(self.package)
        return self


class RoomManifest(Strict_):
    schema_: Literal[2] = Field(alias="schema")
    id: EntityId
    name: Name
    placeholder: bool
    defaultViewpointId: EntityId
    viewpoints: Annotated[list[Viewpoint], Field(min_length=1, max_length=8)]
    elements: Annotated[list[LightElement], Field(max_length=64)]
    model3d: Model3d | None
    version: RoomVersion
    lighting: RoomLighting | None = None

    model_config = ConfigDict(
        extra="forbid",
        populate_by_name=True,
        serialize_by_alias=True,
        json_schema_extra=_optional_not_null,
        json_schema_mode_override="validation",
    )

    @model_validator(mode="after")
    def _references(self) -> RoomManifest:
        vp_ids = {v.id for v in self.viewpoints}
        if len(vp_ids) != len(self.viewpoints):
            raise ValueError("Viewpoint ids must be unique")
        if self.defaultViewpointId not in vp_ids:
            raise ValueError("defaultViewpointId must name a viewpoint")
        element_ids = {e.id for e in self.elements}
        if len(element_ids) != len(self.elements):
            raise ValueError("Element ids must be unique")
        for vp in self.viewpoints:
            for layer in vp.layers:
                if layer.elementId not in element_ids:
                    raise ValueError(f"Layer for unknown element {layer.elementId}")
            for h in vp.hotspots:
                if h.elementId is not None and h.elementId not in element_ids:
                    raise ValueError(f"Hotspot for unknown element {h.elementId}")
        return self

    def device_ids(self) -> set[str]:
        ids = {e.deviceId for e in self.elements}
        for vp in self.viewpoints:
            ids.update(h.deviceId for h in vp.hotspots)
        return ids
