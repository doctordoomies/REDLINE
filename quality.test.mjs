import test from 'node:test'
import assert from 'node:assert/strict'
import { Quality } from './quality.js'

// A device draws each frame in fixed time plus time per pixel, then waits
// for the next display refresh.
function play(q, seconds, { fixed = 0, fill = 0, hz = 60, density = 2 }) {
  let t = 0,
    dt = 0,
    changes = 0
  while (t < seconds) {
    const work = fixed + fill * q.ratio(density) ** 2
    dt = Math.ceil(work * hz - 1e-9) / hz || 1 / hz
    if (q.sample(dt, density)) changes++
    t += dt
  }
  return { dt, changes }
}

test('a fast device keeps full resolution', () => {
  for (const hz of [60, 90, 120]) {
    const q = new Quality()
    assert.equal(play(q, 60, { fill: 0.002, hz }).changes, 0)
    assert.equal(q.ratio(3), 1.65)
    assert.equal(q.ratio(1), 1)
  }
})

test('a phone stuck at 30 fps by its pixel load reaches 60 fps', () => {
  const q = new Quality()
  const { dt } = play(q, 10, { fixed: 0.004, fill: 0.01 })
  assert.equal(dt, 1 / 60)
  assert.ok(q.scale < 1)
})

test('a rotation keeps the reduced quality', () => {
  const q = new Quality()
  play(q, 10, { fixed: 0.004, fill: 0.01 })
  const { scale } = q,
    portrait = q.ratio(2)
  q.restart()
  assert.equal(q.scale, scale)
  assert.equal(q.ratio(2), portrait)
  assert.ok(portrait < 1.65)
})

test('a 30 Hz cap or a CPU limit gets its sharpness back and keeps it', () => {
  for (const device of [{ hz: 30 }, { fixed: 0.03 }]) {
    for (const density of [1, 2, 3]) {
      const q = new Quality()
      play(q, 12, { ...device, density })
      assert.equal(q.scale, 1)
      assert.equal(play(q, 60, { ...device, density }).changes, 0)
    }
  }
})

test('a slow race start does not leave a 30 Hz phone blurry', () => {
  const q = new Quality()
  for (let i = 0; i < 30; i++) q.sample(0.05, 2)
  play(q, 12, { hz: 30 })
  assert.ok(q.scale >= 0.8)
  assert.equal(play(q, 60, { hz: 30 }).changes, 0)
})

test('a phone that stays slow keeps the resolution that helped', () => {
  const q = new Quality()
  play(q, 60, { fixed: 0.02, fill: 0.02 })
  assert.equal(q.ratio(2), 0.68)
})

test('a device that slows down again after a cap is reconsidered', () => {
  const q = new Quality()
  play(q, 12, { hz: 30 })
  play(q, 12, { fixed: 0.004, fill: 0.02 })
  assert.ok(q.scale < 1)
})

test('resolution never drops below the floor or above the screen', () => {
  const q = new Quality()
  play(q, 60, { fill: 0.5 })
  assert.equal(q.ratio(2), 0.68)
  assert.equal(q.ratio(0.5), 0.5)
})

test('hitches do not lower quality, but a crawling device does', () => {
  const q = new Quality()
  for (let i = 0; i < 1200; i++)
    assert.equal(q.sample(i % 40 ? 1 / 60 : 0.4, 2), false)
  play(q, 5, { fill: 0.15 })
  assert.ok(q.scale < 1)
})
