import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from './three.js'
import { readParts } from './models.js'
import { makeCoupe } from './coupe.js'
import { makeHardware } from './hardware.js'
import { createWorkshop } from './workshop.js'
import { garageUI } from './garage.js'
import { fitFrame } from './fit.js'

function asset(file) {
  const b = readFileSync(new URL(file, import.meta.url))
  return readParts(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))
}
const parts = asset('workshop.glb')

test('mechanical inserts are sealed and each subassembly fits inside the car', () => {
  const b = readFileSync(new URL('workshop.glb', import.meta.url))
  const json = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)))
  assert.equal(json.nodes.length, 12)
  for (const n of json.nodes) {
    assert.equal(n.extras.sculta.watertight, true)
    assert.equal(n.extras.sculta.non_manifold_edges, 0)
  }
  const { shocks, twins, blower, bottlesByLevel } = makeHardware(parts)
  for (const [object, width, height, depth] of [
    ...shocks.map(({ damper }) => [damper, 0.26, 0.71, 0.26]),
    ...twins.map(({ housing }) => [housing, 0.5, 0.48, 0.87]),
    [blower.compressor, 1, 0.55, 0.7],
    ...bottlesByLevel.map(({ carrier }) => [carrier, 1.14, 0.4, 0.51]),
  ]) {
    const s = new T.Box3().setFromObject(object).getSize(new T.Vector3())
    assert.ok(
      s.x > 0 &&
        s.x < width &&
        s.y > 0 &&
        s.y < height &&
        s.z > 0 &&
        s.z < depth,
      JSON.stringify(s),
    )
  }
})
test('engine swaps only remove an existing kit and never install a phantom factory kit', () => {
  for (let old = 0; old < 3; old++)
    for (let next = 0; next < 3; next++) {
      const event = {
        tab: 'Engine',
        before: { Engine: old, height: 0 },
        after: { Engine: next, height: 0 },
        name: 'new',
        oldName: 'old',
      }
      const frames = Array.from({ length: 251 }, (_, i) =>
        fitFrame(event, i / 60),
      )
      const remove = old !== 0 && old !== next
      assert.equal(
        frames.some((f) => f.stage === 'Removing old'),
        remove,
      )
      assert.equal(
        frames.some((f) => f.stage === 'Fitting new'),
        next !== 0,
      )
      assert.equal(frames[0].build.Engine, remove ? old : next)
      assert.equal(frames.at(-1).build.Engine, next)
      assert.ok(frames.at(-1).done)
      for (const [i, f] of frames.entries()) {
        if (i) assert.ok(f.progress >= frames[i - 1].progress)
        if (f.direction === -1) assert.equal(f.build, event.before)
        if (f.locked) assert.equal(f.spread + f.away, 0)
      }
    }
})

