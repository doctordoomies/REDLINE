import { cars, carIds, categories, stats, rate } from './cars.js?v=10'

const icons = {
  Engine:
    'M3 8h4l2-3h7l2 3v2h2V8h2v10h-2v-2h-2v3H8l-3-3H3zM11 2h4m-2 0v3M1 10v5m8-3h5',
  Stance:
    'M6 3h12M6 21h12M12 3v3m0 12v3M7 7l10-2M7 11l10-2M7 15l10-2M7 19l10-2',
  Nitro: 'M10 2h4m-2 0v3M7 21V9a5 4 0 0 1 10 0v12zM13 9l-3 5h4l-2 4',
  Aero: 'M2 5l2 4h16l2-4M4 7h16M9 9l-2 8m8-8 2 8M3 18h18',
  Body: 'M2 15l2-5 5-2h6l5 2 2 5v3H2zM6 18a2 2 0 1 0 0 .1M18 18a2 2 0 1 0 0 .1M1 15h22',
  Tires:
    'M22 12a10 10 0 1 0-20 0 10 10 0 1 0 20 0M17 12a5 5 0 1 0-10 0 5 5 0 1 0 10 0M12 2v3m0 14v3M2 12h3m14 0h3',
  Brakes:
    'M21 12a9 9 0 1 0-18 0 9 9 0 1 0 18 0M15 12a3 3 0 1 0-6 0 3 3 0 1 0 6 0M5 7l4 3M19 7l-4 3',
  Rims: 'M22 12a10 10 0 1 0-20 0 10 10 0 1 0 20 0M12 10V3m2 8 7-2m-8 5 5 6m-7-6-5 6m4-9L3 9m11 3a2 2 0 1 0-4 0 2 2 0 1 0 4 0',
  Paint: 'M7 22V10h10v12zM8 10l2-4h4l2 4M12 6V3h3M18 3l3-1m-3 4 3 1M7 14h10',
}
const bars = [
  ['speed', 'SPEED', (m) => Math.round(m.top) + ' KM/H'],
  ['launch', 'LAUNCH', (m) => m.launch.toFixed(2) + ' S'],
  ['handling', 'HANDLING', (m) => m.swerve.toFixed(2) + ' M'],
  ['braking', 'BRAKING', (m) => m.stop.toFixed(1) + ' M'],
  ['nitro', 'NITRO', (m) => m.boost.toFixed(1) + ' S'],
]
const fresh = () => ({
  owned: [],
  build: Object.fromEntries(categories.map((k) => [k, 0])),
})
// Keep only fitted parts that still exist, so saves survive new categories.
function restore(id, record) {
  const entry = fresh()
  if (Array.isArray(record?.owned))
    entry.owned = record.owned.filter((x) => typeof x === 'string')
  for (const category of categories) {
    const item = record?.build?.[category]
    if (Number.isInteger(item) && cars[id].catalog[category][item])
      entry.build[category] = item
  }
  return entry
}

