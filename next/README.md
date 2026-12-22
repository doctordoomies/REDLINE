# Realism sample

One car on one stretch of coast road, to judge the look and the driving before the game is rebuilt. It does not touch the live game.

Serve the repository root and open `/next/`. Add `?low` or `?high` to force a quality level.
`?shot&view=rear|front|side|close|wheel|nose|wide` draws one still picture.

`tools/dump_shell.mjs` writes the car's shell from `m4.js`; `tools/build_m4.py` builds and shades the full car from it with Blender's Python module (`bpy`). The result is compressed with glTF Transform. See `CREDITS.md` for sources.

`physics.js` is the car (four tyres with their own load and wheel speed, engine, gearbox, walls; every tuning value is in `tune`) and runs without graphics; `physics.test.mjs` drives it. `chase.js` is the camera, `effects.js` tyre marks and smoke, `sound.js` the synthesised sound.

Browsers keep scripts for ten minutes. When a script changes, raise every `?v=` number in `index.html` together so players get it on the next refresh.
