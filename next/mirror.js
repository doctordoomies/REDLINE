import * as T from 'three'

// What the car's paint and glass reflect: the real cliff, road and sea around
// it. One side is drawn per frame, then the finished set replaces the last.
export function mirror(renderer, scene, dome, hero, detail = 256) {
  const box = new T.WebGLCubeRenderTarget(detail, { type: T.HalfFloatType, generateMipmaps: false })
  const cam = new T.CubeCamera(0.3, 5000, box),
    pmrem = new T.PMREMGenerator(renderer)
  let side = 0,
    taken = null,
    from = Infinity,
    set = null
  scene.add(cam)
  function draw(i) {
    if (i === 0) cam.updateMatrixWorld(true)
    const keep = renderer.getRenderTarget(),
      shadows = renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate = false
    hero.car.visible = false
    dome.material.uniforms.disc.value = 0.06
    renderer.setRenderTarget(box, i)
    renderer.clear()
    renderer.render(scene, cam.children[i])
    renderer.setRenderTarget(keep)
    dome.material.uniforms.disc.value = 1
    hero.car.visible = true
    renderer.shadowMap.autoUpdate = shadows
  }
  function finish() {
    const next = pmrem.fromCubemap(box.texture)
    for (const m of hero.glossy || []) {
      m.envMap = next.texture
      m.envMapIntensity = 0.85
      if (!set) m.needsUpdate = true
    }
    set?.dispose()
    set = next
  }
  return {
    now(p) {
      cam.position.set(p.x, p.y + 0.8, p.z)
      if (!cam.children[0].coordinateSystem && cam.coordinateSystem !== renderer.coordinateSystem) {
        cam.coordinateSystem = renderer.coordinateSystem
        cam.updateCoordinateSystem()
      }
      for (let i = 0; i < 6; i++) draw(i)
      finish()
      from = p.z
      taken = null
    },
    step(p) {
      if (taken === null) {
        if (Math.abs(p.z - from) < (detail > 200 ? 25 : 70)) return
        cam.position.set(p.x, p.y + 0.8, p.z)
        from = p.z
        taken = 0
      }
      side = taken
      if (side < 6) (draw(side), taken++)
      else (finish(), (taken = null))
    },
  }
}
