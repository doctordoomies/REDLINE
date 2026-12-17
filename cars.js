import { chassis, drive } from './drive.js?v=9'

// Each car keeps the shared rig (axles, hood and trunk hinges, wing mounts),
// so every exploded view and install animation works on every body.
//
// Catalog entries: [name, price, description, effects, look]
// - effects change the race stats. Paint and Rims never carry effects.
// - look picks the visual variant, independent of the option's position.
// Lists are append-only: saves store option positions per car.
export const categories = [
  'Engine',
  'Stance',
  'Nitro',
  'Aero',
  'Body',
  'Tires',
  'Brakes',
  'Rims',
  'Paint',
]
export const cosmetic = ['Rims', 'Paint']

// Multiplied: handling, grip, power, wall. Replaced: induction, burn.
// Everything else adds to the car's base value.
const scaled = new Set(['handling', 'grip', 'power', 'wall'])
const replaced = new Set(['induction', 'burn'])

const palette = [
  ['Velocity red', 600, 'Candy red finish.', null, 0xf32638],
  ['Glacier blue', 600, 'Ice blue finish.', null, 0x39bfff],
  ['Ultraviolet', 600, 'Electric violet finish.', null, 0x913aff],
  ['Alpine white', 600, 'Pearl white finish.', null, 0xeeeeff],
  ['Frozen black', 900, 'Satin black finish.', null, 0x2a2a36],
  ['Isle green', 900, 'Deep racing green finish.', null, 0x1f9a5a],
  ['Sunset orange', 900, 'Hot orange finish.', null, 0xff6a1a],
  ['Riviera teal', 900, 'Bright teal finish.', null, 0x14b8b0],
]
const rims = [
  ['Factory split', 0, 'Machined split spokes with graphite pockets.', null, 0],
  [
    'Forged bronze',
    1200,
    'Six broad bronze spokes with recessed channels. Cosmetic only.',
    null,
    1,
  ],
  [
    'Polar turbine',
    1600,
    'Pearl white aero ring and swept blades with a red pinstripe. Cosmetic only.',
    null,
    2,
  ],
  [
    'Gloss black split',
    900,
    'The factory spokes in gloss black with red lug nuts. Cosmetic only.',
    null,
    3,
  ],
  [
    'Gold forged',
    1400,
    'Six forged spokes in rally gold. Cosmetic only.',
    null,
    4,
  ],
]

