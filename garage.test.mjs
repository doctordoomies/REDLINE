import test from 'node:test'
import assert from 'node:assert/strict'
import { garageUI } from './garage.js'

// A minimal DOM and storage, enough for the garage menus.
function setup(t, record) {
  let saved = record === undefined ? null : JSON.stringify(record)
  const stubs = {
    localStorage: {
      getItem: () => saved,
      setItem: (_, v) => {
        saved = v
      },
    },
    document: {
      createElement: () => ({
        children: [],
        append(b) {
          this.children.push(b)
        },
        replaceChildren() {
          this.children = []
        },
      }),
    },
  }
  for (const [name, value] of Object.entries(stubs)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, name)
    Object.defineProperty(globalThis, name, { value, configurable: true })
    t.after(() => {
      if (old) Object.defineProperty(globalThis, name, old)
      else delete globalThis[name]
    })
  }
  const fields = {}
  const $ = (id) => (fields[id] ??= stubs.document.createElement())
  let current
  const garage = garageUI($, (b) => (current = b))
  garage.open()
  return {
    garage,
    $,
    current: () => current,
    saved: () => JSON.parse(saved),
    external: (record) => {
      saved = JSON.stringify(record)
    },
    tab: (k) =>
      $('tabs')
        .children.find((b) => b.textContent === k)
        .onclick(),
    choose: (i) => $('choices').children[i].onclick(),
    click: (k) => $(k).onclick(),
  }
}

test('a new player owns only the M4 and can preview the M5 for free', (t) => {
  const g = setup(t, { credits: 1000 })
  assert.equal(g.current().car, 'm4')
  assert.equal(g.$('carName').textContent, 'M4 COUPE')
  g.click('carNext')
  assert.equal(g.$('carName').textContent, 'M5 SEDAN')
  assert.equal(g.current().model, 'sedan')
  assert.match(g.$('buy').textContent, /NEED 23,000 MORE CR/)
  assert.ok(g.$('buy').disabled)
  // Previewing parts on an unowned car spends nothing and saves nothing.
  g.tab('ENGINE')
  g.choose(2)
  assert.equal(g.current().induction, 1)
  g.click('buy')
  assert.equal(g.saved().credits, 1000)
  assert.equal(g.saved().car ?? 'm4', 'm4')
  g.garage.close()
  assert.equal(g.current().car, 'm4')
})

test('buying the M5 makes it the race car with its own build', (t) => {
  const g = setup(t, { credits: 30000 })
  g.tab('NITRO')
  g.choose(1)
  g.click('buy')
  assert.equal(g.saved().credits, 27700)
  assert.equal(g.saved().cars.m4.build.Nitro, 1)
  g.click('carNext')
  g.click('buy')
  assert.equal(g.saved().credits, 3700)
  assert.deepEqual(g.saved().garage, ['m4', 'm5'])
  assert.equal(g.saved().car, 'm5')
  // The M5 starts from its own factory parts.
  assert.equal(g.current().Nitro, 0)
  g.tab('BRAKES')
  g.choose(1)
  g.click('buy')
  assert.equal(g.saved().credits, 2200)
  assert.equal(g.saved().cars.m5.build.Brakes, 1)
  assert.equal(g.saved().cars.m4.build.Brakes, 0)
  g.garage.close()
  assert.equal(g.current().car, 'm5')
  assert.equal(g.current().brake, 38)
  // Switching back to the owned M4 selects it for the next race.
  g.garage.open()
  g.click('carPrev')
  assert.equal(g.saved().car, 'm4')
  g.garage.close()
  assert.equal(g.current().car, 'm4')
  assert.equal(g.current().Nitro, 1)
})

test('a saved M5 game reloads with both cars and the selected one', (t) => {
  const g = setup(t, {
    credits: 50,
    car: 'm5',
    garage: ['m4', 'm5'],
    cars: {
      m4: { owned: ['Engine1'], build: { Engine: 1 } },
      m5: { owned: ['Body1'], build: { Body: 1, Paint: 99 } },
    },
  })
  assert.equal(g.current().car, 'm5')
  assert.equal(g.current().Body, 1)
  assert.equal(g.current().looks.Body, 3)
  // Unknown parts fall back to the factory option.
  assert.equal(g.current().Paint, 0)
  g.click('carPrev')
  assert.equal(g.current().Engine, 1)
})

test('live wallet clears the reported stale 2,273 CR shortfall without reselecting a part', (t) => {
  const g = setup(t, { credits: 2327 })
  g.choose(1)
  assert.equal(g.$('buy').textContent, 'NEED 2,273 MORE CR')
  g.garage.pay(24766)
  assert.equal(g.$('wallet').textContent, '27,093 CR')
  assert.equal(g.$('buy').disabled, false)
  assert.equal(g.$('receipt').textContent, 'After  22,493 CR')
  g.click('buy')
  g.click('buy')
  assert.equal(g.saved().credits, 22493)
  assert.equal(g.garage.earned, 24766)
})

