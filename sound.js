// Synthesize a six-cylinder firing tone from the tachometer. The filtered
// noise layers share one buffer and have independent envelopes.
export function powertrain(ac, bus) {
  const mixer = ac.createGain()
  mixer.gain.value = 0.74
  mixer.connect(bus)
  const wave = ac.createPeriodicWave(
    new Float32Array(10),
    Float32Array.from([0, 0.5, 0.37, 0.94, 0.51, 0.24, 0.33, 0.18, 0.15, 0.1]),
  )
  const revs = [1, 1.008, 0.502].map((ratio, i) => {
    const osc = ac.createOscillator(),
      gain = ac.createGain()
    osc.setPeriodicWave(wave)
    gain.gain.value = i === 0 ? 0.55 : 0.26
    osc.connect(gain).connect(mixer)
    osc.start()
    return { osc, ratio }
  })
  const data = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate),
    samples = data.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
  function layer(freq, quality, type) {
    const source = ac.createBufferSource(),
      filter = ac.createBiquadFilter(),
      gain = ac.createGain()
    source.buffer = data
    source.loop = true
    filter.type = type
    filter.Q.value = quality
    filter.frequency.value = freq
    gain.gain.value = 0
    source.connect(filter).connect(gain).connect(bus)
    source.start()
    return { gain: gain.gain, freq: filter.frequency }
  }
  const air = layer(460, 0.12, 'lowpass'),
    tire = layer(1180, 2.8, 'bandpass'),
    hiss = layer(3400, 0.9, 'bandpass')
  return (state, boost, engine) => {
    const t = ac.currentTime
    for (const { osc, ratio } of revs)
      osc.frequency.setTargetAtTime((state.rpm / 60) * ratio, t, 0.028)
    mixer.gain.setTargetAtTime(
      state.shift > 0 ? 0.28 : state.ax < 0 ? 0.49 : boost ? 1.08 : 0.82,
      t,
      0.025,
    )
    air.gain.setTargetAtTime(state.speed * 0.022, t, 0.08)
    tire.gain.setTargetAtTime(
      0.36 * state.slip ** 2 + state.scrub * 2.8,
      t,
      0.04,
    )
    hiss.gain.setTargetAtTime(
      boost ? 0.52 : engine === 1 ? state.speed * 0.0017 : 0,
      t,
      0.07,
    )
    hiss.freq.setTargetAtTime(1300 + state.rpm * 0.265, t, 0.04)
  }
}
