# Reference images — PRIVATE

> **Do not upload, share or publish these images, or anything derived from them** (crops, renders, 3D models built from them) to public or third-party services without explicit owner approval. They show the interior of a private bedroom.
>
> The two bedroom photographs are removed from the current development branch and retained only as ignored local copies. Older commits and unchanged branches still contain them. Keep this repository private; this cleanup does not purge history.

| File | Content | Notes |
|---|---|---|
| `01-dashboard-reference.jpeg` | Third-party smart-home dashboard concept (credited "Juice Lab"; product name "zoya") | **Visual inspiration only.** Do not copy its branding, logo, identity or exact layout. Not ours to redistribute |
| `02-bedroom-bed-side.png` | Owner's bedroom, bed-side view: bed, Porsche posters, guitar, doorway, fish tank area | Phone screenshot of an **edited** image with **AI-generated shelf suggestions** ("Shelf above door", "Shelf above posters", "Corner shelves"). Those shelves may not exist |
| `03-bedroom-desk-side.png` | Owner's bedroom, desk-side view: desk, dresser, closet, ceiling | Phone screenshot of an **edited** image with an AI-generated overlay ("Recommended floating shelf locations" 1–5, tips box). Shelves may not exist |

## Provenance

- Supplied by the owner on 2026-12-07 as chat attachments and copied **byte-for-byte** (SHA-256 verified against the uploads).
- Metadata check: no GPS or location tags present. The files contain only screenshot timestamps and colour profiles.

| File | SHA-256 |
|---|---|
| `01-dashboard-reference.jpeg` | `0b1b11e8cf8cf40235f56863a37c2a99a3b98c908129ac2ed38090f6581d9af2` |
| `02-bedroom-bed-side.png` | `405585dba28a39b25239cc2e8c0ee97a5b85ebc12904efa868d03ef800be8b54` |
| `03-bedroom-desk-side.png` | `82595de3c8a712f08edbb755c3cae1d407fd7961b5fe3c787714bf7e22384d81` |

The analysis of these images is in `../DESIGN_DIRECTION.md` §1 and `../ROOM_MODEL_SPECIFICATION.md` §2.

## Development-branch cleanup — 2026-12-20

The owner approved removing `02-bedroom-bed-side.png` and `03-bedroom-desk-side.png`
from tracking. Exact local copies were restored from upstream commit `20d99d5` before
removal and verified against both the Git blob IDs and SHA-256 values above. The local
copies remain in this directory, excluded by `.gitignore`; do not force-add them.
The dashboard inspiration image is unchanged. No history rewrite or main merge was performed.
Private B13/Dashboard artwork remains under ignored `frontend/room-private/`. The
code-only Pi bundle excludes this entire reference directory and all private runtime art.
