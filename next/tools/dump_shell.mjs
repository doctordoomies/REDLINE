import { sculptM4, top, girth, sideAt } from '../../m4.js'
import fs from 'fs'
const o = process.argv[2]
const g = sculptM4()
const meta = []
const bufs = []
let at = 0
for (const [p, s] of Object.entries(g))
  for (const [m, geo] of Object.entries(s)) {
    const P = geo.attributes.position,
      N = geo.attributes.normal,
      I = geo.index
    const mn = [1e9, 1e9, 1e9],
      mx = [-1e9, -1e9, -1e9]
    for (let i = 0; i < P.count; i++)
      for (let k = 0; k < 3; k++) {
        const v = P.array[i * 3 + k]
        mn[k] = Math.min(mn[k], v)
        mx[k] = Math.max(mx[k], v)
      }
    const add = (a) => {
      const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength)
      bufs.push(b)
      const r = at
      at += b.length
      return r
    }
    const e = {
      panel: p,
      mat: m,
      count: P.count,
      pos: add(P.array),
      nor: add(N.array),
      idx: I ? add(new Uint32Array(I.array)) : -1,
      n: I ? I.count : 0,
    }
    meta.push(e)
    if (!process.argv[3])
      console.log(
        p,
        m,
        P.count,
        I ? I.count / 3 : P.count / 3,
        mn.map((v) => v.toFixed(2)).join(','),
        mx.map((v) => v.toFixed(2)).join(','),
      )
  }
fs.writeFileSync(o + '.bin', Buffer.concat(bufs))
fs.writeFileSync(o + '.json', JSON.stringify(meta))
