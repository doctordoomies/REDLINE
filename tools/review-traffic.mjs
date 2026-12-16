// Review each assembled car on its own. The GLB is a parts bin, so sending
// its twelve overlapping meshes to the renderer together hides other bodies.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const base = new URL(
  existsSync(new URL('../dist/traffic.glb', import.meta.url))
    ? '../dist/'
    : '../',
  import.meta.url,
)
const { makeFleet } = await import(new URL('traffic.js', base))
const { readParts } = await import(new URL('models.js', base))
const buffer = readFileSync(new URL('traffic.glb', base))
const part = readParts(
  buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
  'Y',
)
const fleet = makeFleet(part, { density: 0 }).traffic
const output = process.argv[2]
if (!output)
  throw Error('Specify a directory for the six OBJ files and review sheets')
mkdirSync(output, { recursive: true })
const visited = new Set()
for (const car of fleet) {
  if (visited.has(car.detail)) continue
  visited.add(car.detail)
  const name = ['sprint', 'estate', 'shuttle'][
    car.m.material.uniforms.kind.value
  ]
  for (const [level, mesh] of car.detail.entries()) {
    const positions = mesh.attributes.position
    const path = join(output, name + (level ? '-far' : '-near'))
    const lines = ['o ' + name]
    for (let i = 0; i < positions.count; i++)
      lines.push(
        ['v', positions.getX(i), -positions.getZ(i), positions.getY(i)].join(
          ' ',
        ),
      )
    for (let i = 1; i <= positions.count; i += 3)
      lines.push(['f', i, i + 1, i + 2].join(' '))
    writeFileSync(path + '.obj', lines.join('\n') + '\n')
    execFileSync(
      'jolteon',
      [
        'render',
        path + '.obj',
        '--mode',
        'fast',
        '--res',
        '800x600',
        '--sheet',
        '4view',
        '--strict',
        '--out',
        path + '.png',
      ],
      { stdio: 'inherit' },
    )
  }
}
