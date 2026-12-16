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
export function garageUI($, apply) {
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
    earned = 0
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
  function show() {
    let preview = stats({ ...save.build, [tab]: choice })
    apply(preview, tab)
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
      b.className = k === tab ? 'active' : ''
      b.onclick = () => {
        tab = k
        choice = save.build[k]
        show()
      }
      $('tabs').append(b)
    }
    catalog[tab].forEach(([name, cost, desc, color], i) => {
      let b = document.createElement('button')
      b.className = i === choice ? 'selected' : ''
      b.innerHTML =
        (color
          ? '<i style="background:#' + color.toString(16) + '"></i>'
          : '') +
        name +
        '<span>' +
        label(i) +
        '</span>'
      b.onclick = () => {
        choice = i
        show()
      }
      $('choices').append(b)
    })
    let [, price, desc] = catalog[tab][choice],
      owned = label(choice) === 'OWNED',
      fitted = choice === save.build[tab]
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
  $('buy').onclick = () => {
    let cost = label(choice) === 'OWNED' ? 0 : catalog[tab][choice][1]
    if (cost > save.credits || save.build[tab] === choice) return
    if (cost) save.owned.push(tab + choice)
    save.build[tab] = choice
    pay(-cost)
    show()
  }
  balance()
  apply(stats(save.build))
  return {
    pay,
    open() {
      choice = save.build[tab]
      show()
    },
    close() {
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
