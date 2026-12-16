// One sunrise-to-sunrise lap. Stretch the last hours of daylight across the
// unobstructed bridge so the window is identical for fast and slow ghosts.
export function hourAt(meters) {
  const d = Math.max(0, Math.min(5000, meters))
  const hour =
    d <= 2000
      ? 6 + (d * 11) / 2000
      : d <= 3000
        ? 17 + ((d - 2000) * 3) / 1000
        : 20 + (d - 3000) / 200
  return hour % 24
}
export function fade(low, high, value) {
  const t = Math.min(1, Math.max(0, (value - low) / (high - low)))
  return t * t * (3 - 2 * t)
}
export const peakBonus = 0.25
export function sunsetPower(hour) {
  return fade(17, 17.6, hour) * (1 - fade(19.4, 20, hour))
}
export function skyLight(hour) {
  const night = 1 - fade(4.2, 6.4, hour) + fade(18.65, 20.3, hour)
  const day = fade(6, 8.6, hour) * (1 - fade(15.8, 18.1, hour))
  return { hour, night, day, power: sunsetPower(hour) }
}
export function clockText(hour) {
  const minutes = Math.floor(hour * 60 + 1e-8)
  return (
    String(Math.floor(minutes / 60)).padStart(2, '0') +
    ':' +
    String(minutes % 60).padStart(2, '0')
  )
}
