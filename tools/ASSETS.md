# Vehicle and road assets

The browser loads local GLBs and one 512 × 512 WebP. Editing the assets is optional. These tools run offline once downloaded, with no account, generation credits, runtime plugins or project uploads. The game uses metres, Y up and −Z forward.

## Tools used for this build

| Source and entry point | Tested revision | License | Role |
| --- | --- | --- | --- |
| [Sculta](https://github.com/wrong-nebula/sculta/blob/main/SKILL.md) | sculta-3d 0.4.7 | GPL-3.0-or-later | Node / WASM. Loft the bodies, cut wheel arches and model rim inserts. |
| [Hullyeah](https://github.com/wrong-nebula/hullyeah/blob/main/SKILL.md) | hullyeah-3d 0.4.0 | MIT or Apache-2.0 | Node / WASM. Weld, correct winding and simplify each part separately. |
| [Scenario Blender tools](https://github.com/scenario-labs/skills/tree/ba5474f9524b504f77834029e88bc6eac863325d/skills/dcc/blender) | ba5474f9524b | MIT | Blender 4.3.2. Audit game meshes, check shading and re-import the export. |
| [Jolteon](https://github.com/wrong-nebula/jolteon/blob/211fdc43be42782a6597f5432a77b14f6e5b5b29/SKILL.md) | 211fdc43be42 | MIT | Rust CPU renderer. Inspect each car from four angles. |
| [Poly Haven Asphalt 01](https://polyhaven.com/a/asphalt_01) | 1K JPG maps listed below | [CC0](https://polyhaven.com/license) | ImageMagick 7.1.1 and Three.js. Pack aggregate and slopes for the wet road shader. |

The three Scenario entry points under `skills/dcc/blender/` are `scenario-blender-expert/SKILL.md`, `scenario-blender-hard-surface/SKILL.md` and `scenario-blender-export/SKILL.md`. The build imports their public Python modules directly from the checkout.

## Rebuild

Run from the repository root with Node 24, Blender and Git on the path. Install build tools in a separate directory. To rerun without a network connection, reuse that directory and skip the download steps.

```sh
work=$(mktemp -d)
npm install --prefix "$work" --ignore-scripts sculta-3d@0.4.7 hullyeah-3d@0.4.0
git clone https://github.com/scenario-labs/skills.git "$work/scenario"
git -C "$work/scenario" checkout --detach ba5474f9524b504f77834029e88bc6eac863325d
export PATH="$work/node_modules/.bin:$PATH"
export SCENARIO_BLENDER="$work/scenario/skills/dcc/blender"
blender -b --factory-startup --python-exit-code 1 -P tools/build-traffic.py
sculta eval --strict --scene --out rims.glb tools/rims.sculta
node --test *.test.mjs
```

The traffic GLB stores body and canopy parts at both levels of detail. Three.js assembles them with trim, wheels, lenses and a shared shader. Every vehicle has its own paint and lamp state. The detailed geometry appears inside 50 m and stays active until the car passes 56 m. The 6 m gap avoids flicker when speeds match. All versions use the same traffic simulation and collision distances. The wheels use the original M4 tire, hub and brake positions.

| Assembled model | Near triangles | Far triangles | Maximum sampled body or canopy outline change |
| --- | ---: | ---: | ---: |
| Sprint coupe | 2,812 | 402 | 2.62 cm |
| Estate wagon | 2,830 | 378 | 2.71 cm |
| Shuttle van | 2,730 | 368 | 2.47 cm |

The build checks for open edges and tests projected extents every five degrees in three orthographic views. A part fails above 5 cm drift or one third of the original triangle count. All twelve parts passed the Blender round trip. Repeating the build gave identical GLB bytes. The output uses uncompressed, indexed meshes with no transform nodes or texture dependencies.

## Inspect geometry

With Rust and Cargo installed, run the following after the build. The six geometry sheets passed strict checks individually. A single view of the raw library obscures parts because every variant shares the same origin. Check reflections and signals in the actual game, where the lighting shader runs.

```sh
git clone https://github.com/wrong-nebula/jolteon.git "$work/jolteon"
git -C "$work/jolteon" checkout --detach 211fdc43be42782a6597f5432a77b14f6e5b5b29
cargo build --manifest-path "$work/jolteon/Cargo.toml" --release --bin jolteon
export PATH="$work/jolteon/target/release:$PATH"
node tools/review-traffic.mjs "$work/review"
```

## Repack the road

Download the 1K JPG diffuse and OpenGL normal maps from the asset page into a directory. Keep the original filenames. The release used the following source MD5 checksums.

| File | MD5 |
| --- | --- |
| asphalt_01_diff_1k.jpg | 43c88946c38109d77a24456686a376f9 |
| asphalt_01_nor_gl_1k.jpg | ff3e4a0fc157cfa014fbcac68e662c38 |

Run `sh tools/pack-road.sh /path/to/maps`. Red and blue store the two slope channels. Green carries the contrast-adjusted diffuse luminance. The shader uses three sampling scales on a single mipmapped texture. A procedural fallback covers browsers that cannot decode WebP.

## Realistic M4 body

The M4 coupe uses a realistic shell in `m4.glb`. The M5 keeps the original shell from `coupe.js`. `tools/m4.mjs` holds the measured stations: bottom, half-width, shoulder, beltline and roof for each station along the car. It interpolates them with monotone cubics, keeps the shoulder and beltline as sharp creases, and writes `tools/m4.sculta`. Edit the generator, not the generated file.

```sh
node tools/m4.mjs
sculta eval --strict --scene --out m4.glb tools/m4.sculta
node --test *.test.mjs
```

The body keeps the game's wheel centres (x ±0.874, y 0.36, z ±1.48) and is 4.83 m long, 2.10 m wide and 1.40 m tall. The hood and trunk lid are 30 mm skins cut 5 mm inside their openings, so the panel gaps and the engine bay are real. They hinge at (y 0.965, z −0.665) and (y 0.99, z 1.655). Glass, roof, frames, sills and lamps are inlays 1–5 mm proud of the paint, so nothing z-fights. Those inlays are decimated to 40 %; the body is not. The grille, lamps and plate are REDLINE's own design and carry no manufacturer marks. `m4.test.mjs` checks that every part is watertight, that the tyres clear the body on full lock, the hinge lines and the triangle budget.