export const cars = {
  m4: {
    name: 'BMW M4',
    title: 'M4 COUPE',
    badge: 'M4',
    model: 'coupe',
    price: 0,
    blurb: 'Light, eager two-door. Quick to rotate and cheap to upgrade.',
    base: {
      top: 81,
      induction: 0,
      power: 1,
      torque: 0,
      handling: 1,
      grip: 1,
      aero: 0,
      brake: 31,
      wall: 1,
      boostTop: 0,
      boostAccel: 0,
      burn: 29,
      refill: 28,
      height: 0,
    },
    catalog: {
      Engine: [
        [
          'Factory',
          0,
          'Balanced factory tune. Choose one induction setup at a time.',
          {},
          0,
        ],
        [
          'Twin turbo',
          4600,
          'Big top-end power above 108 km/h. Adds 36 km/h to your nitro top speed.',
          { induction: 1, top: 10 },
          1,
        ],
        [
          'Supercharger',
          3800,
          'Instant torque for launches and crash recovery. Adds 14 km/h to your nitro top speed.',
          { induction: 2, top: 4 },
          2,
        ],
        [
          'Stage 1 tune',
          2200,
          'ECU map, intake and downpipes. Stronger pull everywhere and 11 km/h more top speed.',
          { torque: 1.1, top: 3 },
          0,
        ],
        [
          'Race twin turbo',
          9800,
          'Larger turbos and forged internals. Huge top end and 54 km/h more nitro top speed.',
          { induction: 1, top: 15, power: 1.25, torque: 0.4 },
          1,
        ],
      ],
      Stance: [
        ['Standard', 0, 'Factory ride height and steering response.', {}, 0],
        [
          'Sport drop',
          1600,
          'Lowered 8 cm. Faster steering response for tight gaps.',
          { handling: 1.19, height: -0.08 },
          1,
        ],
        [
          'Rally lift',
          1400,
          'Raised 12 cm. Softer steering and less speed loss along the guardrails.',
          { handling: 0.85, height: 0.12, wall: 0.4 },
          2,
        ],
        [
          'Track coilovers',
          3600,
          'Lowered 5 cm with stiff adjustable dampers. The sharpest steering, but the guardrails bite harder.',
          { handling: 1.3, height: -0.05, wall: 1.15 },
          3,
        ],
      ],
      Nitro: [
        ['Street', 0, '3.4 seconds of continuous boost on a full tank.', {}, 0],
        [
          'Race tank',
          2300,
          '5 seconds of boost. Close passes refill 35% of the tank.',
          { burn: 20, refill: 7 },
          1,
        ],
        [
          'Overdrive',
          5400,
          '6.7 seconds of boost, stronger acceleration and 18 km/h more top speed.',
          { burn: 15, refill: 7, top: 5, boostTop: 5, boostAccel: 6 },
          2,
        ],
        [
          'Twin-stage',
          8200,
          '8.3 seconds of boost, a second stage that hits harder and 29 km/h more top speed. Close passes refill 40%.',
          { burn: 12, refill: 12, top: 8, boostTop: 8, boostAccel: 8 },
          3,
        ],
      ],
      Aero: [
        ['Lip spoiler', 0, 'Factory trunk lip.', {}, 0],
        [
          'GT wing',
          1900,
          'A high carbon wing with sharper steering at highway speeds.',
          { aero: 0.14 },
          1,
        ],
        [
          'Ducktail',
          1100,
          'A raised carbon ducktail. A little extra stability at speed.',
          { aero: 0.06 },
          2,
        ],
      ],
      Body: [
        ['Factory body', 0, 'Factory bumpers and sills.', {}, 0],
        [
          'Street aero kit',
          2800,
          'Carbon splitter, side skirts and diffuser. Steadier at speed and slightly slipperier.',
          { aero: 0.05, grip: 1.02, top: 1 },
          1,
        ],
        [
          'GT widebody',
          7600,
          'Bolt-on wide arches over a wider track, with a deep splitter and diffuser. Much more grip and it shrugs off the guardrails.',
          { grip: 1.07, handling: 1.05, aero: 0.08, wall: 0.85, top: -1 },
          2,
        ],
      ],
      Tires: [
        ['Street', 0, 'Factory all-season tires.', {}, 0],
        [
          'Sport',
          900,
          'Stickier summer compound. 6% more grip.',
          { grip: 1.06 },
          1,
        ],
        [
          'Semi-slick',
          2400,
          'Track-day rubber. 12% more grip, but they scrub harder on the guardrails.',
          { grip: 1.12, wall: 1.1 },
          2,
        ],
        [
          'Drag radials',
          1500,
          'Soft rear sidewalls for brutal launches. Less cornering grip.',
          { torque: 1.4, grip: 0.95 },
          3,
        ],
      ],
      Brakes: [
        ['Factory', 0, 'Factory discs and calipers.', {}, 0],
        [
          'Sport brakes',
          1200,
          'Six-piston calipers and slotted discs. Stops about 15% shorter.',
          { brake: 5 },
          1,
        ],
        [
          'Carbon ceramic',
          3200,
          'Carbon ceramic discs and gold calipers. Stops about 25% shorter.',
          { brake: 10 },
          2,
        ],
      ],
      Rims: rims,
      Paint: [
        ['Solar gold', 0, 'Factory finish.', null, 0xffb509],
        ...palette,
      ],
    },
  },
  m5: {
    name: 'BMW M5',
    title: 'M5 SEDAN',
    badge: 'M5',
    model: 'sedan',
    price: 24000,
    blurb:
      'Four-door V8 express. Heavier and less agile, with far more muscle and stronger brakes.',
    base: {
      top: 85,
      induction: 0,
      power: 1,
      torque: 1.6,
      handling: 0.92,
      grip: 1,
      aero: 0,
      brake: 33,
      wall: 0.9,
      boostTop: 0,
      boostAccel: 1,
      burn: 29,
      refill: 28,
      height: 0,
    },
    catalog: {
      Engine: [
        [
          'Factory V8',
          0,
          'Twin-turbo V8 with a fat midrange. Choose one induction upgrade at a time.',
          {},
          0,
        ],
        [
          'Competition map',
          2600,
          'Competition ECU map and exhaust. Stronger pull everywhere and 14 km/h more top speed.',
          { torque: 1, top: 4 },
          0,
        ],
        [
          'Stage 2 turbos',
          6400,
          'Bigger hybrid turbos. Big top-end power and 43 km/h more nitro top speed.',
          { induction: 1, top: 12, power: 1.1 },
          1,
        ],
        [
          'Twin-screw blower',
          5200,
          'A twin-screw supercharger on top of the V8. Savage launches and 18 km/h more nitro top speed.',
          { induction: 2, top: 5, power: 1.15 },
          2,
        ],
        [
          'Race turbos',
          12500,
          'Race turbos, forged pistons and a built gearbox. 61 km/h more nitro top speed.',
          { induction: 1, top: 17, power: 1.3, torque: 0.5 },
          1,
        ],
      ],
      Stance: [
        ['Adaptive', 0, 'Factory adaptive dampers.', {}, 0],
        [
          'Sport drop',
          2000,
          'Lowered 8 cm. Much sharper steering for a big sedan.',
          { handling: 1.2, height: -0.08 },
          1,
        ],
        [
          'Track coilovers',
          4400,
          'Lowered 5 cm with stiff adjustable dampers. Hides the weight, but the guardrails bite harder.',
          { handling: 1.32, height: -0.05, wall: 1.15 },
          3,
        ],
      ],
      Nitro: [
        ['Street', 0, '3.4 seconds of continuous boost on a full tank.', {}, 0],
        [
          'Race tank',
          2800,
          '5 seconds of boost. Close passes refill 35% of the tank.',
          { burn: 20, refill: 7 },
          1,
        ],
        [
          'Overdrive',
          6400,
          '6.7 seconds of boost, stronger acceleration and 18 km/h more top speed.',
          { burn: 15, refill: 7, top: 5, boostTop: 5, boostAccel: 6 },
          2,
        ],
        [
          'Twin-stage',
          9600,
          '8.3 seconds of boost, a harder second stage and 29 km/h more top speed. Close passes refill 40%.',
          { burn: 12, refill: 12, top: 8, boostTop: 8, boostAccel: 8 },
          3,
        ],
      ],
      Aero: [
        ['Lip spoiler', 0, 'Factory trunk lip.', {}, 0],
        [
          'Ducktail',
          1300,
          'A raised carbon ducktail. A little extra stability at speed.',
          { aero: 0.06 },
          2,
        ],
        [
          'GT wing',
          2400,
          'A high carbon wing with sharper steering at highway speeds.',
          { aero: 0.14 },
          1,
        ],
      ],
      Body: [
        ['Factory body', 0, 'Factory bumpers and sills.', {}, 0],
        [
          'Competition kit',
          6900,
          'Carbon splitter, skirts and a vented carbon hood. The vents keep the intercoolers cool for stronger sustained power.',
          { aero: 0.06, grip: 1.03, torque: 0.6, power: 1.05 },
          3,
        ],
        [
          'CS carbon kit',
          11800,
          'Full carbon aero, hood and roof. Sheds weight for sharper turn-in, harder acceleration and shorter stops.',
          {
            aero: 0.1,
            grip: 1.05,
            handling: 1.06,
            torque: 1,
            top: 2,
            brake: 1,
          },
          4,
        ],
      ],
      Tires: [
        ['Street', 0, 'Factory performance tires.', {}, 0],
        [
          'Sport',
          1100,
          'Stickier summer compound. 6% more grip.',
          { grip: 1.06 },
          1,
        ],
        [
          'Semi-slick',
          2900,
          'Track-day rubber. 12% more grip, but they scrub harder on the guardrails.',
          { grip: 1.12, wall: 1.1 },
          2,
        ],
        [
          'Drag radials',
          1800,
          'Soft sidewalls put the V8 down off the line. Less cornering grip.',
          { torque: 1.6, grip: 0.95 },
          3,
        ],
      ],
      Brakes: [
        ['Factory', 0, 'Factory discs with blue M calipers.', {}, 3],
        [
          'Sport brakes',
          1500,
          'Six-piston calipers and slotted discs. Stops about 15% shorter.',
          { brake: 5 },
          1,
        ],
        [
          'Carbon ceramic',
          3900,
          'Carbon ceramic discs and gold calipers. Stops about 25% shorter.',
          { brake: 10 },
          2,
        ],
      ],
      Rims: rims,
      Paint: [
        ['Marina blue', 0, 'Factory finish.', null, 0x2a5bd7],
        ...palette,
      ],
    },
  },
}
export const carIds = Object.keys(cars)

