import test from 'node:test'
import assert from 'node:assert/strict'
import { Run } from './race.js'

test('close passes stack to five, expire and reset on impact', () => {
  const r = new Run()
  assert.deepEqual(
    Array.from({ length: 6 }, () => r.pass()),
    [100, 200, 300, 400, 500, 500],
  )
  r.sample(0, 0, 0, 0, 5, 5, 0)
  assert.equal(r.pass(), 100)
  r.impact()
  assert.equal(r.combo, 0)
  assert.equal(r.maxCombo, 5)
  assert.equal(r.hits, 1)
})

test('ghost interpolates between samples and keeps the quicker run', () => {
  let data
  globalThis.localStorage = {
    getItem: () => data,
    setItem: (_, value) => (data = value),
  }
  const r = new Run()
  r.sample(0, 5000, 0, 8, 100, 100, 50)
  assert.equal(r.finish(), 100)
  const next = new Run()
  assert.equal(next.replay(50.05).distance, 2502.5)
  assert.equal(next.delta(2500, 49), -1)
  assert.equal(next.replay(101), null)
  next.sample(0, 5000, 0, 0, 110, 110, 45)
  next.finish()
  assert.equal(new Run().ghost[1000][0], 100000)
  delete globalThis.localStorage
})
