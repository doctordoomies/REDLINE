# REDLINE — Sunset Express

[Play the game](https://redline-sunset-7x42.doctordoomies.chatgpt.site)

Race a stylized BMW M4 through 5 km of traffic. Close passes recharge nitro. Earn credits and customize the engine, ride height, nitro, wing, rims and paint in the garage.

## Run locally

From the repository root, run `python3 -m http.server 8000` and open http://localhost:8000 in a WebGL-capable browser. No build step is required.

## Controls

- Steer with A/D or the arrow keys. Acceleration is automatic.
- Brake with S or Down. Hold Space or Shift for nitro.
- Press P or Escape to pause. Open Garage to preview and equip parts.
- On touchscreens, use the on-screen buttons.

Open **Garage → Rims** to inspect the M4's front wheel. Preview Forged bronze (1,200 CR) or Polar turbine (1,600 CR). Drag the car to return to the full view. Both designs keep the factory handling. Once purchased, a set can be refitted free.

Progress and personal bests are saved in browser storage for each site separately.

Three.js and Barlow Condensed are bundled with their respective license files.

## Sunrise to sunrise

One 5 km race covers a full day. The clock follows distance, so every driver reaches sunset at the same point and pausing or visiting the garage freezes the cycle. Daylight, dusk, moonlight, headlamps and tunnel lighting affect the car, city and road.

The orange section of the route marks Harbor Bridge. From 2 to 3 km (17:00–20:00 on the HUD), the M4 gains acceleration and up to 25% more top speed. With the stock setup the normal cap rises from 223 to 279 km/h. Nitro stacks with the bonus. The timer, braking, traffic and nitro consumption keep their usual rates.

## Racing tips

- Follow a car at 6–32 m above 94 km/h without braking or boosting to recharge nitro.
- Pass within roughly a meter of another car to start a chain. Another close pass within five seconds adds a multiplier, up to 5×. An impact breaks the chain.
- Collect cyan rings for 125 credits and 45% nitro. Traffic can obstruct a ring.
- Complete a run to record a ghost. The fastest recorded replay is saved locally. Negative splits mean you are ahead. Older personal best times without a replay remain on the title screen.

## Driving and traffic

Watch for amber turn signals before passing. Traffic can change lanes to overtake and will cancel a move if the gap closes. A coupe with round lamps, a wagon with a light bar and a two-tone van with upright lamps share the road. Red brake lights and amber signals reflect on the asphalt. Amber arrows at the edges of the screen show nearby traffic alongside the car. After hitting a slower car, steer around it before using nitro.

The highway bends through two tunnels and a bridge. Steer gently into the bend at high speed. Steering response depends on ride height, braking and the rear wing. The gearbox shifts automatically.

Run all mechanics tests with Node.js 24 using `node --test *.test.mjs`.


## Rebuilding the 3D parts

See [Vehicle and road assets](tools/ASSETS.md) for the traffic bodies, levels of detail, rim designs, asphalt and Blender checks.

The M4 and bridge use 24 original parts in `redline.glb`. The car body, glazing and track are built in Three.js. The Sculta source in `tools/redline.sculta` defines the wheel assembly, exhausts, aero, grille, ducts, mirrors and bridge castings. Each part is modeled once and reused by the game.

The exported model is included. To edit it, change the source, then run these commands from the repository root.

```sh
npx --yes --package=sculta-3d@0.4.7 sculta eval --strict --scene --out redline.glb tools/redline.sculta
node --test *.test.mjs
```

The GLB reader expects this exporter's named, indexed meshes with packed positions and normals. No modeling software runs in the browser.