// Combine the car's base with the effects of every fitted part.
// The slot indices are kept alongside, for the garage and old callers.
export function stats(id, build) {
  const car = cars[id] ?? cars.m4
  const tune = { ...car.base }
  const look = {}
  for (const category of categories) {
    const list = car.catalog[category]
    const item = list[build[category] ?? 0] ?? list[0]
    look[category] = item[4]
    for (const [key, value] of Object.entries(item[3] ?? {})) {
      if (replaced.has(key)) tune[key] = value
      else if (scaled.has(key)) tune[key] *= value
      else tune[key] += value
    }
  }
  return {
    ...tune,
    ...build,
    car: id,
    model: car.model,
    badge: car.badge,
    looks: look,
    paint: look.Paint,
  }
}

// Measured with the race physics itself, so the numbers match what you
// feel on the road: 0-100 km/h, boost top speed, a lane-change swerve
// at highway speed, the stopping distance from 100 km/h and the seconds
// of boost in a full nitro tank.
export function measure(tune) {
  const run = (seconds, start, steer, brake, until) => {
    const state = chassis()
    let v = start,
      vx = 0,
      x = 0,
      d = 0,
      t = 0
    for (; t < seconds; t += 1 / 120) {
      if (until && until(v)) break
      ;({ v, vx, x } = drive(
        state,
        tune,
        v,
        vx,
        x,
        0,
        steer,
        brake,
        false,
        false,
        1 / 120,
      ))
      d += v / 120
    }
    return { v, x, d, t }
  }
  return {
    launch: run(12, 0, 0, false, (v) => v >= 100 / 3.6).t,
    top: tune.top * 3.6,
    swerve: run(0.3, 45, 1, false).x,
    stop: run(6, 100 / 3.6, 0, true).d,
    boost: 100 / tune.burn,
  }
}