// Exercise the real Three.js hierarchy, with just the DOM and storage stubbed.
function setup(t, credits = 0) {
  const noop = () => {}
  function node() {
    const ctx = new Proxy(
      { createRadialGradient: () => ({ addColorStop: noop }) },
      { get: (o, k) => o[k] ?? noop },
    )
    return {
      children: [],
      style: { setProperty: noop },
      classList: { add: noop, remove: noop },
      setAttribute: noop,
      append(b) {
        this.children.push(b)
      },
      replaceChildren() {
        this.children = []
      },
      getContext: () => ctx,
      getBoundingClientRect: () => ({
        width: 412,
        top: 204,
        right: 458,
        bottom: 75,
      }),
    }
  }
  let saved = JSON.stringify({ credits }),
    writes = 0
  for (const [name, value] of Object.entries({
    document: { createElement: node },
    localStorage: {
      getItem: () => saved,
      setItem: (_, s) => {
        saved = s
        writes++
      },
    },
  })) {
    const old = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { value, configurable: true })
    t.after(() => {
      if (old) Object.defineProperty(globalThis, name, old)
      else delete globalThis[name]
    })
  }
  const fields = {},
    $ = (id) => (fields[id] ??= node())
  const coupe = makeCoupe(
    asset('redline.glb'),
    asset('rims.glb'),
    asset('m4.glb'),
  )
  const base = coupe.body.children.length
  const lens = new T.PerspectiveCamera(36, 1, 0.1, 100)
  const motion = { matches: false }
  const shop = createWorkshop(coupe, parts, lens, $, motion, noop)
  let tune
  const garage = garageUI(
    $,
    (build, tab) => {
      if (tab) shop.select(build, tab)
      else {
        tune = build
        coupe.apply(build)
      }
    },
    shop.install,
  )
  const open = () => {
    shop.open()
    garage.open()
  }
  const close = () => {
    shop.close()
    garage.close()
    assert.equal(coupe.body.children.length, base)
    assert.equal(coupe.hood.joint.rotation.x, 0)
    assert.equal(Math.abs(coupe.deck.joint.rotation.x), 0)
    assert.equal(coupe.paint.sweep.value, 4)
    assert.equal(coupe.body.position.y, tune.height)
    for (const w of coupe.wheels)
      assert.equal(
        w.rim.position.length() + w.face.position.length() + w.face.rotation.x,
        0,
      )
  }
  function step(seconds) {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      const range = shop.update(1 / 60, 1380, 900)
      assert.ok(Number.isFinite(range) && range > 1 && range < 30)
    }
  }
  const tab = (k) =>
    $('tabs')
      .children.find((b) => b.textContent === k)
      .onclick()
  const choice = (i) => $('choices').children[i].onclick()
  const click = (k) => $(k).onclick()
  open()
  return {
    open,
    close,
    step,
    choice,
    tab,
    click,
    $,
    coupe,
    motion,
    save: () => ({ ...JSON.parse(saved), writes }),
    tune: () => tune,
  }
}
test('all six free previews fit at zero balance, then restore the race car', (t) => {
  const { open, close, step, choice, tab, click, $, coupe, save, tune } =
    setup(t)
  for (const name of ['ENGINE', 'STANCE', 'NITRO', 'AERO', 'RIMS', 'PAINT']) {
    tab(name)
    choice(1)
    step(1.2)
    if (name === 'ENGINE') assert.ok(coupe.hood.joint.rotation.x > 1)
    if (name === 'NITRO') assert.ok(coupe.deck.joint.rotation.x < -1)
    if (name === 'AERO') assert.ok(coupe.foil.position.y > 0.1)
    if (name === 'RIMS')
      assert.ok(coupe.wheels.some((w) => w.face.position.x > 0.35))
    if (name === 'STANCE') {
      const front = coupe.wheels.find((w) => w.rim.position.z > 1)
      assert.ok(front)
      assert.ok(
        front.brake.position.clone().add(front.rim.position).length() < 1e-5,
      )
    }
    assert.ok($('buy').disabled)
    click('buy')
    click('demo')
    step(0.6)
    assert.ok(!$('skip').hidden)
    if (name === 'PAINT') assert.ok(coupe.paint.sweep.value < 2.7)
    step(3.6)
    assert.equal($('skip').hidden, true)
    assert.equal(save().writes, 0)
    close()
    assert.equal(tune()[name[0] + name.slice(1).toLowerCase()], 0)
    open()
  }
  close()
})
test('rapid confirmation, interrupted removal, skip, and refits preserve exact charges', (t) => {
  const { open, close, step, choice, click, $, save, tune, motion } = setup(
    t,
    9000,
  )
  choice(1)
  click('buy')
  click('buy')
  click('demo')
  step(0.5)
  assert.equal(save().writes, 1)
  assert.equal(save().credits, 4400)
  close()
  assert.equal(tune().Engine, 1)
  open()
  choice(2)
  click('demo')
  step(0.45)
  assert.equal($('phase').textContent, 'Removing Twin turbo')
  close()
  assert.equal(tune().Engine, 1)
  open()
  choice(2)
  click('buy')
  step(0.6)
  assert.equal($('phase').textContent, 'Removing Twin turbo')
  click('skip')
  step(0.05)
  assert.ok($('skip').hidden)
  assert.equal(save().credits, 600)
  assert.deepEqual(save().owned, ['Engine1', 'Engine2'])
  choice(1)
  click('buy')
  step(4)
  assert.equal(save().credits, 600)
  motion.matches = true
  choice(0)
  click('buy')
  step(1)
  close()
  assert.equal(save().credits, 600)
  assert.equal(tune().Engine, 0)
})

test('rapid category changes and car overview settle cleanly before going back', (t) => {
  const { close, step, choice, click, tab, coupe } = setup(t)
  for (const name of [
    'AERO',
    'ENGINE',
    'NITRO',
    'STANCE',
    'RIMS',
    'PAINT',
    'ENGINE',
  ]) {
    tab(name)
    choice(1)
    step(0.08)
  }
  click('overview')
  step(1.6)
  assert.equal(coupe.hood.joint.rotation.x, 0)
  assert.equal(Math.abs(coupe.deck.joint.rotation.x), 0)
  for (const w of coupe.wheels) {
    assert.equal(w.brake.position.length(), 0)
    assert.equal(w.rim.position.length(), 0)
  }
  click('overview')
  step(1.5)
  assert.ok(coupe.hood.joint.rotation.x > 1)
  close()
})

