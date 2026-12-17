const catalog = {
  Engine: [
    [
      'Factory',
      0,
      'Balanced factory tune. Choose one induction setup at a time.',
    ],
    [
      'Twin turbo',
      4600,
      'Big top-end power above 108 km/h. Adds 36 km/h to your nitro top speed.',
    ],
    [
      'Supercharger',
      3800,
      'Instant torque for launches and crash recovery. Adds 14 km/h to your nitro top speed.',
    ],
  ],
  Stance: [
    ['Standard', 0, 'Factory ride height and steering response.'],
    [
      'Sport drop',
      1600,
      'Lowered 8 cm. Faster steering response for tight gaps.',
    ],
    [
      'Rally lift',
      1400,
      'Raised 12 cm. Softer steering and less speed loss along the guardrails.',
    ],
  ],
  Nitro: [
    ['Street', 0, '3.4 seconds of continuous boost on a full tank.'],
    [
      'Race tank',
      2300,
      '5 seconds of boost. Close passes refill 35% of the tank.',
    ],
    [
      'Overdrive',
      5400,
      '6.7 seconds of boost, stronger acceleration and 18 km/h more top speed.',
    ],
  ],
  Aero: [
    ['Lip spoiler', 0, 'Factory trunk lip.'],
    [
      'GT wing',
      1900,
      'A high carbon wing with sharper steering at highway speeds.',
    ],
  ],
  Rims: [
    ['Factory split', 0, 'Machined split spokes with graphite pockets.'],
    [
      'Forged bronze',
      1200,
      'Six broad bronze spokes with recessed channels. Cosmetic only.',
    ],
    [
      'Polar turbine',
      1600,
      'Pearl white aero ring and swept blades with a red pinstripe. Cosmetic only.',
    ],
  ],
  Paint: [
    ['Solar gold', 0, 'Factory finish.', 0xffb509],
    ['Velocity red', 600, 'Candy red finish.', 0xf32638],
    ['Glacier blue', 600, 'Ice blue finish.', 0x39bfff],
    ['Ultraviolet', 600, 'Electric violet finish.', 0x913aff],
    ['Alpine white', 600, 'Pearl white finish.', 0xeeeeff],
  ],
}
const icons = {
  Engine:
    'M3 8h4l2-3h7l2 3v2h2V8h2v10h-2v-2h-2v3H8l-3-3H3zM11 2h4m-2 0v3M1 10v5m8-3h5',
  Stance:
    'M6 3h12M6 21h12M12 3v3m0 12v3M7 7l10-2M7 11l10-2M7 15l10-2M7 19l10-2',
  Nitro: 'M10 2h4m-2 0v3M7 21V9a5 4 0 0 1 10 0v12zM13 9l-3 5h4l-2 4',
  Aero: 'M2 5l2 4h16l2-4M4 7h16M9 9l-2 8m8-8 2 8M3 18h18',
  Rims: 'M22 12a10 10 0 1 0-20 0 10 10 0 1 0 20 0M12 10V3m2 8 7-2m-8 5 5 6m-7-6-5 6m4-9L3 9m11 3a2 2 0 1 0-4 0 2 2 0 1 0 4 0',
  Paint: 'M7 22V10h10v12zM8 10l2-4h4l2 4M12 6V3h3M18 3l3-1m-3 4 3 1M7 14h10',
}
export function garageUI($, apply, install) {
  const key = 'redlineGarage1',
    save = {
      credits: 0,
      owned: [],
      build: Object.fromEntries(Object.keys(catalog).map((k) => [k, 0])),
    }
  try {
    const record = JSON.parse(localStorage.getItem(key))
    if (record) {
      if (Number.isFinite(record.credits)) save.credits = record.credits
      if (Array.isArray(record.owned)) save.owned = record.owned
      // Keep the fitted parts from older saves as new categories are added.
      for (const category in catalog) {
        const item = record.build?.[category]
        if (Number.isInteger(item) && catalog[category][item])
          save.build[category] = item
      }
    }
  } catch {}
  let tab = 'Engine',
    choice = 0,
    earned = 0,
    pending = null
  const stats = (b) => ({
    top: 81 + [0, 10, 4][b.Engine] + (b.Nitro === 2 ? 5 : 0),
    height: [0, -0.08, 0.12][b.Stance],
    paint: catalog.Paint[b.Paint][3],
    ...b,
  })
  function balance() {
    $('cash').textContent = $('wallet').textContent =
      save.credits.toLocaleString() + ' CR'
    $('earned').textContent = '+' + earned.toLocaleString() + ' CR'
  }
  function pay(n) {
    save.credits += n
    earned += Math.max(0, n)
    balance()
    try {
      localStorage.setItem(key, JSON.stringify(save))
    } catch {
      $('cash').textContent += ' • SESSION ONLY'
    }
  }
  function label(i) {
    return save.build[tab] === i
      ? 'FITTED'
      : !i || save.owned.includes(tab + i)
        ? 'OWNED'
        : catalog[tab][i][1].toLocaleString() + ' CR'
  }
  const selection = () => stats({ ...save.build, [tab]: choice })
  function show(refocus = true) {
    const preview = selection()
    if (refocus) apply(preview, tab)
    $('stats').textContent =
      Math.round(preview.top * 3.6) +
      ' KM/H BOOST   /   ' +
      (preview.height > 0 ? '+' : '') +
      Math.round(preview.height * 100) +
      ' CM HEIGHT'
    $('tabs').replaceChildren()
    $('choices').replaceChildren()
    for (let k in catalog) {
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
        choice = save.build[k]
        show()
      }
      $('tabs').append(b)
    }
    $('choices').className = tab === 'Paint' ? 'swatches' : ''
    catalog[tab].forEach(([name, , , color], i) => {
      const b = document.createElement('button')
      b.className = i === choice ? 'selected' : ''
      b.title = name + ' · ' + label(i)
      b.setAttribute?.('aria-pressed', String(i === choice))
      b.setAttribute?.('aria-label', b.title)
      b.innerHTML =
        (color
          ? '<i style="background:#' + color.toString(16) + '"></i>'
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
    const [name, price, desc] = catalog[tab][choice],
      owned = label(choice) === 'OWNED',
      fitted = choice === save.build[tab]
    $('partName').textContent = name
    $('partType').textContent = tab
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
  }
  function fit(demo) {
    if (pending) return
    const current = save.build[tab]
    const cost = demo || label(choice) === 'OWNED' ? 0 : catalog[tab][choice][1]
    if (!demo && (cost > save.credits || current === choice)) return
    const event = {
      tab,
      before: stats(save.build),
      after: selection(),
      oldName: catalog[tab][current][0],
      name: catalog[tab][choice][0],
      cost,
      demo,
    }
    // Save once at confirmation. Skipping, leaving and replaying are visual only.
    if (!demo) {
      if (cost) save.owned.push(tab + choice)
      save.build[tab] = choice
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
  balance()
  apply(stats(save.build))
  return {
    pay,
    open() {
      choice = save.build[tab]
      show()
    },
    close() {
      pending = null
      lock(false)
      apply(stats(save.build))
    },
    reset() {
      earned = 0
      balance()
    },
    get earned() {
      return earned
    },
  }
}
