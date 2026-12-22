import { fade } from './cycle.js'

// Display-space palette. Columns run from zenith through the horizon, then
// the three ridges. The first and last keys match at midnight.
const palettes = [
  [0, '060721 101442 252564 565190 9a77a7 3b3569 282555 12162f'],
  [4.15, '080824 131743 2b2c65 715599 c785ac 514078 352957 191c3b'],
  [5.45, '241447 423477 a9589c ff9581 ffc583 a05483 763e75 392650'],
  [6.35, '253972 6357ae d888ab ffbc87 fff1bc c5809a 8f5988 463160'],
  [8.5, '0b3c85 2277bd 6db5e0 c8e7ee fffae1 96b4cb 648cb3 385382'],
  [12, '052b71 1263b5 54b0e5 b3e6fc fbf6db 86aed6 5b84b1 315280'],
  [15.6, '132976 316ab8 73afde eac5cf ffdeaf 9fa5ca 656fa3 404a78'],
  [17, '221548 5a3b90 d16e98 ffa26e ffe9a3 cc7890 934f84 4b3369'],
  [18.25, '100e35 402270 b73578 ff7354 ffd793 e67477 a94874 54275d'],
  [19.1, '0d0b2e 33185c 922669 f04462 ffa567 b34b70 6e3167 361947'],
  [20.25, '0b0927 191441 382469 784786 c16a89 623d7e 382561 191839'],
  [22, '060721 101442 252564 565190 9a77a7 3b3569 282555 12162f'],
  [24, '060721 101442 252564 565190 9a77a7 3b3569 282555 12162f'],
].map(([at, colors]) => [at, colors.split(' ').map((c) => parseInt(c, 16))])
function palette(hour) {
  let i = 1
  while (hour > palettes[i][0]) i++
  const [t, a] = palettes[i - 1],
    [u, b] = palettes[i]
  const k = (hour - t) / (u - t)
  return a.map(
    (v, j) =>
      '#' +
      [16, 8, 0]
        .map((s) => {
          const q = (v >> s) & 255,
            r = (b[j] >> s) & 255
          return Math.round(q + (r - q) * k)
            .toString(16)
            .padStart(2, '0')
        })
        .join(''),
  )
}
export function makeSky(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false })
  let w, h, last
  function resize(width, height, quality = 1) {
    const scale =
      Math.min(1.45, devicePixelRatio, 2000 / width, 1800 / height) * quality
    w = canvas.width = Math.round(width * scale)
    h = canvas.height = Math.round(height * scale)
    last = null
  }
  function glow(x, y, r, color) {
    const light = ctx.createRadialGradient(x, y, 0, x, y, r)
    light.addColorStop(0, color + 'ea')
    light.addColorStop(0.39, color + '57')
    light.addColorStop(1, color + '00')
    ctx.fillStyle = light
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r)
  }
  function disc(x, y, r, color) {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  function shape(c, points) {
    ctx.fillStyle = c
    ctx.beginPath()
    for (const [a, b] of points) ctx.lineTo(a, b)
    ctx.closePath()
    ctx.fill()
  }
  function sun(hour, day) {
    if (hour < 4.95 || hour > 19.93) return
    const travel = (hour - 12.2) / 6.8
    const x = w * (0.5 + 0.15 * Math.sin(travel * Math.PI))
    const y = h * (0.067 + 0.352 * travel * travel)
    const r = Math.min(w * 0.209, h * (0.11 - 0.071 * day))
    const exposure = fade(4.95, 5.72, hour) * (1 - fade(19.12, 19.93, hour))
    ctx.globalAlpha = exposure * (1 - day)
    glow(x, y, r * 3.9, '#ff7337')
    ctx.globalAlpha = exposure * day
    glow(x, y, r * 5.9, '#ffe9b9')
    ctx.globalAlpha = exposure
    glow(x, y, r * 1.68, '#ffeba0')
    ctx.save()
    ctx.beginPath()
    ctx.arc(x, y, r, 0, 2 * Math.PI)
    ctx.clip()
    const grad = ctx.createLinearGradient(x, y - r, x, y + r)
    grad.addColorStop(0, '#ffffff')
    grad.addColorStop(0.48, '#fffbc1')
    grad.addColorStop(1, '#ff8261')
    ctx.fillStyle = grad
    ctx.fillRect(x - r, y - r, 2 * r, (0.82 + day * 1.18) * r)
    for (let i = 0; i < 11; i++)
      ctx.fillRect(
        x - r,
        y + r * (i * 0.115 - 0.18),
        2 * r,
        r * (0.105 - i * 0.007),
      )
    ctx.restore()
    ctx.globalAlpha = 1
  }
  function moon(hour, night) {
    if (night <= 0) return
    const age = (hour > 12 ? hour - 24 : hour) / 5.95
    const x = w * (0.53 - 0.16 * age),
      y = h * (0.197 + age * age * 0.26),
      r = Math.min(w * 0.103, h * 0.052)
    ctx.globalAlpha = night
    glow(x, y, 5.9 * r, '#485efd')
    glow(x, y, 2.1 * r, '#85ccff')
    disc(x, y, r, '#edfbff')
    for (const [a, b, q] of [
      [-0.46, -0.16, 0.36],
      [-0.2, -0.54, 0.18],
      [0.27, 0.31, 0.24],
      [0.52, 0.06, 0.15],
      [-0.34, 0.6, 0.136],
      [0.12, -0.11, 0.07],
    ])
      disc(x + a * r, y + b * r, q * r, '#82b6e738')
    ctx.globalAlpha = 1
  }
  function mountain(cx, cy, width, depth, p, night, rnd) {
    const point = (x, y) => [cx + x * width, cy + y * depth]
    const edge = (f) =>
      0.04 + 0.95 * Math.pow(Math.max(0, (Math.abs(f) - 0.066) / 0.934), 0.69)
    const ridge = []
    for (let i = -80; i <= 80; i++) {
      const f = i / 80
      ridge.push(point(f, edge(f) + rnd() * 0.024))
    }
    const rock = ctx.createLinearGradient(cx, cy, cx, cy + depth)
    rock.addColorStop(0, p[6])
    rock.addColorStop(0.72, p[5])
    rock.addColorStop(1, p[4])
    shape(rock, ridge)
    // Snow follows the ridgeline, broken up by rock ribs and long gullies.
    ctx.globalAlpha = 0.89 - 0.54 * night
    const snow = ridge.slice(55, 106)
    for (let i = 25; i >= -25; i--) {
      const f = i / 80
      snow.push(
        point(f, Math.max(edge(f), 0.245 + rnd() * 0.165 + Math.abs(f) * 0.25)),
      )
    }
    shape('#fff5e7', snow)
    for (let i = -12; i < 13; i++) {
      const f = i / 51,
        light = i < 1,
        top = edge(f)
      const a = 0.37 + rnd() * 0.33,
        b = f * (1.2 + rnd() * 0.54)
      const shoulder = point(f * 0.83, top + 0.01)
      shape(light ? p[6] + '80' : p[6] + 'ad', [
        shoulder,
        point(b - 0.062, a),
        point(b, 0.32 + rnd() * 0.12),
        point(b + 0.041, a + 0.06),
      ])
      shape(light ? '#fff2da88' : '#ddd9ff80', [
        shoulder,
        point(b - 0.016, a),
        point(b - 0.008, a * 0.71),
      ])
    }
    ctx.globalAlpha = 1
  }
  // Small canvas balloons beyond the suspension cables, lit along one side.
  function aerostat(x, y, r, accent) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(r, r)
    const form = new Path2D(
      'M -0.17 1.17 C -0.33 0.93 -1 0.47 -1 -0.18 C -1 -1.49 1 -1.49 1 -0.18 C 1 0.47 0.33 0.93 0.17 1.17 Z',
    )
    ctx.fillStyle = accent
    ctx.fill(form)
    ctx.save()
    ctx.clip(form)
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath()
      ctx.moveTo(0, -1.2)
      ctx.bezierCurveTo(i * 1.42 - 0.23, -1, i * 1.21 - 0.3, 0.11, 0, 1.53)
      ctx.bezierCurveTo(i * 1.21 + 0.3, 0.11, i * 1.42 + 0.23, -1, 0, -1.2)
      ctx.fillStyle = '#fff3c9'
      ctx.fill()
    }
    ctx.fillStyle = '#2a1943'
    ctx.fillRect(-1, -0.03, 2, 0.21)
    const shade = ctx.createLinearGradient(-0.9, 0, 0.91, 0)
    for (const [k, c] of [
      [0, '#211336bd'],
      [0.55, '#43103a30'],
      [0.82, '#ffffab6c'],
      [1, '#ffa358ba'],
    ])
      shade.addColorStop(k, c)
    ctx.fillStyle = shade
    ctx.fillRect(-1, -1.3, 2, 2.7)
    ctx.restore()
    ctx.fillStyle = '#341436'
    ctx.fillRect(-0.145, 1.28, 0.29, 0.19)
    ctx.restore()
  }
  function update({ hour, day, night }, distance, menu) {
    const key = menu ? -1 : Math.floor(hour * 30)
    if (last === key) return
    last = key
    const p = palette(hour)
    // Separate repeatable noise streams keep the sky independent of traffic
    // and prevent stars, clouds and rock faces from jumping on a resize.
    let seed = 321
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    let grad = ctx.createLinearGradient(0, 0, 0, h * 0.484)
    ;[0, 0.25, 0.55, 0.79, 1].forEach((k, i) => grad.addColorStop(k, p[i]))
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#f2faff'
    const stars = Math.max(night, menu ? 0.66 : 0)
    if (stars > 0)
      for (let i = 0; i < 400; i++) {
        ctx.globalAlpha = stars * (0.22 + rnd() * 0.76)
        const size = rnd() ** 4 * 2 + 0.7
        ctx.fillRect(rnd() * w, rnd() * h * 0.38, size, size)
      }
    ctx.globalAlpha = 1
    moon(hour, night)
    sun(hour, day)
    seed = 65
    const shift = distance * 0.000026
    for (let i = 0; i < 41; i++) {
      const cx = w * (((rnd() * 1.6 + shift) % 1.6) - 0.3)
      const cy = (0.081 + rnd() * 0.311) * h
      const span = w * (0.035 + 0.154 * rnd()),
        height = (0.002 + 0.017 * rnd()) * h
      const base = []
      for (let k = -12; k <= 12; k++) {
        const t = k / 12
        base.push([
          cx + t * span,
          cy -
            height *
              (0.68 + 0.3 * Math.sin(t * 10) + 0.4 * rnd()) *
              (1 - t * t) +
            t * h * 0.004,
        ])
      }
      ctx.globalAlpha = (0.14 + 0.25 * rnd()) * (1 - night * 0.67)
      shape(p[4], base)
      shape(
        p[3],
        base.map(([x, y]) => [x, y + height * 0.31]),
      )
    }
    ctx.globalAlpha = 1
    const vista = fade(1620, 2060, distance) * (1 - fade(2940, 3220, distance))
    const summitX = (0.66 - shift * 0.85) * w
    mountain(
      summitX,
      h * (0.311 - 0.047 * vista),
      Math.min(h * 0.68, w * 0.68),
      h * (0.178 + 0.047 * vista),
      p,
      night,
      rnd,
    )
    for (let j = 0; j < 3; j++) {
      const r = [[0, h]]
      for (let i = 0; i <= 192; i++) {
        const t = i / 192,
          spread = Math.min(1, Math.abs(t - 0.48) * 3.46)
        const f = t * 32 + j * 4 + shift * (10 + j * 8)
        const peak =
          0.076 +
          0.034 * Math.sin(f) +
          0.025 * Math.cos(f * 2.46) +
          0.02 * rnd()
        r.push([t * w, h * (0.438 + j * 0.033 - peak * spread)])
      }
      r.push([w, h])
      shape(p[5 + j], r)
    }
    if (vista > 0) {
      ctx.globalAlpha = vista
      const t = (distance - 2000) / 1000
      const r = Math.min(w * 0.06, h * 0.038)
      aerostat(
        w * (0.302 - 0.102 * t),
        h * (0.261 - 0.077 * t),
        r * (0.68 + 0.41 * t),
        '#fd425a',
      )
      aerostat(
        w * (0.362 - 0.072 * t),
        h * (0.282 - 0.052 * t),
        r * 0.51,
        '#702eb6',
      )
      aerostat(
        w * (0.691 + 0.141 * t),
        h * (0.245 + 0.031 * t),
        r * 0.48,
        '#0bafd4',
      )
      ctx.globalAlpha = 1
    }
  }
  return { resize, update }
}
