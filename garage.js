import { cars, carIds, categories, stats, rate } from './cars.js?v=11'
import { cr, fresh, decodeSave, quote, tracked } from './economy.js?v=11'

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
  ['speed', 'BOOST MAX', (m) => Math.round(m.top) + ' KM/H'],
  ['launch', '0–100', (m) => m.launch.toFixed(2) + ' S'],
  ['handling', 'SWERVE', (m) => m.swerve.toFixed(2) + ' M'],
  ['braking', '100–0', (m) => m.stop.toFixed(1) + ' M'],
  ['nitro', 'NITRO', (m) => m.boost.toFixed(1) + ' S'],
]
export function garageUI($, apply, install) {
  const key = 'redlineGarage1'
  let save = decodeSave(null),
    raw = null,
    volatile = false,
    opened = false
  function read() {
    if (volatile) return false
    try {
      const next = localStorage.getItem(key)
      if (next === raw) return false
      save = decodeSave(JSON.parse(next))
      raw = next
      return true
    } catch {
      // Keep the active wallet if storage is unavailable or corrupt.
      volatile = true
      return false
    }
  }
  read()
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
  const order = () => quote(save, view, tab, choice)
  function pinned() {
    const p = save.target
    return (
      p?.id === view &&
      (p.index === 0 ? !owns(view) : p.category === tab && p.index === choice)
    )
  }
  function balance() {
    $('wallet').textContent = cr(save.credits)
    $('cash').textContent =
      cr(save.credits) + (volatile ? ' • SESSION ONLY' : '')
    $('earned').textContent = '+' + cr(earned)
    const target = tracked(save)
    $('savings').hidden = $('payoutTarget').hidden = !target
    if (target) {
      const gap = target.shortfall
        ? cr(target.shortfall) + ' TO GO'
        : 'READY TO BUY'
      $('pinName').textContent = target.title
      $('pinGap').textContent = gap
      $('pinBar').style?.setProperty?.(
        '--progress',
        Math.min(100, (100 * save.credits) / target.cost) + '%',
      )
      $('savings').className = target.enabled ? 'ready' : ''
      $('payoutTarget').textContent = target.title + '  /  ' + gap + '  ›'
    }
  }
  function write() {
    if (save.target && !tracked(save)) delete save.target
    if (!volatile) {
      try {
        const next = JSON.stringify({
          ...save,
          owned: save.cars.m4.owned,
          build: save.cars.m4.build,
        })
        localStorage.setItem(key, next)
        raw = next
      } catch {
        volatile = true
      }
    }
    balance()
  }
  function sync() {
    if (pending || !read()) return false
    balance()
    if (opened) show()
    return true
  }
  globalThis.addEventListener?.('storage', (e) => {
    if (!e.key || e.key === key) sync()
  })
  for (const type of ['pageshow', 'focus'])
    globalThis.addEventListener?.(type, sync)
  function pay(n) {
    if (!Number.isSafeInteger(n) || n <= 0) return
    const changed = read()
    if (!Number.isSafeInteger(save.credits + n)) return
    save.credits += n
    earned += n
    write()
    if (opened && !pending) {
      if (changed) show()
      else checkout()
    }
  }
  function label(i) {
    const q = quote(save, view, tab, i)
    if (q.vehicle) return i === 0 ? 'STOCK' : cr(q.price)
    return q.fitted ? 'FITTED' : q.owned ? 'OWNED' : cr(q.price)
  }
  function checkout() {
    const q = order()
    $('pin').hidden = !q.cost
    $('pin').textContent = pinned()
      ? '★ PINNED'
      : q.vehicle
        ? '☆ PIN ' + cars[view].badge
        : '☆ PIN'
    $('pin').setAttribute?.('aria-pressed', String(pinned()))
    $('pin').title =
      (pinned() ? 'Stop tracking ' : 'Track ') + q.name + ' on the race HUD'
    $('purchaseKind').textContent = q.vehicle
      ? cars[view].badge + ' • STOCK CAR  ' + cr(q.cost)
      : q.fitted
        ? 'CURRENT SETUP'
        : q.owned
          ? 'OWNED PART'
          : 'PART  ' + cr(q.cost)
    $('receipt').textContent = volatile
      ? 'Session only'
      : q.shortfall || q.fitted
        ? 'Wallet  ' + cr(save.credits)
        : 'After  ' + cr(q.after)
    $('buy').disabled = !q.enabled
    $('buy').textContent = q.fitted
      ? 'EQUIPPED'
      : q.shortfall
        ? 'NEED ' + q.shortfall.toLocaleString('en-US') + ' MORE CR'
        : q.vehicle
          ? 'BUY ' + cars[view].badge + '  /  ' + cr(q.cost)
          : q.owned
            ? 'EQUIP FREE'
            : 'BUY & EQUIP  /  ' + cr(q.cost)
  }
  const selection = () => stats(view, { ...entry().build, [tab]: choice })
  function meters(a, b) {
    const change = b.pi - a.pi
    let html =
      '<div class="rating">PERFORMANCE <b class="grade ' +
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
        (figure(a.measured) !== figure(b.measured)
          ? '<s>' + figure(a.measured).split(' ')[0] + '</s> '
          : '') +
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
    const current = rate(stats(view, entry().build))
    $('carClass').textContent = current.grade
    $('carClass').className = 'grade ' + $('carClass').textContent
    $('carPrev').disabled = $('carNext').disabled = !!pending
    $('stats').innerHTML = meters(
      current,
      entry().build[tab] === choice ? current : rate(preview),
    )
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
        compare(false)
        tab = k
        choice = entry().build[k]
        show()
      }
      $('tabs').append(b)
    }
    $('choices').className =
      tab === 'Paint' ? 'swatches' : catalog()[tab].length > 3 ? 'many' : ''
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
    const [name, , desc] = catalog()[tab][choice]
    $('partName').textContent = name
    $('partType').textContent = tab === 'Body' ? 'Body kit' : tab
    $('condition').textContent = !own
      ? 'CAR PREVIEW'
      : order().fitted
        ? 'FITTED'
        : 'PREVIEW'
    $('spec').textContent = own
      ? desc
      : choice
        ? 'Test fit only. The stock car comes without this upgrade.'
        : car.blurb
    checkout()
  }
  function lock(busy) {
    for (const id of ['tabs', 'choices'])
      for (const b of $(id).children) b.disabled = busy
    $('actions').hidden = busy
    $('skip').hidden = !busy
    $('account').hidden = busy
    $('pin').disabled = $('compare').disabled = busy
    $('overview').disabled = busy
    $('carPrev').disabled = $('carNext').disabled = busy
  }
  function browse(step) {
    if (pending) return
    sync()
    compare(false)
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
  function buyCar(q) {
    const car = cars[view]
    save.cars[view] = fresh()
    save.garage = carIds.filter((id) => id === view || owns(id))
    save.car = view
    save.credits = q.after
    write()
    choice = entry().build[tab]
    compare(false)
    show()
    $('statusText').textContent = car.name + ' bought. It is your race car.'
  }
  function fit(demo) {
    if (!opened || pending) return
    const displayed = order()
    // Recheck storage in case a second tab committed before its storage
    // event reached us. Never substitute a different purchase on click.
    const changed = sync()
    const q = order()
    if (!demo) {
      if (
        changed &&
        (q.vehicle !== displayed.vehicle || q.cost !== displayed.cost)
      ) {
        $('statusText').textContent = 'Garage updated. Review your selection.'
        return
      }
      if (!q.enabled) return
      if (q.vehicle) return buyCar(q)
    }
    const current = entry().build[tab]
    const cost = demo ? 0 : q.cost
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
      save.car = view
      save.credits = q.after
      write()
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
      if (!sync()) show(false)
    })
  }
  function compare(open) {
    $('detail').scrollTop = 0
    $('detail').className = open ? 'comparing' : ''
    $('compare').setAttribute?.('aria-expanded', String(open))
    $('compare').textContent = open ? 'PARTS' : 'STATS'
  }
  $('pin').onclick = () => {
    if (!opened || pending) return
    const before = order()
    sync()
    const current = order()
    if (!current.cost || current.vehicle !== before.vehicle) return
    if (pinned()) delete save.target
    else
      save.target = current.vehicle
        ? { id: view, category: 'Engine', index: 0 }
        : { id: view, category: tab, index: choice }
    write()
    checkout()
    $('statusText').textContent = pinned()
      ? current.name + ' will be tracked during the race.'
      : 'Tracking stopped.'
  }
  $('compare').onclick = () => compare($('detail').className !== 'comparing')
  $('buy').onclick = () => fit(false)
  $('demo').onclick = () => fit(true)
  $('carPrev').onclick = () => browse(-1)
  $('carNext').onclick = () => browse(1)
  balance()
  apply(race())
  return {
    pay,
    sync,
    open(jump = false) {
      sync()
      opened = true
      compare(false)
      const target = jump && tracked(save)
      view = target ? target.id : save.car
      if (target) tab = target.category
      choice = target ? target.index : entry().build[tab]
      show()
    },
    close() {
      opened = false
      pending = null
      sync()
      lock(false)
      view = save.car
      apply(race())
    },
    reset() {
      earned = 0
      sync()
      apply(race())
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
