import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from './three.js'
import { readParts } from './models.js'
import { makeHardware } from './hardware.js'
import { sculptM4, band, top, sideAt, archRadius } from './m4.js?v=1'

const b = readFileSync(new URL('workshop.glb', import.meta.url))
const parts = readParts(b.buffer.slice(b.byteOffset, b.byteOffset + b.length))
const shell = sculptM4()
const all = Object.values(shell).flatMap((panel) => Object.values(panel))

test('the M4 shell is finite, symmetric, outward facing and light enough for phones', () => {
  let triangles = 0
  for (const g of all) {
    const p = g.attributes.position,
      n = g.attributes.normal
    triangles += p.count / 3
    assert.ok([...p.array, ...n.array].every(Number.isFinite))
    g.computeBoundingBox()
    const { min, max } = g.boundingBox
    assert.ok(Math.abs(min.x + max.x) < 1e-4)
    // Winding agrees with the shading normal, or panels would vanish.
    const [a, u, v, m] = [0, 1, 2, 3].map(() => new T.Vector3())
    let wrong = 0
    for (let i = 0; i < p.count; i += 3) {
      a.fromBufferAttribute(p, i)
      u.fromBufferAttribute(p, i + 1).sub(a)
      v.fromBufferAttribute(p, i + 2).sub(a)
      u.cross(v)
      if (u.length() < 1e-7) continue
      if (u.dot(m.fromBufferAttribute(n, i)) < 0) wrong++
    }
    assert.ok(wrong / (p.count / 3) < 0.06, String(wrong))
  }
  assert.ok(triangles < 95000, String(triangles))
})

test('the M4 keeps its real proportions', () => {
  const box = new T.Box3()
  for (const g of all)
    box.union(new T.Box3().setFromBufferAttribute(g.attributes.position))
  const paint = new T.Box3().setFromBufferAttribute(
    shell.body.paint.attributes.position,
  )
  const length = paint.max.z - paint.min.z,
    width = paint.max.x - paint.min.x
  assert.ok(length > 4.7 && length < 4.9, String(length))
  assert.ok(width > 1.95 && width < 2.12, String(width))
  assert.ok(box.max.y > 1.36 && box.max.y < 1.44, String(box.max.y))
  assert.ok(box.min.y > 0.1, String(box.min.y))
})

test('tyres stay inside the arches at full lock on the lowest suspension', () => {
  let worst = -1
  for (const drop of [0, -0.08])
    for (const z of [-1.48, 1.48])
      for (const lock of z < 0 ? [-0.218, 0, 0.218] : [0])
        for (let i = 0; i < 72; i++)
          for (const [across, r] of [
            [0.112, 0.352],
            [0.138, 0.325],
          ]) {
            const a = (i / 72) * 2 * Math.PI,
              along = r * Math.cos(a)
            const x = 0.874 + across * Math.cos(lock) + along * Math.sin(lock),
              at = z + along * Math.cos(lock) - across * Math.sin(lock),
              y = 0.36 + r * Math.sin(a) - drop
            // Inside the opening there is no skin to touch.
            if (Math.hypot(at - z, y - 0.36) < archRadius || y < 0.2) continue
            worst = Math.max(worst, x - band(sideAt(at), y).x)
          }
  assert.ok(worst < 0.012, String(worst))
})

test('engine bay hardware tucks under the M4 skin and returns for the M5', () => {
  const { root, engine, cargo, braces, fit } = makeHardware(parts)
  const before = engine.children[0].geometry
  fit('coupe')
  root.updateMatrixWorld(true)
  const v = new T.Vector3()
  for (const mesh of [engine, cargo, braces].map((g) => g.children[0])) {
    const p = mesh.geometry.attributes.position
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld)
      const x = Math.abs(v.x)
      assert.ok(v.y < top(x, v.z) - 0.02)
      assert.ok(x < band(sideAt(v.z), Math.min(v.y, 0.7)).x - 0.05)
    }
  }
  fit('sedan')
  assert.equal(engine.children[0].geometry, before)
})
