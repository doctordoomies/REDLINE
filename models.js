import * as T from './three.js'

// The build exports one indexed primitive per part, with no transforms,
// textures or dependencies. Read that small subset of GLB directly.
export function readParts(buffer, up = 'Z') {
  const file = new DataView(buffer)
  if (file.getUint32(0, true) !== 0x46546c67 || file.getUint32(4, true) !== 2)
    throw new Error('Expected a GLB 2.0 model library')
  const length = file.getUint32(12, true)
  const gltf = JSON.parse(
    new TextDecoder().decode(new Uint8Array(buffer, 20, length)),
  )
  const parts = new Map()
  function attribute(index, size) {
    const a = gltf.accessors[index]
    const view = gltf.bufferViews[a.bufferView]
    const Type = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array }[
      a.componentType
    ]
    if (!Type || view.byteStride) throw new Error('Unexpected model layout')
    const offset = length + 28 + (view.byteOffset || 0) + (a.byteOffset || 0)
    return new T.BufferAttribute(new Type(buffer, offset, a.count * size), size)
  }
  for (const { name, primitives } of gltf.meshes) {
    const p = primitives[0]
    const mesh = new T.BufferGeometry()
    mesh.setAttribute('position', attribute(p.attributes.POSITION, 3))
    mesh.setAttribute('normal', attribute(p.attributes.NORMAL, 3))
    mesh.setIndex(attribute(p.indices, 1))
    parts.set(name, mesh)
  }
  // Legacy Sculta parts use authoring coordinates in game. Blender bakes
  // the new traffic kit directly in Three's Y-up frame. Keep the source immutable.
  return (name) => {
    const part = parts.get(name).toNonIndexed()
    return up === 'Y' ? part : part.rotateX(Math.PI / 2)
  }
}
