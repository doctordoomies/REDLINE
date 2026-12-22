import * as T from 'three'
import { locate, place, surface, walls } from './course.js'

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = T.MathUtils.clamp
const ease = (rate, dt) => 1 - Math.exp(-rate * dt)
export const views = ['near', 'far', 'bonnet']

// A camera carried on springs. It swings after the car, looks where the car is
// going instead of where its nose points, and feels speed, braking and hits.
export function chase(camera) {
  const eye = new T.Vector3(),
    aim = new T.Vector3()
  let az = 0,
    azV = 0,
    y = 0,
    yV = 0,
    long = 0,
    longV = 0,
    lead = 0,
    bank = 0,
    time = 0,
    idle = 9
  const peek = { a: 0, b: 0 }
  const cam = {
    view: 'near',
    orbit: { a: 0.55, b: 0.13, r: 6.2 },
    drag(dx, dy, still) {
      if (still) {
        cam.orbit.a -= dx * 0.006
        cam.orbit.b = clamp(cam.orbit.b + dy * 0.004, -0.02, 1.2)
      } else {
        peek.a = wrap(peek.a - dx * 0.006)
        peek.b = clamp(peek.b + dy * 0.003, -0.12, 0.7)
        idle = 0
      }
    },
    snap(pos, yaw) {
      az = yaw
      y = pos.y
      azV = yV = long = longV = lead = bank = peek.a = peek.b = 0
    },
    shift: (dz) => (camera.position.z += dz),
    update(dt, rig, car, still, tall) {
      const pos = rig.position,
        yaw = rig.rotation.y
      time += dt
      const fast = clamp(car.speed / 70, 0, 1)
      // Springs are advanced in small steps so they feel the same at any frame rate.
      // In a slide it leans towards the way the car is moving; in a spin it stays
      // with the movement and lets the car turn in the picture.
      const travel = car.gear < 0 ? 0 : wrap(Math.atan2(-car.vx, -car.vz) - yaw),
        spun = clamp((Math.abs(travel) - 0.6) / 1.2, 0, 1)
      const blend = clamp((car.speed - 2.5) / 6, 0, 1)
      const want = yaw + travel * (0.6 + 0.4 * spun) * blend - car.turn * 0.15 * blend * (1 - spun)
      const n = Math.max(1, Math.ceil(dt / 0.008)),
        h = dt / n
      for (let i = 0; i < n; i++) {
        azV += (wrap(want - az) * 58 - azV * 14.5) * h
        az += azV * h
        yV += ((pos.y - y) * 190 - yV * 26) * h
        y += yV * h
        longV += ((clamp(car.ax * 0.075, -0.75, 0.62) - long) * 34 - longV * 10) * h
        long += longV * h
      }
      lead += (clamp(car.turn, -1, 1) - lead) * ease(4, dt)
      bank += (clamp(car.ay * 0.0021, -0.03, 0.03) - bank) * ease(4, dt)
      idle += dt
      if (idle > 0.9 && car.speed > 3 && !cam.held) {
        peek.a *= 1 - ease(3.5, dt)
        peek.b *= 1 - ease(3.5, dt)
      }
      if (still) {
        const { a, b } = cam.orbit,
          r = cam.orbit.r * (tall ? 1.45 : 1)
        eye.set(Math.sin(a) * Math.cos(b) * r, 0.62 + Math.sin(b) * r, Math.cos(a) * Math.cos(b) * r)
        camera.position.copy(rig.localToWorld(eye))
        camera.fov = 36
        fence()
        camera.lookAt(rig.localToWorld(aim.set(0, 0.62, 0)))
      } else if (cam.view === 'bonnet') {
        camera.position.copy(rig.localToWorld(eye.set(0, 1.17 + car.lift, -1.02)))
        camera.lookAt(rig.localToWorld(aim.set(0, 0.98 + car.nose * 9, -10)))
        if (peek.a) camera.rotateY(peek.a)
        camera.fov = 62 + fast * 12
      } else {
        const far = cam.view === 'far'
        const r = ((far ? 7.4 : 5.7) + fast * 0.7 + long) * (tall ? 1.42 : 1),
          up = (far ? 2.2 : 1.66) - fast * 0.14,
          a = az + peek.a,
          b = peek.b
        camera.position.set(
          pos.x + Math.sin(a) * r * Math.cos(b),
          y + up + Math.sin(b) * r,
          pos.z + Math.cos(a) * r * Math.cos(b),
        )
        fence()
        const side = lead * 0.75 * Math.cos(peek.a)
        aim.set(
          pos.x - Math.sin(a) * 5 + Math.cos(a) * side,
          y + 0.8 - b * 0.6,
          pos.z - Math.cos(a) * 5 - Math.sin(a) * side,
        )
        camera.lookAt(aim)
        camera.fov = (far ? 48 : 52) + 17 * fast ** 1.25
      }
      if (!still) {
        // Road texture, gravel and impacts reach the camera as small rotations.
        const s =
          0.0011 * fast * fast +
          0.0022 * car.loose * Math.min(1, car.speed / 15) +
          Math.min(0.012, car.hit * 0.0014)
        camera.rotateX(s * (Math.sin(time * 47) + Math.sin(time * 71.3 + 1)))
        camera.rotateY(s * 0.8 * (Math.sin(time * 53.7 + 2) + Math.sin(time * 38.1)))
        camera.rotateZ(-bank + s * 0.6 * Math.sin(time * 43))
      }
      camera.updateProjectionMatrix()
    },
  }
  // Keep the camera out of the rock face and above the ground.
  const spot = []
  function fence() {
    const p = camera.position,
      at = locate(p.x, p.z, p.z),
      d = clamp(at.d, walls.left + 0.5, walls.right + 3.4)
    if (d !== at.d) {
      place(d, at.z, 0, spot)
      p.x = spot[0]
      p.z = spot[2]
    }
    p.y = Math.max(p.y, surface(d, at.z).h + (d > walls.right - 0.5 ? 1.15 : 0.35))
  }
  return cam
}