test('M5 from 27,093 CR charges only stock, then quotes and fits parts separately', (t) => {
  const g = setup(t, { credits: '27,093 CR' })
  g.click('carNext')
  g.choose(2)
  assert.match(g.$('buy').textContent, /M5.*24,000 CR/)
  assert.match(g.$('receipt').textContent, /3,093 CR/)
  g.click('buy')
  assert.equal(g.saved().credits, 3093)
  assert.equal(g.current().Engine, 0)
  g.choose(2)
  assert.equal(g.$('buy').textContent, 'NEED 3,307 MORE CR')
  g.choose(1)
  g.click('buy')
  assert.equal(g.saved().credits, 493)
  assert.equal(g.current().Engine, 1)
})

test('a newer save wins before checkout and before a race payout', (t) => {
  const g = setup(t, { credits: 27093 })
  g.choose(1)
  g.external({ credits: 4599 })
  g.click('buy')
  assert.equal(g.saved().credits, 4599)
  assert.equal(g.$('buy').textContent, 'NEED 1 MORE CR')
  g.external({ credits: 27093 })
  g.garage.sync()
  assert.equal(g.$('buy').disabled, false)
  g.external({ credits: 43000, cars: { m5: { build: { Nitro: 2 } } } })
  g.garage.pay(125)
  assert.equal(g.saved().credits, 43125)
  assert.equal(g.saved().cars.m5.build.Nitro, 2)
  g.click('carNext')
  assert.equal(g.current().Nitro, 2)
})

test('an intervening vehicle purchase cannot silently buy the previewed part', (t) => {
  const g = setup(t, { credits: 50000 })
  g.click('carNext')
  g.choose(2)
  g.external({ credits: 26000, garage: ['m4', 'm5'] })
  g.click('buy')
  assert.equal(g.saved().credits, 26000)
  assert.match(g.$('buy').textContent, /6,400 CR/)
})

test('legacy fitted parts stay free to reinstall', (t) => {
  const g = setup(t, { credits: 0, build: { Engine: 2 } })
  g.choose(0)
  g.click('buy')
  g.choose(2)
  assert.equal(g.$('buy').textContent, 'EQUIP FREE')
  g.click('buy')
  assert.equal(g.current().Engine, 2)
  assert.equal(g.saved().credits, 0)
})

import { carIds, categories, cars } from './cars.js'
import { quote, decodeSave } from './economy.js'
test('all car and part prices use the same exact, short and owned boundaries', () => {
  for (const id of carIds) {
    const save = decodeSave({ credits: 27093, garage: carIds })
    for (const cat of categories)
      cars[id].catalog[cat].forEach(([, price], i) => {
        const order = () => quote(save, id, cat, i)
        assert.equal(order().enabled, !!i)
        if (!i) return
        save.credits = price - 1
        assert.equal(order().shortfall, 1)
        assert.equal(order().enabled, false)
        save.credits++
        assert.equal(order().enabled, true)
        assert.equal(order().after, 0)
        save.cars[id].owned.push(cat + i)
        save.credits = 0
        assert.equal(order().cost, 0)
        assert.equal(order().enabled, true)
        save.credits = 27093
      })
  }
  for (const value of [null, {}, -1, 1.2, '1e5', '3,14', Infinity])
    assert.equal(decodeSave({ credits: value }).credits, 0)
})

test('a pinned upgrade follows earnings, survives a reload and never spends automatically', (t) => {
  const g = setup(t, { credits: 2327 })
  g.choose(1)
  g.click('pin')
  assert.equal(g.$('pinGap').textContent, '2,273 CR TO GO')
  assert.equal(g.saved().credits, 2327)
  g.garage.close()
  g.garage.pay(2273)
  assert.equal(g.$('pinGap').textContent, 'READY TO BUY')
  assert.equal(g.saved().credits, 4600)
  assert.equal(g.current().Engine, 0)
  const restored = setup(t, g.saved())
  restored.garage.close()
  restored.garage.open(true)
  assert.equal(restored.current().Engine, 1)
  assert.equal(restored.$('buy').disabled, false)
  restored.click('buy')
  assert.equal(restored.saved().credits, 0)
  assert.equal(restored.saved().target, undefined)
  assert.equal(restored.$('savings').hidden, true)
})

test('a locked-car pin tracks only the car and can be cleared without spending', (t) => {
  const g = setup(t, { credits: 22000 })
  g.click('carNext')
  g.choose(2)
  g.click('pin')
  assert.equal(g.$('pinGap').textContent, '2,000 CR TO GO')
  assert.equal(g.$('pinName').textContent, 'BMW M5')
  g.click('pin')
  assert.equal(g.saved().credits, 22000)
  assert.equal(g.saved().target, undefined)
  g.click('pin')
  g.garage.close()
  g.garage.pay(2000)
  g.garage.open(true)
  assert.equal(g.current().car, 'm5')
  assert.equal(g.current().Engine, 0)
  g.click('buy')
  assert.equal(g.saved().target, undefined)
  assert.equal(g.saved().credits, 0)
})
