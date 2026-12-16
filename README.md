# REDLINE — Sunset Express

[Play the game](https://redline-sunset-7x42.doctordoomies.chatgpt.site)

Race a stylized BMW M4 through 5 km of traffic. Close passes recharge nitro. Earn credits and customize the engine, ride height, nitro, wing and paint in the garage.

## Run locally

From the repository root, run `python3 -m http.server 8000` and open http://localhost:8000 in a WebGL-capable browser. No build step is required.

## Controls

- Steer with A/D or the arrow keys. Acceleration is automatic.
- Brake with S or Down. Hold Space or Shift for nitro.
- Press P or Escape to pause. Open Garage to preview and equip parts.
- On touchscreens, use the on-screen buttons.

Progress and personal bests are saved in browser storage for each site separately.

Three.js and Barlow Condensed are bundled with their respective license files.

## Racing tips

- Follow a car at 6–32 m above 94 km/h without braking or boosting to recharge nitro.
- Pass within roughly a meter of another car to start a chain. Another close pass within five seconds adds a multiplier, up to 5×. An impact breaks the chain.
- Collect cyan rings for 125 credits and 45% nitro. Traffic can obstruct a ring.
- Complete a run to record a ghost. The fastest recorded replay is saved locally. Negative splits mean you are ahead. Older personal best times without a replay remain on the title screen.

## Driving and traffic

Watch for amber turn signals before passing. Traffic can change lanes to overtake and will cancel a move if the gap closes. Amber arrows at the edges of the screen show nearby traffic alongside the car. After hitting a slower car, steer around it before using nitro.

The highway bends through two tunnels and a bridge. Steer gently into the bend at high speed. Steering response depends on ride height, braking and the rear wing. The gearbox shifts automatically.

Run all mechanics tests with Node.js 24 using `node --test *.test.mjs`.
