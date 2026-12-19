import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from './three.js'
import { readParts } from './models.js'

const file = readFileSync(new URL('m4.glb', import.meta.url))
const json = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12)))
const part = readParts(
  file.buffer.slice(file.byteOffset, file.byteOffset + file.length),
)
const names = json.meshes.map((m) => m.name)
const bounds = (name) => {
  const g = part(name)
  g.computeBoundingBox()
  return g.boundingBox
}

test('every realistic M4 part is a sealed solid within the triangle budget', () => {
  for (const n of json.nodes) {
    assert.equal(n.extras.sculta.watertight, true, n.name)
    assert.equal(n.extras.sculta.non_manifold_edges, 0, n.name)
  }
  for (const name of ['m4Body', 'm4Hood', 'm4Deck', 'm4Glass', 'm4Roof'])
    assert.ok(names.includes(name), name)
  let triangles = 0
  for (const name of names)
    triangles += part(name).attributes.position.count / 3
  assert.ok(triangles < 60000, 'triangles ' + triangles)
})

test('the body has real-car proportions on the game wheelbase and track', () => {
  const size = bounds('m4Body').getSize(new T.Vector3())
  assert.ok(size.z > 4.7 && size.z < 4.9, 'length ' + size.z)
  assert.ok(size.x > 2.0 && size.x < 2.14, 'width ' + size.x)
  const roof = bounds('m4Roof').max.y
  assert.ok(roof > 1.36 && roof < 1.42, 'height ' + roof)
})

test('no body panel enters the space a tyre sweeps, even on full lock', () => {
  // Tyre: radius 0.358 m about (±0.874, 0.36, ±1.48), tread out to x 1.012.
  for (const name of ['m4Body', 'm4Flare', 'm4Liner', 'm4Sill', 'm4Mirror']) {
    const p = part(name).attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = Math.abs(p.getX(i)),
        y = p.getY(i),
        z = p.getZ(i)
      const wheel = Math.abs(z) - 1.48
      const r = Math.hypot(y - 0.36, wheel)
      // Steering swings the front tyres about 12 degrees, so allow a
      // 5 cm margin ahead of and behind the front axle.
      const reach = 0.365 + (z < 0 ? 0.05 * Math.abs(wheel / r || 0) : 0)
      assert.ok(!(x > 0.74 && x < 1.02 && r < reach), name + ' at ' + [x, y, z])
    }
  }
})

test('hood and deck lids sit inside their openings, ahead of their hinges', () => {
  const hood = bounds('m4Hood'),
    deck = bounds('m4Deck')
  assert.ok(hood.max.z <= -0.665 + 1e-3 && hood.min.z > -2.25)
  assert.ok(Math.abs(hood.max.y - 0.965) < 0.03, 'hood hinge height')
  assert.ok(deck.min.z >= 1.655 - 1e-3 && deck.max.z < 2.35)
  assert.ok(Math.abs(deck.max.y - 0.99) < 0.03, 'deck hinge height')
  // The rear lip and wing stands mount on the deck near y 0.97-0.99.
  assert.ok(deck.max.y > 0.96 && deck.max.y < 1.0)
})
