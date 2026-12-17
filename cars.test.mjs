import test from 'node:test'
import assert from 'node:assert/strict'
import {
  cars,
  carIds,
  categories,
  cosmetic,
  stats,
  rate,
  grade,
} from './cars.js'

const zero = Object.fromEntries(categories.map((c) => [c, 0]))

test('every car lists every category, starts free and has a look per option', () => {
  for (const id of carIds) {
    for (const category of categories) {
      const list = cars[id].catalog[category]
      assert.ok(list.length >= 2, id + ' ' + category)
      assert.equal(list[0][1], 0, id + ' ' + category + ' factory is free')
      for (const [name, price, desc, , look] of list) {
        assert.ok(name && desc && price >= 0 && look !== undefined, name)
      }
    }
  }
})

test('paint and rims are cosmetic and never change performance', () => {
  for (const id of carIds) {
    const stock = rate(stats(id, zero)).pi
    for (const category of cosmetic)
      cars[id].catalog[category].forEach(([name, , , effects], i) => {
        assert.ok(!effects || !Object.keys(effects).length, name)
        assert.equal(rate(stats(id, { ...zero, [category]: i })).pi, stock)
      })
  }
})

test('every performance upgrade changes the measured car', () => {
  for (const id of carIds) {
    const stock = rate(stats(id, zero)).measured
    for (const category of categories) {
      if (cosmetic.includes(category)) continue
      cars[id].catalog[category].forEach(([name], i) => {
        if (!i) return
        const m = rate(stats(id, { ...zero, [category]: i })).measured
        assert.notDeepEqual(m, stock, id + ' ' + name + ' does nothing')
      })
    }
  }
})

test('the M4 keeps its original speeds, heights and nitro', () => {
  for (const Engine of [0, 1, 2])
    for (const Stance of [0, 1, 2])
      for (const Nitro of [0, 1, 2]) {
        const t = stats('m4', { ...zero, Engine, Stance, Nitro })
        assert.equal(t.top, 81 + [0, 10, 4][Engine] + (Nitro === 2 ? 5 : 0))
        assert.equal(t.height, [0, -0.08, 0.12][Stance])
        assert.equal(t.burn, [29, 20, 15][Nitro])
        assert.equal(t.refill, Nitro ? 35 : 28)
        assert.equal(t.handling, [1, 1.19, 0.85][Stance])
        assert.equal(t.induction, Engine)
      }
})

test('classes rise with upgrades and the M5 outclasses a stock M4', () => {
  const m4 = rate(stats('m4', zero)),
    m5 = rate(stats('m5', zero))
  assert.ok(m5.pi > m4.pi)
  const best = (id) =>
    Object.fromEntries(
      categories.map((c) => {
        if (cosmetic.includes(c)) return [c, 0]
        const list = cars[id].catalog[c]
        let top = 0
        list.forEach((_, i) => {
          if (
            rate(stats(id, { ...zero, [c]: i })).pi >
            rate(stats(id, { ...zero, [c]: top })).pi
          )
            top = i
        })
        return [c, top]
      }),
    )
  for (const id of carIds) {
    const stock = rate(stats(id, zero)),
      tuned = rate(stats(id, best(id)))
    assert.ok(tuned.pi > stock.pi + 150, id + ' ' + tuned.pi)
    assert.ok(tuned.pi <= 999)
  }
  assert.deepEqual(
    [500, 501, 600, 601, 700, 701, 800, 801, 900, 901, 998, 999].map(grade),
    ['D', 'C', 'C', 'B', 'B', 'A', 'A', 'S1', 'S1', 'S2', 'S2', 'X'],
  )
})
