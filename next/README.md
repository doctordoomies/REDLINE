# Realism sample

One car on one stretch of coast road, to judge the look before the game is rebuilt. It does not touch the live game.

Serve the repository root and open `/next/`. Add `?low` or `?high` to force a quality level.
`?shot&view=rear|front|side|close|wheel|nose|wide` draws one still picture.

`tools/dump_shell.mjs` writes the car's shell from `m4.js`; `tools/build_m4.py` builds and shades the full car from it with Blender's Python module (`bpy`). The result is compressed with glTF Transform. See `CREDITS.md` for sources.
