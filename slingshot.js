// Slipstream slingshot. Time spent in one car's draft stores a charge.
// Pulling out of that car's lane while it is still ahead releases the
// charge as a short surge that can carry the car past its normal top
// speed. Braking, nitro, an impact or falling out of the draft without
// pulling out all discard the charge. Nothing charges during a surge.
// A full charge takes 0.3 s in one car's draft, or 5 m of closing on it if
// that comes first. The draft starts 32 m back and contact at 4.48 m, so a
// full charge always leaves at least 22.5 m to pull out. A full-lock
// pull-out takes about 0.3 s at cruise. Fast builds closing on the slowest
// traffic are the hardest case: the whole draft lasts only about 0.4 s.
export const fullDraft = 0.3 // seconds behind one car for a full charge
export const fullGap = 5 // metres closed on one car for a full charge
export const minCharge = 0.3
export const pullWindow = 0.6 // seconds after the draft ends to pull out
export const surgeTime = 1.4
export const clearance = 1.92 // lateral gap that clears the leader's body

export function slingshot() {
  return { charge: 0, leader: null, grace: 0 }
}
function drop(s) {
  s.charge = s.grace = 0
  s.leader = null
}
// Returns the released charge (0 when nothing fires this tick).
export function slingStep(
  s,
  dt,
  { leader, x, speed = 0, brake, boost, hit, surging },
) {
  if (brake || boost || hit > 0) {
    drop(s)
    return 0
  }
  if (leader && !surging) {
    if (leader !== s.leader) s.charge = 0
    s.leader = leader
    const closing = Math.max(0, speed - (leader.v ?? 0)) * dt
    s.charge = Math.min(
      1,
      s.charge + Math.max(dt / fullDraft, closing / fullGap),
    )
    s.grace = pullWindow
    return 0
  }
  if (!s.leader) return 0
  const a = s.leader
  if (Math.abs(a.x - x) >= clearance && a.z > 0 && s.charge >= minCharge) {
    const power = s.charge
    drop(s)
    return power
  }
  s.grace -= dt
  if (s.grace <= 0 || a.z <= 0) drop(s)
  return 0
}
// Credits scale with the stored charge, rounded to 50 CR: 200 to 400.
export const slingPrize = (power) =>
  Math.round((100 + 300 * Math.min(1, power)) / 50) * 50
export const full = (power) => power >= 1 - 1e-9
