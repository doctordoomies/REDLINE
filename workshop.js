import * as T from './three.js'
import { makeHardware } from './hardware.js?v=12'
import { fitFrame } from './fit.js?v=10'

// Local focal point, yaw, pitch and minimum width and height in metres.
// The camera frames the space left over by the controls in both orientations.
const shots = {
  Car: [0, 0.68, 0, -0.86, 0.26, 6.31, 3.06],
  Engine: [0, 1.015, -1.74, -2.87, 0.686, 2.48, 1.98],
  Stance: [1.15, 0.56, -1.48, -1.23, 0.17, 1.83, 1.46],
  Nitro: [0, 1.025, 2, -0.18, 0.76, 2.34, 1.79],
  Aero: [0, 1.25, 2, -0.46, 0.33, 2.97, 1.76],
  Rims: [1.2, 0.41, -1.48, -0.94, 0.16, 1.75, 1.34],
  Paint: [0, 0.72, 0, -1.16, 0.24, 6.45, 3.2],
  Body: [0, 0.61, -0.15, -2.37, 0.35, 6.5, 3.25],
  Tires: [1.3, 0.4, -1.48, -1.05, 0.14, 1.9, 1.4],
  Brakes: [1.0, 0.42, -1.48, -1.2, 0.14, 1.75, 1.3],
}
const clamp = (n) => Math.max(0, Math.min(1, n))
const ease = (t) => t * t * (3 - 2 * t)
const settle = (a, b, s) => (Math.abs(b - a) < 0.0005 ? b : a + (b - a) * s)
const closed = {
  Engine: 0,
  Stance: 0,
  Nitro: 0,
  Aero: 0,
  Body: 0,
  Tires: 0,
  Brakes: 0,
  Rims: 0,
  Paint: 0,
}
// Builds carry each part's visual look; plain slot indices also work.
const looks = (build) => build.looks ?? build
const wheelTabs = ['Stance', 'Rims', 'Tires', 'Brakes']

// Reuse the same guide rails across all exploded views.
function guides() {
  const group = new T.Group(),
    geo = new T.BufferGeometry()
  const position = new T.BufferAttribute(new Float32Array(24 * 2 * 3), 3)
  geo.setAttribute('position', position)
  const lines = new T.LineSegments(
    geo,
    new T.LineBasicMaterial({
      color: 0x94ffff,
      transparent: true,
      opacity: 0.66,
      depthWrite: false,
    }),
  )
  const dots = new T.Points(
    geo,
    new T.PointsMaterial({ color: 0xbfffff, size: 4, sizeAttenuation: false }),
  )
  lines.frustumCulled = dots.frustumCulled = false
  group.add(lines, dots)
  let n = 0
  return {
    group,
    line(x, y, z, X, Y, Z) {
      position.setXYZ(n++, x, y, z)
      position.setXYZ(n++, X, Y, Z)
    },
    flush() {
      group.visible = n > 0
      geo.setDrawRange(0, n)
      if (n) position.needsUpdate = true
      n = 0
    },
  }
}

