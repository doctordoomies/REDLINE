# REDLINE — Sunset Express

[Play the game](https://redline-sunset-7x42.doctordoomies.chatgpt.site)

Race a stylized BMW M4 or M5 through 5 km of traffic. Close passes recharge nitro. Earn credits to buy cars and to fit engines, suspension, nitro, aero, body kits, tires, brakes, rims and paint in the garage.

## Run locally

From the repository root, run `python3 -m http.server 8000` and open http://localhost:8000 in a WebGL-capable browser. No build step is required.

## Controls

- Steer with A/D or the arrow keys. Acceleration is automatic.
- Brake with S or Down. Hold Space or Shift for nitro.
- Press P or Escape to pause. Open Garage to preview and equip parts.
- On touchscreens, use the on-screen buttons.

## Goals and credits

Open **Goals** before racing or while paused. Select **Payout** after finishing to see the breakdown. Distance pays 150 CR every 250 m, a close pass earns 100–500 CR, a slingshot earns 100–200 CR, a nitro ring earns 125 CR and finishing adds 2,000 CR. Four goals pay once per race.

| Goal | Requirement | Bonus |
| --- | --- | ---: |
| Clean line | Drive 1,000 continuous meters without a traffic impact | 600 CR |
| Ring hunter | Collect four nitro rings | 800 CR |
| Thread the needle | Reach a 3× close-pass chain | 1,000 CR |
| Slingshot | Fire three fully charged slingshots | 450 CR |

The wallet receives credits as you earn them. Restarting resets goal progress and race earnings while keeping banked credits.

## Inside the garage

Open **Garage → Engine → Twin turbo** and choose **Test fit** to watch both turbos drop into the bay. Test fits work at zero credits and leave the saved build alone. **Buy & equip** commits the upgrade immediately. You can skip the animation or leave mid-install. Parts you already own are free to refit.

Select **Pin** to track one part or car. Tap the tracker during a race or on the Goals or Payout screen to jump back to its garage listing. The tracker shows the remaining cost and never makes a purchase. A purchase clears the matching pin.

The garage uses the same current balance for the wallet, purchase button and final charge. It shows your remaining balance before a purchase and the amount missing if you need more credits. Previews on an unowned car are free. Buying the car charges its stock price, with upgrades sold separately. On compact screens, **Stats** switches between the catalog and a performance comparison.

- **Engine** opens the hood to reveal the M4 inline-six or the M5 V8. Switching between Twin turbo and Supercharger pulls the installed kit first. Choose Factory to remove it. ECU tunes such as Stage 1 flash without removing hardware.
- **Stance** pulls the front wheel away to show the spring and damper. Track coilovers add the most grip.
- **Nitro** opens the trunk to reveal the tank rack. Twin-stage fits two tanks. Hold boost for a full second to launch stage two. Releasing boost, braking, pausing or hitting traffic resets it.
- **Aero** separates the lip, ducktail or GT wing from its mounts.
- **Body** spreads the splitter, skirts, diffuser and hood vents apart. Body kits look the part and also change downforce, grip and, on the M5, torque.
- **Tires** separates the rubber from the rim. **Brakes** draws out the disc and caliper. Tire compounds trade grip against launch and wall contact. Upgraded tires carry a colored sidewall stripe. Brake upgrades shorten stopping distance and change caliper colors.
- **Rims** separates the wheel face from the brake. **Paint** sweeps the selected finish across the body. Rims and paint are cosmetic and never change performance.

Drag to rotate. Choose **View car** for the whole car, then **Inspect part** to zoom back in. Select the category again to see its exploded view. **Back** or Escape restores your equipped build. Opening the garage during a race pauses the clock until you resume.

## Cars and performance index

Use the arrows beside the car name to switch cars. The M4 Coupe is free. The M5 Sedan costs 24,000 CR. It is heavier and slower to turn, but it has more torque, a higher top speed and stronger brakes. Its parts list includes a Competition map, Stage 2 turbos, a twin-screw blower, a Competition kit and a CS carbon kit. You can test fit and preview parts on a car before you buy it. Each car keeps its own parts and build.

Every build has a performance index (PI) from 100 to 999 and a class from D through X. The game measures the index using simulated 0–100 km/h acceleration, boost top speed, a lane swerve at 45 m/s, stopping distance from 100 km/h and nitro time. While you preview a part, the bars show what it gains in lime and what it costs in red. A stock M4 rates C 594, and a fully upgraded M5 rates S2 938.

Progress and personal bests are saved in browser storage for each site separately.

Three.js and Barlow Condensed are bundled with their respective license files.

## Sunrise to sunrise

One 5 km race covers a full day. The clock follows distance, so every driver reaches sunset at the same point and pausing or visiting the garage freezes the cycle. Daylight, dusk, moonlight, headlamps and tunnel lighting affect the car, city and road.

The orange section of the route marks Harbor Bridge. From 2 to 3 km (17:00–20:00 on the HUD), your car gains acceleration and up to 25% more top speed. With the stock setup the normal cap rises from 223 to 279 km/h. Nitro stacks with the bonus. The timer, braking, traffic and nitro consumption keep their usual rates.

## Racing tips

- Follow a car at 6–32 m above 94 km/h without braking or boosting to recharge nitro.
- Drafting also charges a slingshot. Steer out of the car's lane while it is still ahead to release the charge as a 1.4-second surge that lifts your top speed by up to 29 km/h. The charge fills after 0.3 seconds in the draft or 5 m of closing on the car, whichever comes first, so the later you pull out, the closer you are to full. Braking, nitro or an impact discards it, and a charge you don't use within 0.6 seconds of leaving the draft is lost.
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

The workshop uses 12 inserts from `tools/workshop.sculta`. The game assembles them on the first garage visit and detaches them from the race scene on exit. The exported models are included. To edit it, change the source, then run these commands from the repository root.

```sh
npx --yes --package=sculta-3d@0.4.7 sculta eval --strict --scene --out redline.glb tools/redline.sculta
npx --yes --package=sculta-3d@0.4.7 sculta eval --strict --scene --out workshop.glb tools/workshop.sculta
node --test *.test.mjs
```

The GLB reader expects this exporter's named, indexed meshes with packed positions and normals. No modeling software runs in the browser.
