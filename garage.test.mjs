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