export function createWorkshop(coupe, parts, lens, $, motion, cue) {
  const { car, body, hood, deck, wing, lip, duck, foil, paint, wheels } = coupe
  const front = wheels.find((w) => w.side === 1 && w.z < 0)
  const view = shots.Car.slice(),
    reveal = { ...closed },
    rails = guides()
  const glow = new T.PointLight(0x56eeff, 0, 2.6, 1.5)
  const ui = $('garage'),
    anchor = new T.Vector3()
  let hardware,
    tab,
    preview,
    job,
    active,
    full,
    spread,
    previewTime,
    focusTime,
    swipe,
    rotation,
    elapsed,
    layout,
    drag,
    pauseOrbit
  function apply(build) {
    if (active === build) return
    coupe.apply(build)
    hardware?.fit(build.model ?? 'coupe')
    active = build
  }
  function focus(overview) {
    if (overview !== full) focusTime = 0
    full = overview
    drag = null
    rotation = 0
    pauseOrbit = 1.25
    $('overview').textContent = full ? 'INSPECT PART' : 'VIEW CAR'
    $('overview').setAttribute('aria-pressed', String(full))
  }
  $('overview').onclick = () => {
    if (!job) focus(!full)
  }
  $('skip').onclick = () => {
    if (job) job.skip = true
  }
  function open() {
    if (!hardware) hardware = makeHardware(parts)
    body.add(hardware.root, glow, rails.group)
    hood.skin.add(hardware.braces)
    Object.assign(reveal, closed)
    Object.assign(view, shots.Car)
    job = active = layout = drag = preview = null
    elapsed = 0
    ui.classList.remove('installing', 'confirmed')
    $('operation').hidden = true
  }
  function select(build, category) {
    if (job) return
    if (!preview || category !== tab) focusTime = 0
    const from = preview?.paint
    previewTime = category === tab && preview && !full ? 0 : 1
    tab = category
    preview = build
    focus(false)
    apply(build)
    swipe = 1
    if (
      tab === 'Paint' &&
      from !== undefined &&
      from !== build.paint &&
      !motion.matches
    ) {
      paint.prior.value.setHex(from)
      swipe = 0
    }
    spread = 1
    $('statusText').textContent = ''
  }
  function install(event, finish) {
    if (job) return
    focus(false)
    job = { event, finish, time: 0, stage: '', skip: false }
    paint.prior.value.setHex(event.before.paint)
    ui.classList.add('installing')
    $('operation').hidden = false
    $('stepLabel').textContent = event.demo
      ? 'TEST FIT  /  FREE'
      : event.cost
        ? '−' + event.cost.toLocaleString('en-US') + ' CR'
        : 'OWNED  /  FREE'
    $('meter').style.transform = 'scaleX(0)'
    $('condition').textContent = event.demo ? 'TEST FIT' : 'INSTALLING'
    $('phase').textContent = ''
    $('partName').textContent = event.name
    cue(240, 580, 0.12, 0.055)
  }
  function signal(frame) {
    if (job.stage !== frame.stage) {
      job.stage = frame.stage
      $('phase').textContent = frame.stage
      if (frame.locked) {
        ui.classList.add('confirmed')
        $('condition').textContent = job.event.demo ? 'TEST FIT' : 'FITTED'
        cue(168, 42, 0.24, 0.16)
        cue(554, 1108, 0.46, 0.062)
        cue(830, 1660, 0.44, 0.036)
      } else if (frame.direction < 0) cue(320, 66, 0.4, 0.08)
      else cue(415, 103, 0.125, 0.07)
    }
    $('meter').style.transform = 'scaleX(' + frame.progress + ')'
  }
  function complete() {
    const { event, finish } = job
    job = null
    spread = 0
    swipe = 1
    ui.classList.remove('installing', 'confirmed')
    $('operation').hidden = true
    $('statusText').textContent = event.demo
      ? 'Test fit complete. No credits spent.'
      : event.name + ' equipped.'
    finish()
  }
  function measure(w, h) {
    const rect = $('parts').getBoundingClientRect()
    const portrait = rect.width > w * 0.62
    const left = portrait ? 0 : rect.right,
      top = $('rail').getBoundingClientRect().bottom
    const bottom = portrait ? rect.top : h
    const x = (left + w) / 2,
      y = (top + bottom) / 2
    layout = {
      w,
      h,
      width: (w - left) * 0.96,
      height: Math.max(90, bottom - top - (h < 540 ? 46 : 82)),
    }
    ui.style.setProperty('--cx', x + 'px')
    ui.style.setProperty('--floor', h - bottom + 'px')
    lens.setViewOffset(w, h, w / 2 - x, h / 2 - y, w, h)
  }
  function frameView(dt, w, h, fast) {
    if (!layout || layout.w !== w || layout.h !== h) measure(w, h)
    const target = shots[full ? 'Car' : tab]
    const factor = fast ? 1 : 1 - Math.exp(-6 * dt)
    pauseOrbit -= dt
    if (full && !fast && !drag && pauseOrbit < 0) rotation -= dt * 0.19
    for (let i = 0; i < view.length; i++) {
      if (i !== 3) view[i] = settle(view[i], target[i], factor)
    }
    const arc = job && !fast ? Math.sin(Math.PI * job.progress) * 0.155 : 0
    const delta = target[3] + rotation + arc - view[3]
    view[3] += Math.atan2(Math.sin(delta), Math.cos(delta)) * factor
    const [x, y, z, angle, pitch, width, height] = view
    car.rotation.y = angle
    const tx = x * Math.cos(angle) + z * Math.sin(angle)
    const tz = z * Math.cos(angle) - x * Math.sin(angle)
    const ty =
      y + body.position.y * (wheelTabs.includes(tab) && !full ? 0.25 : 0.77)
    const range =
      (Math.max(width / layout.width, height / layout.height) * h) /
      (2 * Math.tan((Math.PI * lens.fov) / 360))
    lens.position.set(
      tx,
      ty + range * Math.sin(pitch),
      tz + range * Math.cos(pitch),
    )
    lens.lookAt(tx, ty, tz)
    return range
  }

  function enginePose(E, move, away, shift, lines, spin) {
    const { cover, six, eight, banks, twins, blower } = hardware
    banks.visible = eight.visible = active.car === 'm5'
    six.visible = !eight.visible
    const kit = looks(active).Engine
    const rise = ease(clamp((E - 0.24) / 0.64)),
      lift = rise * move,
      unit = 1 - away * 0.96
    cover.visible = kit !== 2
    cover.position.y = 0.753 + lift * (kit === 0 ? 0.242 : 0.047)
    if (lines && !kit && lift > 0.1) {
      for (const s of [-1, 1])
        rails.line(
          0.128 * s,
          0.735,
          -1.955,
          0.128 * s,
          cover.position.y,
          -1.955,
        )
    }
    twins.forEach(({ housing, impeller }, i) => {
      housing.visible = kit === 1 && rise > 0.01
      if (!housing.visible) return
      const side = i ? 1 : -1
      const raised = rise * clamp(move * (i ? 1.28 : 1))
      housing.scale.setScalar(unit)
      housing.position.set(
        side * (0.338 + 0.079 * raised) - 1.88 * shift,
        0.757 + 0.46 * raised + 0.42 * away,
        -0.112 - 0.07 * raised,
      )
      impeller.rotation.z = spin * (job ? 13 : 2.6) * side
      impeller.position.z = 0.049 + 0.116 * clamp(raised * 1.9)
      if (lines && raised > 0.1)
        rails.line(
          side * 0.338,
          0.718,
          -1.86,
          housing.position.x,
          housing.position.y,
          -1.86 - 0.07 * raised,
        )
    })
    const { compressor, inlet, pulley } = blower
    compressor.visible = kit === 2 && rise > 0.01
    compressor.scale.setScalar(unit)
    compressor.position.set(
      -1.9 * shift,
      0.864 + 0.325 * lift + 0.45 * away,
      -0.03 - 0.04 * lift,
    )
    pulley.rotation.z = spin * (job ? 7 : 1.7)
    pulley.position.z = -0.218 - 0.132 * clamp(1.8 * lift)
    inlet.position.set(
      0,
      0.166 + 0.14 * clamp(1.7 * lift),
      -0.128 - 0.077 * lift,
    )
    if (lines && compressor.visible && lift > 0.1) {
      for (const s of [-1, 1])
        rails.line(
          0.177 * s,
          0.717,
          -1.7,
          0.177 * s,
          compressor.position.y,
          -1.7,
        )
    }
  }
  function nitroPose(N, move, away, shift, lines) {
    hardware.bottlesByLevel.forEach(({ carrier, tanks }, i) => {
      carrier.visible = i === looks(active).Nitro
      if (!carrier.visible) return
      const pop = ease(clamp((N - 0.26) / 0.68)) * move
      carrier.position.set(
        shift * 2,
        0.815 + pop * 0.425 + away * 0.4,
        0.012 * pop,
      )
      carrier.scale.setScalar(1 - away * 0.96)
      for (const [j, tank] of tanks.entries()) {
        tank.position.z = i >= 2 ? (j ? -1 : 1) * (0.126 + 0.065 * pop) : 0
        tank.rotation.x = -0.32 * pop
      }
      if (lines && pop > 0.1)
        for (const s of [-1, 1])
          rails.line(
            0.268 * s,
            0.65,
            2,
            0.268 * s,
            carrier.position.y,
            2 + 0.012 * pop,
          )
    })
  }
  function wheelPose(S, R, P, W, B, move, wheel, away, shift, lines, spin) {
    const { strut, shocks } = hardware
    const travel = ease(clamp((wheel - 0.34) / 0.66)),
      out = ease(clamp(wheel / 0.36))
    strut.position.x = 0.863 + 0.379 * travel
    strut.position.y = 0.465 - 0.38 * body.position.y
    strut.position.z = -1.48 - 0.21 * travel
    strut.visible = S > 0.1
    if (strut.visible) {
      shocks.forEach(({ damper, spring, cap }, i) => {
        damper.visible = looks(active).Stance === i
        if (!damper.visible) return
        const lift = travel * move,
          unit = 1 - away * 0.96
        damper.position.set(
          0.04 * lift,
          0.064 * lift + 0.38 * away,
          2.1 * shift,
        )
        damper.scale.set(unit, unit * (1 + [0, -0.12, 0.18, -0.07][i]), unit)
        spring.position.y = 0.069 * lift
        cap.position.y = 0.245 + 0.177 * lift
        if (lines && lift > 0.15) {
          const x = strut.position.x + damper.position.x
          const top =
            strut.position.y + damper.position.y + 0.24 * damper.scale.y
          rails.line(
            x,
            top,
            strut.position.z,
            x,
            top + 0.18 * lift,
            strut.position.z,
          )
          rails.line(
            0.944,
            0.36 - body.position.y,
            -1.48,
            x,
            strut.position.y + damper.position.y - 0.165,
            strut.position.z,
          )
        }
      })
    }
    const face = front.face,
      rim = front.rim,
      pop = R * move
    for (const w of wheels) w.rim.position.x = 0.126 * P * move
    rim.position.x += 0.49 * out + 0.095 * pop
    rim.position.z = 1.19 * travel
    // Hold the disc at the axle as the tire slides out, then rolls clear.
    front.brake.position.copy(rim.position).negate()
    // Detach rubber from the barrel for a compound change. Keep the
    // mounting point fixed while the old and new treads roll past it.
    const tire = W * travel
    const disc = B * travel
    const lift = move * disc
    front.tread.position.set(
      0.24 * tire,
      (0.055 + 0.43 * away) * tire,
      (-1.42 + 1.14 * shift) * tire,
    )
    front.tread.rotation.x = tire * (0.32 + shift * 3.9)
    front.rotor.position.set(
      0.29 * lift,
      0.073 * lift + 0.5 * away * disc,
      (0.92 * shift - 0.11 * move) * disc,
    )
    front.rotor.rotation.x = lift * 0.32 + shift * disc * 2.5
    front.caliper.position.set(
      0.18 * lift,
      0.23 * lift + 0.53 * away * disc,
      (0.14 * move + 0.9 * shift) * disc,
    )
    front.bridge.visible = front.detail.visible =
      disc > 0.02 || tire > 0.02 || S > 0.1 || R > 0.1
    if (lines && (tire > 0.15 || lift > 0.15)) {
      const y = 0.36 - body.position.y
      const part = tire > lift ? front.tread : front.rotor
      const px = 0.874 + part.position.x + (tire > lift ? rim.position.x : 0)
      const pz = -1.48 + part.position.z + (tire > lift ? rim.position.z : 0)
      for (const sign of [-1, 1])
        rails.line(
          0.95,
          y + sign * 0.117,
          -1.48,
          px,
          y + part.position.y + sign * 0.117,
          pz,
        )
    }
    face.position.set(
      0.437 * pop,
      0.068 * pop + 0.68 * R * away,
      R * shift * 1.12,
    )
    face.rotation.x = pop * (2.26 + 0.12 * Math.sin(1.8 * spin))
    if (lines && pop > 0.1)
      for (const s of [-1, 1])
        rails.line(
          1.03,
          0.36 + s * 0.078,
          -1.48,
          1.03 + 0.532 * pop,
          0.36 + 0.068 * pop + s * 0.078,
          -1.48,
        )
  }

  // Body-kit panels part from the car along their own directions.
  function kitPose(K, move, away, shift, lines) {
    const out = K * move * 0.32
    for (const piece of coupe.kit) {
      const { dir, center } = piece.userData
      piece.position.set(
        dir.x * out + shift * 2.85 * K,
        Math.max(-0.09 - body.position.y, dir.y * out) + 0.44 * away * K,
        dir.z * out,
      )
      if (lines && out > 0.03) {
        rails.line(
          center.x,
          center.y,
          center.z,
          center.x + piece.position.x,
          center.y + piece.position.y,
          center.z + piece.position.z,
        )
      }
    }
  }

  // Derive every transform from the current pose so interrupts cannot leave
  // an offset on the car when the race resumes.
  function pose(dt, frame, fast) {
    const { engine, braces, cargo } = hardware
    const factor = fast ? 1 : 1 - Math.exp(-8 * dt)
    const opening = fast ? 1 : ease(clamp((focusTime - 0.07) / 0.48))
    for (const key in reveal)
      reveal[key] = settle(
        reveal[key],
        !full && tab === key ? opening : 0,
        factor,
      )
    const {
      Engine: E,
      Nitro: N,
      Aero: A,
      Stance: S,
      Rims: R,
      Paint: P,
      Body: K,
      Tires: W,
      Brakes: B,
    } = reveal
    previewTime = fast ? 1 : clamp(previewTime + dt * 2.1)
    const move = frame?.spread ?? spread * ease(previewTime),
      away = frame?.away ?? 0,
      shift = away * (frame?.direction ?? 1)
    const lines = move > 0.06 && away < 0.03 && !full
    const flash = fast ? 0 : frame?.flash || 0,
      spin = fast ? 0 : elapsed
    body.position.y = frame?.ride ?? preview.height
    hood.joint.rotation.x = 1.24 * E
    deck.joint.rotation.x = -1.37 * N
    hood.inside.visible = E > 0.01
    deck.inside.visible = N > 0.01
    engine.visible = braces.visible = E > 0.025
    cargo.visible = N > 0.025
    if (engine.visible) enginePose(E, move, away, shift, lines, spin)
    if (cargo.visible) nitroPose(N, move, away, shift, lines)
    const height = A * move
    wing.position.set(shift * 2.85 * A, 0.195 * height + 0.44 * away * A, 0)
    foil.position.y = 0.173 * height
    lip.position.set(shift * 2.85 * A, 0.288 * height + 0.44 * away * A, 0)
    duck.position.copy(lip.position)
    if (lines && height > 0.1)
      for (const s of [-1, 1])
        rails.line(
          s * 0.568,
          0.996,
          2,
          s * 0.568,
          looks(active).Aero === 1
            ? 1.265 + 0.368 * height
            : 0.998 + 0.288 * height,
          2,
        )
    kitPose(K, move, away, shift, lines)
    // Clear the wheel separately from the tire and brake swap.
    wheelPose(
      S,
      R,
      P,
      W,
      B,
      move,
      Math.max(S, W, B) * (frame?.wheel ?? spread),
      away,
      shift,
      lines,
      spin,
    )
    rails.flush()
    swipe = frame?.sweep ?? Math.min(1, swipe + dt * 1.36)
    paint.sweep.value = tab === 'Paint' && swipe < 1 ? -2.7 + 5.4 * swipe : 4
    glow.intensity = flash * 2.8
    if (flash > 0) {
      const [x, y, z] = shots[tab]
      glow.position.set(x, y + 0.27, z)
    }
  }
  function update(dt, w, h) {
    // Frame the car before moving in, even after first-use mesh compilation.
    if (!layout) dt = 0
    elapsed += dt
    focusTime += dt
    const fast = motion.matches
    let frame = null
    if (job) {
      job.time += dt
      if (job.skip) job.time = 9
      frame = fitFrame(job.event, fast ? 9 : job.time)
      if (fast) frame.done = job.skip || job.time >= 0.85
      job.progress = frame.progress
      apply(frame.build)
      signal(frame)
    }
    pose(dt, frame, fast || job?.skip)
    const range = frameView(dt, w, h, fast || job?.skip)
    if (frame?.locked) {
      lens.updateMatrixWorld()
      car.updateMatrixWorld()
      const [x, y, z] = shots[tab]
      anchor.set(x, y, z).applyMatrix4(body.matrixWorld).project(lens)
      $('burst').style.left = (anchor.x + 1) * w * 0.5 + 'px'
      $('burst').style.top = (1 - anchor.y) * h * 0.5 + 'px'
    }
    if (frame?.done) complete()
    return range
  }
  function close() {
    job = drag = active = null
    ui.classList.remove('installing', 'confirmed')
    $('operation').hidden = true
    hardware.braces.removeFromParent()
    body.remove(hardware.root, glow, rails.group)
    hood.joint.rotation.x = deck.joint.rotation.x = 0
    hood.inside.visible = deck.inside.visible = false
    wing.position.set(0, 0, 0)
    foil.position.y = 0
    lip.position.set(0, 0, 0)
    duck.position.set(0, 0, 0)
    for (const piece of coupe.kit) piece.position.set(0, 0, 0)
    front.bridge.visible = front.detail.visible = false
    for (const part of [front.tread, front.rotor, front.caliper, front.brake]) {
      part.position.set(0, 0, 0)
      part.rotation.x = 0
    }
    front.face.position.set(0, 0, 0)
    front.face.rotation.x = 0
    for (const w of wheels) w.rim.position.set(0, 0, 0)
    paint.sweep.value = 4
    car.rotation.set(0, 0, 0)
  }
  return {
    open,
    close,
    select,
    install,
    update,
    grab(e) {
      if (!job && !drag) {
        drag = { id: e.pointerId, x: e.clientX }
        e.target.setPointerCapture(e.pointerId)
      }
    },
    move(e) {
      if (drag && drag.id === e.pointerId) {
        rotation += (e.clientX - drag.x) * 0.009
        if (!full) rotation = Math.max(-1.1, Math.min(1.1, rotation))
        drag.x = e.clientX
        pauseOrbit = 3
      }
    },
    release() {
      drag = null
    },
  }
}