// Ratings out of 10 and a Performance Index from 100 to 999.
export function rate(tune) {
  const m = measure(tune)
  const clip = (n) => Math.max(0, Math.min(10, n))
  // Scaled to the spread this arcade physics produces, from a stock car
  // to the strongest builds.
  const ratings = {
    speed: clip((m.top - 270) / 14),
    launch: clip((2.7 - m.launch) / 0.12),
    handling: clip((m.swerve - 1.8) / 0.16),
    braking: clip((13.5 - m.stop) / 0.55),
    nitro: clip((m.boost - 3.4) / 0.5 + (tune.boostAccel ?? 0) * 0.15),
  }
  const score =
    ratings.speed * 0.26 +
    ratings.launch * 0.22 +
    ratings.handling * 0.26 +
    ratings.braking * 0.13 +
    ratings.nitro * 0.13
  const pi = Math.max(100, Math.min(999, Math.round(520 + score * 48)))
  return { ...ratings, measured: m, pi, grade: grade(pi) }
}
export function grade(pi) {
  return pi > 998
    ? 'X'
    : pi > 900
      ? 'S2'
      : pi > 800
        ? 'S1'
        : pi > 700
          ? 'A'
          : pi > 600
            ? 'B'
            : pi > 500
              ? 'C'
              : 'D'
}
