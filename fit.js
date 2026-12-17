// Seconds from confirmation. An empty induction slot skips extraction.
// Returning to the factory tune only releases the outgoing kit.
const unit = (x) => Math.max(0, Math.min(1, x))
const ease = (x) => x * x * (3 - 2 * x)
export function fitFrame(event, time) {
  const { tab, before, after, name, oldName } = event
  const paint = tab === 'Paint'
  const remove =
    !paint &&
    before[tab] !== after[tab] &&
    (tab !== 'Engine' || before.Engine !== 0)
  const incoming = tab !== 'Engine' || after.Engine !== 0
  const firstKit = tab === 'Engine' && before.Engine === 0 && incoming
  const start = remove ? 1.24 : 0.36
  const seated = start + (paint ? 1.56 : incoming ? 1.45 : 0.62)
  const progress = unit(time / seated),
    until = unit((time - start) / (seated - start))
  const outgoing = remove && time < start
  const raise = ease(unit((time - 0.28) / 0.49))
  const align = ease(unit(until / 0.43)),
    drop = ease(unit((until - 0.43) / 0.57))
  const locked = time >= seated
  let stage = outgoing
    ? 'Removing ' + oldName
    : paint
      ? 'Applying ' + name
      : !incoming
        ? 'Restoring factory tune'
        : until < 0.43
          ? 'Aligning ' + name
          : 'Fitting ' + name
  if (locked)
    stage = event.demo
      ? 'Test fit complete'
      : paint
        ? 'Finish applied'
        : 'Installed'
  return {
    stage,
    progress,
    locked,
    done: time >= seated + 0.96,
    build: outgoing ? before : after,
    spread: outgoing ? raise : 1 - drop,
    away: outgoing
      ? ease(unit((time - 0.72) / 0.52))
      : (remove || firstKit) && incoming
        ? 1 - align
        : 0,
    direction: outgoing ? -1 : 1,
    sweep: ease(until),
    ride: before.height + (after.height - before.height) * drop,
    wheel: 1 - ease(unit((time - seated + 0.08) / 0.55)),
    flash: locked ? 1 - unit((time - seated) / 0.48) : 0,
  }
}