export function garageUI($, apply, install) {
  const key = 'redlineGarage1',
    save = { credits: 0, car: 'm4', garage: ['m4'], cars: {} }
  try {
    const record = JSON.parse(localStorage.getItem(key))
    if (record) {
      if (Number.isFinite(record.credits)) save.credits = record.credits
      // Saves from before the second car hold the M4 at the top level.
      save.cars.m4 = restore('m4', record.cars?.m4 ?? record)
      for (const id of carIds)
        if (id !== 'm4' && record.cars?.[id])
          save.cars[id] = restore(id, record.cars[id])
      save.garage = carIds.filter((id) => id === 'm4' || save.cars[id])
      if (save.garage.includes(record.car)) save.car = record.car
    }
  } catch {}
  save.cars.m4 ??= fresh()
  let view = save.car,
    tab = 'Engine',
    choice = 0,
    earned = 0,
    pending = null
  // Unowned cars get a scratch build for previews. It is never saved.
  const browsing = {}
  const entry = () => save.cars[view] ?? (browsing[view] ??= fresh())
  const owns = (id) => save.garage.includes(id)
  const catalog = () => cars[view].catalog
  const race = () => stats(save.car, save.cars[save.car].build)
  function balance() {
    $('cash').textContent = $('wallet').textContent =
      save.credits.toLocaleString() + ' CR'
    $('earned').textContent = '+' + earned.toLocaleString() + ' CR'
  }
  function write() {
    try {
      localStorage.setItem(
        key,
        JSON.stringify({
          credits: save.credits,
          car: save.car,
          garage: save.garage,
          cars: save.cars,
          // Older versions read the M4 from here.
          owned: save.cars.m4.owned,
          build: save.cars.m4.build,
        }),
      )
    } catch {
      $('cash').textContent += ' • SESSION ONLY'
    }
  }
  function pay(n) {
    save.credits += n
    earned += Math.max(0, n)
    balance()
    write()
  }
  function label(i) {
    return entry().build[tab] === i
      ? 'FITTED'
      : !i || entry().owned.includes(tab + i)
        ? 'OWNED'
        : catalog()[tab][i][1].toLocaleString() + ' CR'
  }
  const selection = () => stats(view, { ...entry().build, [tab]: choice })
  function meters(now, next) {
    const a = rate(now),
      b = rate(next)
    const change = b.pi - a.pi
    let html =
      '<div class="rating"><b class="grade ' +
      a.grade +
      '">' +
      a.grade +
      '</b><span>' +
      a.pi +
      '</span>'
    if (change)
      html +=
        '<em class="' +
        (change > 0 ? 'up' : 'down') +
        '">' +
        (change > 0 ? '▲ ' : '▼ ') +
        '</em><b class="grade ' +
        b.grade +
        '">' +
        b.grade +
        '</b><span>' +
        b.pi +
        '</span>'
    html += '</div>'
    for (const [k, name, figure] of bars) {
      const from = (a[k] * 10).toFixed(1),
        to = (b[k] * 10).toFixed(1)
      html +=
        '<div class="bar ' +
        (b[k] > a[k] + 0.01 ? 'up' : b[k] < a[k] - 0.01 ? 'down' : '') +
        '"><label>' +
        name +
        '</label><i style="--now:' +
        from +
        '%;--next:' +
        to +
        '%"></i><span>' +
        figure(b.measured) +
        '</span></div>'
    }
    return html
  }
  function show(refocus = true) {
    const preview = selection(),
      own = owns(view)
    if (refocus) apply(preview, tab)
    const car = cars[view]
    $('carName').textContent = car.title
    $('carClass').textContent = rate(stats(view, entry().build)).grade
    $('carClass').className = 'grade ' + $('carClass').textContent
    $('carPrev').disabled = $('carNext').disabled = !!pending
    $('stats').innerHTML = meters(stats(view, entry().build), preview)
    $('tabs').replaceChildren()
    $('choices').replaceChildren()
    for (let k of categories) {
      let b = document.createElement('button')
      b.textContent = k.toUpperCase()
      b.insertAdjacentHTML?.(
        'afterbegin',
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' +
          icons[k] +
          '"/></svg>',
      )
      b.setAttribute?.('aria-pressed', String(k === tab))
      b.className = k === tab ? 'active' : ''
      b.onclick = () => {
        if (pending) return
        tab = k
        choice = entry().build[k]
        show()
      }
      $('tabs').append(b)
    }
    $('choices').className =
      tab === 'Paint'
        ? 'swatches'
        : catalog()[tab].length > 3
          ? 'many'
          : ''
    catalog()[tab].forEach(([name, , , , look], i) => {
      const color = tab === 'Paint' ? look : null
      const b = document.createElement('button')
      b.className = i === choice ? 'selected' : ''
      b.title = name + ' · ' + label(i)
      b.setAttribute?.('aria-pressed', String(i === choice))
      b.setAttribute?.('aria-label', b.title)
      b.innerHTML =
        (color !== null
          ? '<i style="background:#' +
            color.toString(16).padStart(6, '0') +
            '"></i>'
          : '') +
        '<strong>' +
        name +
        '</strong><span>' +
        label(i) +
        '</span>'
      b.onclick = () => {
        if (pending) return
        choice = i
        show()
      }
      $('choices').append(b)
    })
    const [name, price, desc] = catalog()[tab][choice],
      owned = label(choice) === 'OWNED',
      fitted = choice === entry().build[tab]
    $('partName').textContent = name
    $('partType').textContent = tab === 'Body' ? 'Body kit' : tab
    if (!own) {
      $('condition').textContent = 'TEST DRIVE ONLY'
      $('spec').textContent = car.blurb + ' Buy the car to keep parts.'
      $('buy').disabled = save.credits < car.price
      $('buy').textContent =
        save.credits < car.price
          ? 'NEED ' +
            (car.price - save.credits).toLocaleString() +
            ' MORE CR FOR THE ' +
            car.badge
          : 'BUY ' + car.name.toUpperCase() + '  /  ' +
            car.price.toLocaleString() + ' CR'
      return
    }
    $('condition').textContent = fitted ? 'FITTED' : 'PREVIEW'
    $('spec').textContent = desc
    $('buy').disabled = fitted || (!owned && save.credits < price)
    $('buy').textContent = fitted
      ? 'EQUIPPED'
      : owned
        ? 'EQUIP FREE'
        : save.credits < price
          ? 'NEED ' + (price - save.credits).toLocaleString() + ' MORE CR'
          : 'BUY & EQUIP  /  ' + label(choice)
  }
  function lock(busy) {
    for (const id of ['tabs', 'choices'])
      for (const b of $(id).children) b.disabled = busy
    $('actions').hidden = busy
    $('skip').hidden = !busy
    $('overview').disabled = busy
    $('carPrev').disabled = $('carNext').disabled = busy
  }
  function browse(step) {
    if (pending) return
    view = carIds[(carIds.indexOf(view) + step + carIds.length) % carIds.length]
    // Browsing an owned car takes it to the next race.
    if (owns(view) && save.car !== view) {
      save.car = view
      write()
    }
    choice = entry().build[tab]
    $('statusText').textContent = owns(view)
      ? cars[view].name + ' selected for racing.'
      : cars[view].name + ': preview and test fit parts for free.'
    show()
  }
  function buyCar() {
    const car = cars[view]
    if (owns(view) || save.credits < car.price) return
    save.cars[view] = fresh()
    save.garage = carIds.filter((id) => id === view || owns(id))
    save.car = view
    pay(-car.price)
    choice = entry().build[tab]
    $('statusText').textContent = car.name + ' bought. It is your race car.'
    show()
  }
  function fit(demo) {
    if (pending) return
    if (!demo && !owns(view)) return buyCar()
    const current = entry().build[tab]
    const cost =
      demo || label(choice) === 'OWNED' ? 0 : catalog()[tab][choice][1]
    if (!demo && (cost > save.credits || current === choice)) return
    const event = {
      tab,
      before: stats(view, entry().build),
      after: selection(),
      oldName: catalog()[tab][current][0],
      name: catalog()[tab][choice][0],
      cost,
      demo,
    }
    // Save once at confirmation. Skipping, leaving and replaying are visual only.
    if (!demo) {
      if (cost) entry().owned.push(tab + choice)
      entry().build[tab] = choice
      pay(-cost)
    }
    if (!install) {
      show()
      return
    }
    pending = event
    lock(true)
    install(event, () => {
      if (pending !== event) return
      pending = null
      lock(false)
      show(false)
    })
  }
  $('buy').onclick = () => fit(false)
  $('demo').onclick = () => fit(true)
  $('carPrev').onclick = () => browse(-1)
  $('carNext').onclick = () => browse(1)
  balance()
  apply(race())
  return {
    pay,
    open() {
      view = save.car
      choice = entry().build[tab]
      show()
    },
    close() {
      pending = null
      lock(false)
      view = save.car
      apply(race())
    },
    reset() {
      earned = 0
      balance()
    },
    get earned() {
      return earned
    },
    get car() {
      return cars[save.car]
    },
  }
}