test('body kits part, wheels slide for tires and brakes, and both cars restore', (t) => {
  const { open, close, step, choice, tab, click, coupe, tune } = setup(t)
  tab('BODY')
  choice(2)
  step(1.2)
  assert.ok(coupe.kit.length >= 4)
  assert.ok(coupe.kit.some((piece) => piece.position.length() > 0.1))
  for (const name of ['TIRES', 'BRAKES']) {
    tab(name)
    choice(1)
    step(1.2)
    const front = coupe.wheels.find((w) => w.rim.position.z > 1)
    assert.ok(front, name)
    // The disc stays at the axle while the wheel slides clear.
    assert.ok(
      front.brake.position.clone().add(front.rim.position).length() < 1e-5,
    )
  }
  close()
  for (const piece of coupe.kit) assert.equal(piece.position.length(), 0)
  assert.equal(tune().car, 'm4')
  open()
  // The sedan reuses every exploded view.
  click('carNext')
  assert.equal(tune().car, 'm4')
  for (const name of ['ENGINE', 'NITRO', 'BODY', 'AERO']) {
    tab(name)
    choice(1)
    step(1.2)
  }
  assert.ok(coupe.kit.some((piece) => piece.position.length() > 0.1) === false)
  click('demo')
  step(4)
  close()
  assert.equal(tune().car, 'm4')
})

test('an ECU tune flashes without pulling hardware', () => {
  const event = {
    tab: 'Engine',
    before: { Engine: 0, height: 0 },
    after: { Engine: 3, looks: { Engine: 0 }, height: 0 },
    name: 'Stage 1 tune',
    oldName: 'Factory',
  }
  const frames = Array.from({ length: 200 }, (_, i) => fitFrame(event, i / 60))
  assert.ok(frames.some((f) => f.stage === 'Flashing Stage 1 tune'))
  assert.ok(!frames.some((f) => f.stage.startsWith('Removing')))
  const swap = { ...event, before: { Engine: 1, height: 0 } }
  const later = Array.from({ length: 200 }, (_, i) => fitFrame(swap, i / 60))
  assert.ok(later.some((f) => f.stage === 'Removing Factory'))
})

test('independent tread and rotor installs clear the hub and reset on an interrupted swap', (t) => {
  const { tab, choice, step, click, open, close, coupe } = setup(t)
  const front = coupe.wheels.find((w) => w.detail)
  for (const name of ['TIRES', 'BRAKES']) {
    tab(name)
    choice(1)
    step(1.3)
    assert.equal(front.detail.visible, true)
    if (name === 'TIRES') {
      assert.ok(front.tread.position.z < -1.2)
      assert.ok(front.tread.position.clone().add(front.rim.position).x > 0.65)
      assert.equal(front.rotor.position.length(), 0)
    } else {
      assert.ok(front.rotor.position.x > 0.26)
      assert.ok(front.caliper.position.y > 0.2)
    }
    click('demo')
    step(1.1)
    assert.ok((name === 'TIRES' ? front.tread : front.rotor).position.y > 0.36)
    close()
    assert.equal(front.detail.visible, false)
    for (const part of [front.tread, front.rotor, front.caliper]) {
      assert.equal(part.position.length(), 0)
      assert.equal(part.rotation.x, 0)
    }
    open()
  }
  close()
})

test('CS carbon uses a separate finish and a lowered splitter stays above the studio floor', (t) => {
  const { tab, choice, step, click, close, coupe } = setup(t, 99999)
  const paint = coupe.hood.surface.material
  click('carNext')
  click('buy')
  tab('STANCE')
  choice(1)
  click('buy')
  click('skip')
  step(0.15)
  tab('BODY')
  choice(2)
  step(1.2)
  assert.equal(coupe.hood.surface.material.defines.CARBON, 1)
  assert.ok(coupe.body.position.y < 0)
  for (const piece of coupe.kit)
    assert.ok(new T.Box3().setFromObject(piece).min.y > 0)
  for (const piece of coupe.kit)
    assert.ok(Number.isFinite(piece.userData.center.z))
  close()
  assert.equal(coupe.hood.surface.material, paint)
})
