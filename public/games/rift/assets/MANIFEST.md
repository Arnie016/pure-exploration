# EMBERWAKE asset manifest

Every third-party file in the shipping build is listed here with its source and licence.
Full-resolution sources live in `assets/source/` (git-ignored; re-fetch with `tools/fetch-polyhaven.sh`).

## Textures — Poly Haven, CC0 1.0 (public domain), fetched 2026-10-07
Shipping copies in `assets/tex/` are 1024² JPEG downsamples of the 2K originals.
`*_albedo` = diffuse (sRGB), `*_normal` = OpenGL-convention normal map, `*_arm` = AO/roughness/metalness packed.

| Shipping name | Poly Haven asset | Page |
|---|---|---|
| `rock_*` | rock_face_03 | https://polyhaven.com/a/rock_face_03 |
| `bark_*` | bark_willow_02 | https://polyhaven.com/a/bark_willow_02 |
| `mud_*` | brown_mud_leaves_01 | https://polyhaven.com/a/brown_mud_leaves_01 |
| `wetrock_*` | low_tide_rocks | https://polyhaven.com/a/low_tide_rocks |
| `ground_*` | forest_ground_04 | https://polyhaven.com/a/forest_ground_04 |
| `metal_*` | rusty_metal_04 | https://polyhaven.com/a/rusty_metal_04 |

HDRI `belfast_sunset_puresky` (CC0) is used only inside Blender for bakes and turntables; it is not shipped.

## Models
| File | Origin | Licence |
|---|---|---|
| `assets/models/kestrel.glb` | Built procedurally by `tools/blender/build_kestrel.py` (this project) | project-original |

## Audio
- `audio/*.mp3` — project sound folder supplied by the owner.
- `audio/music/*.mp3` — owner's Suno tracks, personal/non-commercial use only. Release builds use the procedural score.

## Not used
No AI-generated meshes (Hyper3D/Tripo calls returned insufficient funds; no credits spent).
