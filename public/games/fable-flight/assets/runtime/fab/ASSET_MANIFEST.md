# Fable Flight Fab Runtime Assets

Three selected vehicle GLBs from **Cartoon City Free - Low Poly 3D Models Pack**
by **ithappy** are integrated into Kauri Township's moving surface activity.
Three buildings from the same pack form a region-lazy civic skyline with
embedded night-light materials and measured collision proxies.
Two vegetation GLBs from the same pack form Breakwater Bay's region-lazy,
visual-only coastal biome. Two further vegetation GLBs form Silver Lake's
region-lazy, visual-only shore layer.
The existing palm and ground-cover GLBs also form Ember Oasis's region-lazy,
visual-only outer oasis ring around the ruins.

- Fab listing: https://www.fab.com/listings/e41364e1-c811-40db-85f5-84441192591d
- License: Fab Standard Personal
- EULA: https://www.fab.com/eula
- Runtime behavior: region-lazy PBR/WebP GLB loading with procedural fallback

| Runtime file | Source unit | Bytes | SHA-256 |
| --- | --- | ---: | --- |
| `ithappy-city-car-06.glb` | `053_car-06` | 142668 | `ddc63b6238937ecbdd7a468d04f6d0eda06d4bb497f2772909b1191d5edfae56` |
| `ithappy-city-car-19.glb` | `056_car-19` | 154832 | `b29e049e066a12ff9af054636dc82973f2994213f417a6a7c2d9ef5b2dd98836` |
| `ithappy-city-van.glb` | `058_van` | 163804 | `5bcebc9ae41474739757b13bb5018048a5e644a345edaf284184ee617ad8c0e4` |

| Runtime file | Source unit | Triangles | Bytes | SHA-256 |
| --- | --- | ---: | ---: | --- |
| `ithappy-city-eco-building-grid.glb` | `049_eco-building-grid` | 5990 | 242372 | `22f552a3df6c4e36bd408a34b0b11a90813970acca485fcb630c9176c9fd45f5` |
| `ithappy-city-eco-building-terrace.glb` | `051_eco-building-terrace` | 5000 | 178088 | `868c47d3e95573f64ac0eff4a41b8480284e17affade8d5c16690784288b6a9e` |
| `ithappy-city-twisted-tower.glb` | `052_regular-building-twistedtower-large` | 4630 | 148784 | `07b569f83a7977042e433297b59016eb0365df9c3b444ce99fbce1916e21a450` |

| Runtime file | Source unit | Triangles | Bytes | SHA-256 |
| --- | --- | ---: | ---: | --- |
| `ithappy-palm-03.glb` | `080_palm-03` | 1210 | 73160 | `0b2cfa31641b67f42dd0fa24daae65ebf2e3c16311adc29ee2fea5b296cedd2a` |
| `ithappy-bush-07.glb` | `078_bush-07` | 226 | 28660 | `162ec376c088e6d8ccb8692274021afdec38062b98b35250d4bd569c1001f65c` |
| `ithappy-bush-06.glb` | `077_bush-06` | 226 | 28660 | `dc5aef8c4cf2637b58d3d8ee1ef087d73163726cec570a0d94e43d531f553b7b` |
| `ithappy-bush-10.glb` | `079_bush-10` | 30 | 13392 | `45016ea8de4ed6a70f39f1b3bbba8b017c768d88314858f9b6b5581e070a8b5c` |

The procedural houses, roads, and vehicle proxies remain the always-available
fallback. Loaded skyline meshes inherit the township's near-band culling,
embedded WebP/PBR texture quality, and shared day/night emissive-light curve.
Simple measured bounds provide collision without using render triangles for
flight physics.

Breakwater vegetation has no collision proxy or gameplay effect. It is only
loaded in the coast region's near band, uses `terrainH` for visual placement,
and retains the existing procedural shoreline if a GLB cannot be loaded.

Silver Lake vegetation has no collision proxy or gameplay effect. It is only
loaded in the lake region's near band, is constrained to the 410-560 m shore
band outside the 380 m water disk, uses `terrainH` for visual placement, and
retains the existing instanced trees, reeds, lilies, and shoreline if a GLB
cannot be loaded.

Ember Oasis vegetation has no collision proxy or gameplay effect. It reuses
the catalogued palm and ground-cover GLBs only in the Ember Ruins near band,
is constrained to a 260-480 m outer oasis ring around the existing central
ruin geometry, uses `terrainH` for visual placement, and preserves the
procedural ruins, embers, and all flight authorities if either GLB cannot be
loaded.

These assets remain incorporated parts of Fable Flight. Do not redistribute or
resell the third-party GLBs as standalone content.
