// Everything is synthesised: a straight-six firing tone that follows the revs and
// the throttle, plus filtered noise for tyres, wind, gravel, turbo and impacts.
export function sound() {
  const ac = new (window.AudioContext || window.webkitAudioContext)()
  const out = ac.createDynamicsCompressor(),
    master = ac.createGain()
  master.gain.value = 0
  master.connect(out).connect(ac.destination)
  const wave = ac.createPeriodicWave(
    new Float32Array(13),
    Float32Array.from([0, 0.32, 0.25, 1, 0.3, 0.18, 0.62, 0.14, 0.1, 0.36, 0.08, 0.06, 0.2]),
  )
  const tone = ac.createBiquadFilter(),
    drive = ac.createWaveShaper(),
    engine = ac.createGain()
  drive.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 2.4))
  tone.type = 'lowpass'
  tone.Q.value = 0.8
  engine.gain.value = 0
  drive.connect(tone).connect(engine).connect(master)
  const voices = [
    [1, 0.42],
    [1.006, 0.3],
    [0.5, 0.3],
  ].map(([ratio, level]) => {
    const o = ac.createOscillator(),
      g = ac.createGain()
    o.setPeriodicWave(wave)
    g.gain.value = level
    o.connect(g).connect(drive)
    o.start()
    return { o, ratio }
  })
  const noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate),
    n = noise.getChannelData(0)
  for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1
  const layer = (type, freq, q) => {
    const s = ac.createBufferSource(),
      f = ac.createBiquadFilter(),
      g = ac.createGain()
    s.buffer = noise
    s.loop = true
    f.type = type
    f.frequency.value = freq
    f.Q.value = q
    g.gain.value = 0
    s.connect(f).connect(g).connect(master)
    s.start(0, Math.random())
    return { g: g.gain, f: f.frequency }
  }
  const wind = layer('lowpass', 500, 0.1),
    squeal = layer('bandpass', 950, 7),
    scrub = layer('bandpass', 1900, 1.2),
    gravel = layer('lowpass', 260, 0.6),
    turbo = layer('bandpass', 3000, 5),
    crash = layer('lowpass', 420, 0.7)
  let on = true
  return {
    ac,
    toggle: () => (on = !on),
    update(c) {
      const t = ac.currentTime,
        to = (p, v, k = 0.04) => p.setTargetAtTime(v, t, k)
      to(master.gain, on && !document.hidden ? 0.5 : 0, 0.05)
      for (const { o, ratio } of voices) to(o.frequency, (c.rpm / 60) * ratio, 0.02)
      const revs = c.rpm / 7200
      to(tone.frequency, 350 + 900 * revs + 3800 * c.gas * revs, 0.05)
      to(engine.gain, (0.1 + 0.12 * revs + 0.24 * c.gas) * (c.shift ? 0.35 : 1), 0.025)
      const skid =
        Math.min(1, Math.max(0, Math.max(c.slipR, c.slipF * 0.9) - 0.11) * 5) *
        Math.min(1, c.speed / 8) *
        (1 - c.loose)
      const spin = Math.min(1, Math.abs(c.over) / 25) * (1 - c.loose)
      to(squeal.g, Math.max(skid * 0.5, spin * 0.35))
      to(squeal.f, 820 + 260 * skid + c.speed * 3)
      to(scrub.g, Math.max(skid * 0.12, c.scrape * 0.5))
      to(wind.g, (c.speed / 80) ** 2 * 0.55, 0.1)
      to(wind.f, 300 + c.speed * 14, 0.1)
      to(gravel.g, c.loose * Math.min(1, c.speed / 20) * 0.9)
      to(turbo.g, c.gas * revs * 0.03, 0.12)
      to(turbo.f, 1800 + 4200 * revs, 0.12)
      to(crash.g, Math.min(1.4, c.hit * 0.2), 0.012)
    },
  }
}
