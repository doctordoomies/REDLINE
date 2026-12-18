import test from 'node:test'
import assert from 'node:assert/strict'
import { Rewards } from './rewards.js'
import { Run } from './race.js'
import { drive, chassis } from './drive.js'
import { stats, carIds } from './cars.js'

test('simultaneous milestones are credited once and the payout matches the ledger', () => {
  const r = new Rewards(),
    run = new Run()
  assert.equal(r.advance(249, run), 0)
  assert.equal(r.advance(250, run), 150)
  run.pass()
  run.pass()
  run.pass()
  run.rings = 4
  assert.equal(r.advance(1000, run), 450 + 600 + 500 + 2400)
  assert.equal(r.unlocked, 7)
  assert.equal(r.advance(1000, run), 0)
  assert.equal(r.unlocked, 0)
  assert.equal(r.advance(5000.2, run), 2400 + 2000)
  assert.equal(r.advance(5001, run), 0)
  assert.equal(r.total, 3000 + 2000 + 600 + 500 + 2400)
  assert.equal(r.total, r.distance + r.passes + r.finish + r.rings + r.bonus)
  assert.equal(new Rewards().advance(0, new Run()), 0)
})
test('impact resets the streak and close pass chain without removing prior payouts', () => {
  const r = new Rewards(),
    run = new Run()
  run.pass()
  run.pass()
  assert.equal(r.advance(900, run), 450 + 300)
  run.impact()
  r.advance(999, run)
  run.pass()
  r.advance(1000, run)
  assert.equal(r.bonus, 0)
  assert.equal(r.passes, 400)
  assert.equal(r.progress[0], 900)
  assert.equal(r.advance(1999, run), 450 + 600)
  assert.equal(r.complete, 1)
  run.impact()
  r.advance(2000, run)
  assert.equal(r.advance(3000, run), 600)
  assert.equal(r.bonus, 600)
})
test('one clean run preserves all base rewards and grants only the clean goal', () => {
  const r = new Rewards(),
    run = new Run()
  let paid = 0
  for (let i = 0; i <= 5000; i++) paid += r.advance(i, run)
  assert.equal(paid, 5600)
  assert.equal(r.bonus, 600)
})
for (const id of carIds)
  test(
    id +
      ' twin-stage hits at one second and resets on lift, brake or tune change',
    () => {
      const state = chassis()
      const tune = stats(id, { Nitro: 3 })
      function tick(boost = true, brake = false, car = tune) {
        drive(state, car, 25, 0, 0, 0, 0, brake, boost, false, 1 / 120)
      }
      for (let i = 0; i < 119; i++) tick()
      const base = state.ax
      assert.equal(state.stage, 1)
      tick()
      assert.equal(state.stage, 2)
      assert.ok(state.ax > base + 6)
      tick(false)
      assert.equal(state.stage, 0)
      tick()
      assert.equal(state.stage, 1)
      tick(true, true)
      assert.equal(state.boostTime, 0)
      for (let i = 0; i < 150; i++) tick(true, false, stats(id, { Nitro: 2 }))
      assert.equal(state.stage, 1)
      assert.equal(state.boostTime, 0)
    },
  )
