import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readParts } from './models.js'
import { makeFleet } from './traffic.js'
import { setGrid, trafficStep } from './drive.js'
import { skylineIndex } from './highway.js'
import { garageUI } from './garage.js'

function asset(file, up) {
  const b = readFileSync(new URL(file, import.meta.url))
  const json = JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12)))
  return {
    json,
    part: readParts(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), up),
  }
}
const traffic = asset('traffic.glb', 'Y')

test('vehicle shells round trip in metres, with independent far silhouettes', () => {
  assert.equal(traffic.json.nodes.length, 12)
  for (const name of ['sprint', 'estate', 'shuttle']) {
    for (const suffix of ['', 'Cab']) {
      const shape = traffic.part(name + suffix),
        reduced = traffic.part(name + suffix + 'Low')
      for (const g of [shape, reduced]) {
        for (const key of ['position', 'normal'])
          assert.ok(g.attributes[key].array.every(Number.isFinite))
        g.computeBoundingBox()
        assert.ok(g.boundingBox.min.y > 0 && g.boundingBox.max.y < 2)
        if (!suffix) assert.ok(Math.abs(g.boundingBox.max.z - 2.346) < 0.05)
      }
      assert.ok(
        reduced.attributes.position.count * 3 < shape.attributes.position.count,
      )
      for (const side of ['min', 'max'])
        for (const axis of ['x', 'y', 'z']) {
          assert.ok(
            Math.abs(
              shape.boundingBox[side][axis] - reduced.boundingBox[side][axis],
            ) < 0.05,
          )
        }
    }
  }
})

test('six shared buffers cover the grid, with one draw per active vehicle and stable detail transitions', () => {
  const fleet = makeFleet(traffic.part, { color: {}, density: 0.0076 })
  const grid = fleet.traffic
  setGrid(grid)
  assert.equal(new Set(grid.flatMap((a) => a.detail)).size, 6)
  for (const a of grid) {
    const at = (z) => {
      a.z = z
      fleet.update(a, 0, 1, 0, 0)
    }
    const [near, far] = a.detail
    for (const g of a.detail) {
      assert.equal(g.groups.length, 0)
      assert.equal(g.attributes.surface.count, g.attributes.position.count)
      assert.ok(g.attributes.position.array.every(Number.isFinite))
    }
    assert.ok(
      far.attributes.position.count / near.attributes.position.count < 0.15,
    )
    assert.ok(a.m.isMesh && !Array.isArray(a.m.material))
    at(218)
    assert.ok(!a.m.visible)
    at(102)
    assert.ok(a.m.visible)
    assert.equal(a.m.geometry, far)
    at(51)
    assert.equal(a.m.geometry, far)
    at(47)
    assert.equal(a.m.geometry, near)
    at(55)
    assert.equal(a.m.geometry, near)
    at(58)
    assert.equal(a.m.geometry, far)
    at(-2)
    assert.ok(a.m.visible)
    at(-6)
    assert.ok(!a.m.visible)
  }
})

test('wheels respond to traffic speed and the amber signal is independent of brakes at both distances', () => {
  const fleet = makeFleet(traffic.part, { color: {}, density: 0.0076 })
  setGrid(fleet.traffic)
  const a = fleet.traffic[0]
  trafficStep(fleet.traffic, 1 / 120, 0, 0, () => 0.8)
  assert.ok(a.spin < 0)
  for (const z of [78, 14]) {
    Object.assign(a, { braking: true, signal: -1, z })
    fleet.update(a, 0, 1, 0, 0)
    const u = a.m.material.uniforms
    assert.equal(u.turn.value, -1)
    assert.equal(u.braking.value, 1)
    assert.ok(Math.abs(u.wheel.value.length() - 1) < 1e-7)
    fleet.update(a, 0, 1, 0, 0.27)
    assert.equal(u.turn.value, 0)
    assert.equal(u.braking.value, 1)
  }
})

test('all 52 tower slots advance by one row without swaps at skyline wraps', () => {
  for (let row = 0; row < 625; row++) {
    const indices = Array.from({ length: 52 }, (_, i) => skylineIndex(row, i))
    assert.equal(new Set(indices).size, 52)
    assert.ok(indices.every((x) => x >= 0 && x < 84))
    for (let i = 0; i < 50; i++)
      assert.equal(indices[i], skylineIndex(row + 1, i + 2))
  }
})

test('five watertight rim inserts fit the stock barrel and axle limits', () => {
  const { json, part } = asset('rims.glb', 'Z')
  assert.equal(json.nodes.length, 5)
  for (const node of json.nodes) {
    assert.equal(node.extras.sculta.watertight, true)
    assert.equal(node.extras.sculta.non_manifold_edges, 0)
    const pos = part(node.name).attributes.position
    for (let i = 0; i < pos.count; i++) {
      assert.ok(Math.hypot(pos.getX(i), pos.getY(i)) <= 0.27)
      assert.ok(pos.getZ(i) >= 0.11 && pos.getZ(i) <= 0.16)
    }
  }
})

test('old garage saves keep fitted parts, spend once and discard unpurchased previews', (t) => {
  const build = { Engine: 1, Aero: 1, Stance: 1, Paint: 3, Nitro: 0 }
  let saved = JSON.stringify({
    credits: 2000,
    owned: ['Engine1', 'Aero1', 'Stance1', 'Paint3'],
    build,
  })
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const dom = Object.getOwnPropertyDescriptor(globalThis, 'document')
  t.after(() => {
    for (const [name, value] of [
      ['localStorage', old],
      ['document', dom],
    ]) {
      if (value) Object.defineProperty(globalThis, name, value)
      else delete globalThis[name]
    }
  })
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: () => saved,
      setItem: (_, v) => {
        saved = v
      },
    },
  })
  const element = () => ({
    children: [],
    append(b) {
      this.children.push(b)
    },
    replaceChildren() {
      this.children = []
    },
  })
  globalThis.document = { createElement: element }
  const fields = {}
  const $ = (id) => (fields[id] ??= element())
  let current
  const open = () => {
    const garage = garageUI($, (b) => (current = b))
    garage.open()
    $('tabs')
      .children.find((b) => b.textContent === 'RIMS')
      .onclick()
    return garage
  }
  let shop = open()
  assert.equal(current.Rims, 0)
  assert.equal(current.top, 91)
  $('choices').children[1].onclick()
  assert.equal(current.Rims, 1)
  shop.close()
  assert.equal(current.Rims, 0)
  shop = open()
  $('choices').children[1].onclick()
  $('buy').onclick()
  assert.equal(JSON.parse(saved).credits, 800)
  // New categories join older saves at their factory part.
  const fitted = { ...build, Rims: 1, Body: 0, Tires: 0, Brakes: 0 }
  assert.deepEqual(JSON.parse(saved).build, fitted)
  assert.deepEqual(JSON.parse(saved).cars.m4.build, fitted)
  assert.deepEqual(JSON.parse(saved).garage, ['m4'])
  assert.equal(JSON.parse(saved).car, 'm4')
  shop = open()
  assert.equal(current.Rims, 1)
  $('choices').children[2].onclick()
  assert.ok($('buy').disabled)
  $('buy').onclick()
  assert.equal(JSON.parse(saved).credits, 800)
  for (const choice of [0, 1]) {
    $('choices').children[choice].onclick()
    $('buy').onclick()
  }
  assert.equal(JSON.parse(saved).credits, 800)
  assert.equal(current.Rims, 1)
  assert.equal(current.top, 91)
})
