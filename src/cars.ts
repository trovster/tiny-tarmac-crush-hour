import { BufferAttribute, BufferGeometry, Color, CylinderGeometry, Group, LatheGeometry, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshPhongMaterial, SphereGeometry, TorusGeometry, Vector2 } from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { roundel } from './roundel'
import { Batch, flat, shade } from './Shapes'
import type { Material } from 'three'
import type { Colour, Place } from './Shapes'
import type { Car, CarDef, Model } from './game/Car'
import { CAR } from './game/Car'
import type { Surface } from './game/Arenas'

const DARK = 0x26272d, BLACK = 0x15161a, CHROME = 0xd3d8dd, CREAM = 0xf3ead6, YELLOW = 0xffbe3d, SMOKE = 0x223240, LEATHER = 0x8a5533, RED = 0xd8352c
const BODY = 0xffffff // in the painted parts, white is whatever colour the car is
const AXLES = [-1.55, 1.55], WELL = 0.55 // where the wheels are, and how deep the holes that they sit in go (m from the middle)

type V = [x: number, y: number, z: number]
type Keys = number | [at: number, value: number][]
type Line = (at: number) => number
const pair = (f: (side: number) => void) => { f(-1); f(1) }
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const steps = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => mix(a, b, i / n))
/** A smooth line through some points that never overshoots them. */
function line(keys: Keys): Line {
  if (typeof keys === 'number') return () => keys
  const n = keys.length, d = keys.slice(1).map(([x, y], i) => (y - keys[i][1]) / (x - keys[i][0]))
  const m = keys.map((_, i) => i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]))
  return at => {
    if (at <= keys[0][0]) return keys[0][1]
    if (at >= keys[n - 1][0]) return keys[n - 1][1]
    const i = keys.findIndex(([x]) => x > at) - 1, w = keys[i + 1][0] - keys[i][0], t = (at - keys[i][0]) / w, u = 1 - t
    return keys[i][1] * (1 + 2 * t) * u * u + m[i] * w * t * u * u + keys[i + 1][1] * t * t * (3 - 2 * t) - m[i + 1] * w * t * t * u
  }
}

/** The lines a body is drawn from, each along the car from back to front (m). */
interface Lines {
  z: [back: number, front: number]
  /** Half the width at its widest, the sill, where the sides turn into the top, and the height along the middle. */
  waist: Keys; low: Keys; shoulder: Keys; deck: Keys
  /** How square the shoulders are, how far the sides lean in, and how much the arches swell. */
  square: number; lean: number; flare?: number
  /** Raised front wings, and how far out they are. */
  wing?: [x: number, height: Keys]
  /** The cockpit, from back to front, and how high its floor is. */
  pit?: [number, number]; floor?: number
  /** Where the wheels are, back and front, and how far out, if not in the usual places. */
  axles?: number[]; track?: number
  /** The size of the wheels, and half how wide they are. `bare` ones stick out at the sides, with nothing over them. */
  tyre: [radius: number, half: number]; bare?: boolean
}
/** The glass and roof on top. `sides`, `rear` and `screen` are where the windows are. */
interface Top { z: [number, number]; height: Keys; base: Keys; edge: Keys; rear?: [number, number]; screen: [number, number]; sides: [number, number][]; /** A roof that isn't the colour of the car. */ cap?: number }
type Pick = (k: number, j: number) => [Batch, Colour]

/** Everything that goes into a car, sorted by what it is made of. */
class Kit {
  /** Painted, matt, shiny, and see-through. */
  paint = new Batch(); trim = new Batch(); shine = new Batch(); glass = new Batch()
  head = new Batch(); tail = new Batch()
  badges: { p: number[]; uv: number[] } = { p: [], uv: [] }
  axles = AXLES; track = 0.84; end = -2.1; wheel = 0.39; arch = 0.455; tyre: [number, number] = [0.39, 0.158]
  private lines!: Lines
  private waist!: Line; private low!: Line; private shoulder!: Line; private deck!: Line; private wing!: Line
  private roof?: { height: Line; base: Line; edge: Line }

  /** Half the width of the body at a height. */
  side = (y: number, z: number) => {
    const lo = this.low(z), hi = this.shoulder(z), mid = mix(lo, hi, 0.58), w = this.waist(z) + (this.lines.flare ?? 0) * this.axles.reduce((n, a) => n + Math.exp(-(((z - a) / 0.42) ** 2)), 0)
    return w - (y < mid ? 0.07 * ((mid - y) / (mid - lo)) ** 2 : this.lines.lean * Math.min(1, (y - mid) / (hi - mid)) ** 2)
  }
  /** Height of the bodywork, without the roof. */
  top = (x: number, z: number) => {
    const s = this.shoulder(z), edge = this.side(s, z), u = Math.min(1, Math.abs(x) / edge), p = this.lines.square
    return s + (this.deck(z) - s) * (1 - u ** p) ** (1 / p) + this.wing(z) * Math.exp(-(((Math.abs(x) - (this.lines.wing?.[0] ?? 0)) / 0.17) ** 2))
  }
  /** Height of the roof and windows. */
  over = (x: number, z: number) => {
    const { height, base, edge } = this.roof!, foot = this.top(base(z), z) - 0.03, rim = mix(foot, height(z), 0.84), u = Math.min(1, Math.abs(x) / edge(z))
    return rim + (height(z) - rim) * (1 - u ** 3) ** (1 / 3)
  }

  /** Joins rings of points into a surface, on both sides of the car. Each ring goes from the middle underneath, out and up to the middle on top. */
  private skin(rings: V[][], pick: Pick) {
    const lots = new Map<Batch, Map<Colour, number[]>>()
    const lot = ([b, c]: [Batch, Colour]) => { let m = lots.get(b); if (!m) lots.set(b, m = new Map()); let p = m.get(c); if (!p) m.set(c, p = []); return p }
    for (let k = 0; k < rings.length - 1; k++) for (let j = 0; j < rings[k].length - 1; j++) {
      const a = rings[k][j], b = rings[k][j + 1], c = rings[k + 1][j + 1], d = rings[k + 1][j], p = lot(pick(k, j))
      for (const [q, r, s] of [[a, b, c], [a, c, d]]) { p.push(...q, ...r, ...s); p.push(-q[0], q[1], q[2], -s[0], s[1], s[2], -r[0], r[1], r[2]) }
    }
    for (const [b, m] of lots) for (const [c, p] of m) b.add(solid(p), c)
  }
  body(l: Lines) {
    this.lines = l; this.tyre = l.tyre; this.wheel = l.tyre[0]; this.arch = this.wheel + 0.09; this.axles = l.axles ?? AXLES; this.track = l.track ?? this.track; this.end = l.z[0]; [this.waist, this.low, this.shoulder, this.deck] = [l.waist, l.low, l.shoulder, l.deck].map(line); this.wing = line(l.wing?.[1] ?? 0)
    const WHEEL = this.wheel, ARCH = this.arch, holes = l.bare ? [] : this.axles, pit = l.pit ?? [9, 9], [z0, z1] = l.z, across = [0.985, 0.95, 0.89, 0.8, 0.7, 0.62, 0.62, 0.45, 0.25, 0], FIRST = 10 + 6
    // Slices are closer round the arches. There are two in the same place where an arch or the cockpit starts, one each side of the step.
    const cuts: { z: number; arch: number; pit: boolean }[] = [], inPit = (z: number) => z > pit[0] && z < pit[1]
    for (const a of holes) for (const t of steps(0, Math.PI, 14)) cuts.push({ z: a - Math.cos(t) * ARCH, arch: a, pit: false })
    for (const a of holes) for (const s of [-1, 1]) cuts.push({ z: a + s * (ARCH + 1e-5), arch: NaN, pit: false })
    l.pit?.forEach((z, i) => { for (const s of [-1, 1]) cuts.push({ z: z + s * 1e-5, arch: NaN, pit: i ? s < 0 : s > 0 }) })
    for (const z of steps(z0, z1, 40)) if (cuts.every(c => Math.abs(c.z - z) > 0.025)) cuts.push({ z, arch: holes.find(a => Math.abs(a - z) < ARCH) ?? NaN, pit: inPit(z) })
    cuts.sort((a, b) => a.z - b.z)
    const slice = ({ z, arch, pit }: typeof cuts[number]): V[] => {
      const lo = this.low(z), hi = this.shoulder(z), e = Number.isNaN(arch) ? lo : Math.max(lo, WHEEL + Math.sqrt(Math.max(0, ARCH ** 2 - (z - arch) ** 2))), out = this.side(hi, z), well = Math.min(WELL, this.side(lo, z) * 0.8)
      return [[0, lo, z], [well, lo, z], [well, e > lo ? Math.min(e, this.top(well, z) - 0.03) : e, z], ...steps(e, hi, 6).map((y): V => [this.side(y, z), y, z]), ...across.map((u, i): V => [u * out, pit && i > 5 ? l.floor ?? 0.5 : this.top(u * out, z), z])]
    }
    const rings = cuts.map(slice), ends = (at: number, way: number) => steps(0, Math.PI / 2, 5).slice(1).map(t => { // the nose and tail are rounded off
      const r = 0.1, cy = (this.low(at) + this.deck(at)) / 2, pull = r * (1 - Math.cos(t)), w = this.waist(at), h = (this.deck(at) - this.low(at)) / 2
      return slice({ z: at, arch: NaN, pit: false }).map(([x, y]): V => [x * (1 - pull / w), cy + (y - cy) * (1 - pull / h), at + way * r * Math.sin(t)])
    })
    const back = ends(z0, -1).reverse(), front = ends(z1, 1), flat = (r: V[]): V[] => r.map(([, , z]) => [0, (this.low(z) + this.deck(z)) / 2, z])
    const all = [flat(back[0]), ...back, ...rings, ...front, flat(front[front.length - 1])], skip = back.length + 1
    this.skin(all, (k, j) => j < 3 && k > back.length && k < all.length - front.length - 1 ? [this.trim, BLACK] : j >= FIRST - 1 && (cuts[k - skip]?.pit || cuts[k + 1 - skip]?.pit) ? [this.trim, 0x33343c] : [this.paint, BODY])
    for (const a of holes) this.onSide(steps(0.08, Math.PI - 0.08, 18).map(t => [a - Math.cos(t) * (ARCH + 0.02), WHEEL + Math.sin(t) * (ARCH + 0.02)]), 0.04, this.paint, shade(BODY, 0.72), 0.01)
    return this
  }
  cabin(t: Top) {
    const height = line(t.height), base = line(t.base), edge = line(t.edge), within = (r: [number, number] | undefined, z: number) => !!r && z > r[0] && z < r[1]
    this.roof = { height, base, edge }
    const marks = [...t.z, ...t.screen, ...(t.rear ?? []), ...t.sides.flat()], cuts = [...marks, ...steps(...t.z, 30).filter(z => marks.every(m => Math.abs(m - z) > 0.03))].sort((a, b) => a - b)
    const rings = cuts.map(z => {
      const foot = this.top(base(z), z) - 0.03, rim = this.over(edge(z), z)
      return [...[0, 0.1, 0.3, 0.6, 0.88, 1].map((v): V => [mix(base(z), edge(z), v) + 0.025 * Math.sin(v * Math.PI), mix(foot, rim, v), z]), ...[0.985, 0.95, 0.88, 0.74, 0.6, 0.45, 0.3, 0].map((u): V => [u * edge(z), this.over(u * edge(z), z), z])]
    })
    this.skin(rings, (k, j) => {
      const z = (cuts[k] + cuts[k + 1]) / 2
      return j > 0 && j < 4 && t.sides.some(s => within(s, z)) || j > 7 && (within(t.screen, z) || within(t.rear, z)) ? [this.glass, SMOKE] : t.cap !== undefined && j > 4 ? [this.shine, t.cap] : [this.paint, BODY]
    })
    // Black rubber round the windscreen, and two wipers.
    const [a, b] = t.screen, up = (x: number, z: number, lift = 0.02): V => [x, this.over(x, z) + lift, z]
    pair(s => this.rod(up(s * 0.22 + 0.2, b - 0.04), up(s * 0.22 - 0.2, mix(a, b, 0.74)), 0.011, this.trim, BLACK))
    return this
  }

  /** A strip of paint or a gap between panels that follows the bodywork, through [z, y] on both sides. */
  onSide(path: [number, number][], wide: number, b = this.trim, colour: Colour = BLACK, lift = 0.009) {
    this.strip(path, wide, (z, y, s) => [s * (this.side(y, z) + lift), y, z], b, colour); return this
  }
  /** The same on top, through [x, z]. `both` repeats it on the other side. */
  onTop(path: [number, number][], wide: number, b = this.trim, colour: Colour = BLACK, both = true, height = this.top) {
    const lift = b === this.shine ? 0.007 : 0.011 // gaps between panels go over stripes
    this.strip(path, wide, (x, z, s) => [s * x, height(x, z) + lift, z], b, colour, both); return this
  }
  private strip(path: [number, number][], wide: number, at: (u: number, v: number, side: number) => V, b: Batch, colour: Colour, both = true) {
    const fine = path.flatMap(([u, v], i) => { if (!i) return [[u, v]]; const [a, c] = path[i - 1], n = Math.ceil(Math.hypot(u - a, v - c) / 0.07); return steps(0, 1, n).slice(1).map(t => [mix(a, u, t), mix(c, v, t)]) })
    const across = Math.max(1, Math.ceil(wide / 0.08))
    for (const s of both ? [-1, 1] : [1]) {
      const rows = fine.map(([u, v], i) => { const [a, c] = fine[Math.max(0, i - 1)], [e, f] = fine[Math.min(fine.length - 1, i + 1)], l = Math.hypot(e - a, f - c) || 1; return steps(-wide / 2, wide / 2, across).map(o => at(u - (f - c) / l * o, v + (e - a) / l * o, s)) })
      b.add(sheet(rows), colour)
    }
  }
  /** White circles for the number: one lying on top, read from behind, and one on each door. */
  number(top: [z: number, r: number, on: 'roof' | 'body'], door: [z: number, y: number, r: number]) {
    const { p, uv } = this.badges, n = 8, [tz, tr, on] = top, [dz, dy, dr] = door, up = on === 'roof' ? this.over : this.top
    const patch = (at: (u: number, v: number) => V) => { for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (const [a, b] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]) { p.push(...at(a / n * 2 - 1, b / n * 2 - 1)); uv.push(a / n, b / n) } }
    patch((u, v) => [-u * tr, up(u * tr, tz + v * tr) + 0.018, tz + v * tr])
    pair(s => patch((u, v) => [s * (this.side(dy + v * dr, dz - s * u * dr) + 0.014), dy + v * dr, dz - s * u * dr]))
    return this
  }

  /** The number on a flat plate, facing out at both sides, or up. */
  plate(at: V, r: number, up = false) {
    const { p, uv } = this.badges, one = (s: number) => { for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { p.push(...(up ? [at[0] - u * r, at[1], at[2] + v * r] : [s * at[0], at[1] + v * r, at[2] - s * u * r])); uv.push((u + 1) / 2, (v + 1) / 2) } }
    if (up) one(1); else pair(one); return this
  }

  /** A box with soft edges. Its `y` is the middle, unlike Batch's boxes. */
  soft(b: Batch, colour: Colour, w: number, h: number, d: number, place: Place = {}, r = Math.min(w, h, d) * 0.32) { b.add(new RoundedBoxGeometry(w, h, d, 2, r), colour, place); return this }
  ring(b: Batch, colour: Colour, r: number, thick: number, place: Place = {}) { b.add(new TorusGeometry(r, thick, 8, 22), colour, place); return this }
  ball(b: Batch, colour: Colour, r: number, place: Place = {}) { b.add(new SphereGeometry(r, 18, 12), colour, place); return this }
  rod(a: V, b: V, r: number, to = this.shine, colour: Colour = CHROME) {
    const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], flat = Math.hypot(x, z)
    to.add(new CylinderGeometry(r, r, Math.hypot(flat, y), 8).translate(0, Math.hypot(flat, y) / 2, 0), colour, { x: a[0], y: a[1], z: a[2], ry: Math.atan2(x, z), rx: Math.atan2(flat, y) }); return this
  }
  /** A round lamp in a chrome ring, facing forwards or (`way` -1) backwards. */
  lamp(b: Batch, x: number, y: number, z: number, r: number, way = 1, rx = 0) {
    pair(s => { b.add(new SphereGeometry(r, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.35, 1), 0xffffff, { x: s * x, y, z, rx: way * Math.PI / 2 + rx }); this.ring(this.shine, CHROME, r, r * 0.13, { x: s * x, y, z, rx }) }); return this
  }
  /** Two seats, a dashboard, somebody in a yellow helmet on the right-hand side, and somebody with a map next to them. */
  crew(z: number, dash: number, seat: Colour = LEATHER) {
    pair(s => this.soft(this.trim, seat, 0.46, 0.14, 0.5, { x: s * 0.32, y: 0.57, z: z + 0.12 }).soft(this.trim, seat, 0.46, 0.56, 0.14, { x: s * 0.32, y: 0.82, z: z - 0.14, rx: -0.16 }))
    this.soft(this.trim, DARK, 1.16, 0.2, 0.22, { y: 0.88, z: dash })
    this.soft(this.trim, 0x3f7f6e, 0.38, 0.44, 0.24, { x: -0.32, y: 0.8, z: z + 0.03, rx: -0.1 }).ball(this.shine, YELLOW, 0.185, { x: -0.32, y: 1.12, z: z + 0.04 })
    this.trim.add(new SphereGeometry(0.19, 14, 6, Math.PI * 0.18, Math.PI * 0.64, Math.PI * 0.38, Math.PI * 0.22), BLACK, { x: -0.32, y: 1.12, z: z + 0.04, ry: 0 })
    this.soft(this.trim, 0x8a4b52, 0.38, 0.44, 0.24, { x: 0.32, y: 0.8, z: z + 0.03, rx: -0.1 }).ball(this.shine, CREAM, 0.185, { x: 0.32, y: 1.12, z: z + 0.04 })
    this.trim.add(new SphereGeometry(0.19, 14, 6, Math.PI * 0.18, Math.PI * 0.64, Math.PI * 0.38, Math.PI * 0.22), BLACK, { x: 0.32, y: 1.12, z: z + 0.04, ry: 0 })
    this.soft(this.trim, CREAM, 0.3, 0.02, 0.24, { x: 0.32, y: 0.92, z: z + 0.36, rx: 0.5 }, 0.008)
    const wheel = dash - 0.2
    this.ring(this.trim, BLACK, 0.16, 0.022, { x: -0.32, y: 0.9, z: wheel, rx: 0.35 })
    pair(s => this.rod([-0.32 + s * 0.2, 0.93, z + 0.06], [-0.32 + s * 0.15, 0.9, wheel], 0.05, this.trim, 0x3f7f6e))
    return this
  }
  /** Does something higher up. */
  up(y: number, f: () => void) { const all = [this.paint, this.trim, this.shine, this.glass, this.head, this.tail]; for (const b of all) b.offset = { y }; f(); for (const b of all) b.offset = undefined; return this }
  /** Gaps round the doors, and handles. */
  doors(back: number, front: number, foot = 0.36, handle: Colour = CHROME) {
    const top = (z: number) => this.shoulder(z) - 0.01, r = 0.08
    this.onSide([[back, top(back)], [back + 0.02, foot + r], [back + 0.02 + r, foot], [front - r, foot], [front, foot + r], [front, top(front)]], 0.02)
    pair(s => this.soft(this.shine, handle, 0.035, 0.035, 0.17, { x: s * (this.side(top(back) - 0.09, back + 0.13) + 0.015), y: top(back) - 0.09, z: back + 0.13 }))
    return this
  }
  mirrors(z: number, y: number, colour: Colour | null = null) {
    pair(s => { const x = this.side(this.shoulder(z), z); this.rod([s * (x - 0.05), y - 0.1, z], [s * (x + 0.07), y, z], 0.016, this.trim, BLACK).soft(colour === null ? this.paint : this.shine, colour ?? BODY, 0.17, 0.11, 0.1, { x: s * (x + 0.12), y, z }).soft(this.shine, 0x9db4be, 0.13, 0.08, 0.02, { x: s * (x + 0.12), y, z: z - 0.045 }) })
    return this
  }
  /** An air scoop on the roof, and an aerial behind it. */
  vent(z: number, y: number) {
    return this.soft(this.paint, BODY, 0.4, 0.1, 0.36, { y: y + 0.04, z, rx: 0.04 }, 0.035).soft(this.trim, BLACK, 0.32, 0.055, 0.03, { y: y + 0.045, z: z + 0.175 }, 0.01).rod([0.4, y - 0.04, z - 0.2], [0.44, y + 0.66, z - 0.52], 0.009, this.trim, BLACK)
  }
  /** Extra lamps across the front, in a box on the bonnet or `bare` on a bar. */
  pod(z: number, y: number, xs: number[], r: number, bare = false) {
    const wide = xs[xs.length - 1] + r + 0.05, mid = y + r * 0.7
    if (bare) this.rod([-wide, mid, z - 0.04], [wide, mid, z - 0.04], 0.022)
    else this.soft(this.paint, BODY, wide * 2, r * 2 + 0.08, 0.2, { y: mid, z: z - 0.02 }, 0.06).soft(this.trim, BLACK, wide * 2 - 0.06, r * 2 + 0.02, 0.03, { y: mid, z: z + 0.075 }, 0.012)
    for (const x of xs) { this.lamp(this.head, x, mid, z + (bare ? 0.02 : 0.095), r); if (bare) pair(s => this.ball(this.shine, CHROME, r * 0.94, { x: s * x, y: mid, z: z + 0.015, sz: 0.6 })) }
    return this
  }
  /** Mud flaps, for all the good they do. */
  flaps(colour: Colour) { for (const a of this.axles) pair(s => this.soft(this.trim, colour, 0.32, 0.3, 0.03, { x: s * (this.track + 0.02), y: this.wheel * 0.62, z: a - this.arch - 0.03, rx: 0.12 }, 0.012)); return this }
  plates(front: V, back: V) { return this.soft(this.trim, 0xffffff, 0.5, 0.12, 0.025, { x: front[0], y: front[1], z: front[2] }, 0.01).soft(this.trim, YELLOW, 0.5, 0.12, 0.025, { x: back[0], y: back[1], z: back[2] }, 0.01) }
  pipes(x: number, y: number, z: number, r = 0.055) { pair(s => { this.shine.add(new CylinderGeometry(r, r, 0.26, 14, 1, true), CHROME, { x: s * x, y, z, rx: Math.PI / 2 }); this.trim.add(new CylinderGeometry(r * 0.86, r * 0.86, 0.02, 14), BLACK, { x: s * x, y, z: z - 0.1, rx: Math.PI / 2 }) }); return this }
}
const solid = (p: number[]) => { const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3)); return g }
/** Rows of points as a surface that faces away from the middle of the car. */
function sheet(rows: V[][]) {
  const p: number[] = []
  const tri = (a: V, b: V, c: V) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    p.push(...a, ...((u[1] * v[2] - u[2] * v[1]) * a[0] + (u[2] * v[0] - u[0] * v[2]) * (a[1] - 0.3) > 0 ? [...b, ...c] : [...c, ...b]))
  }
  for (let k = 0; k < rows.length - 1; k++) for (let j = 0; j < rows[k].length - 1; j++) { tri(rows[k][j], rows[k][j + 1], rows[k + 1][j + 1]); tri(rows[k][j], rows[k + 1][j + 1], rows[k + 1][j]) }
  return solid(p)
}

/** Two eyes, looking slightly different ways. */
const eyes = (k: Kit, x: number, y: number, z: number, r: number) => { pair(s => k.ball(k.shine, 0xffffff, r, { x: s * x, y, z }).ball(k.shine, BLACK, r * 0.55, { x: s * (x + r * 0.1), y: y + r * 0.08, z: z + r * 0.62 })) }

const BODIES: Record<Model, (k: Kit) => void> = {
  /** A pickup that used to have a proper job. The flames are hand-painted. */
  maureen(k) {
    k.body({
      z: [-2.2, 2.25], square: 5, lean: 0.06, flare: 0.14, tyre: [0.42, 0.2], axles: AXLES, track: 1, pit: [-2.06, -0.62], floor: 0.62,
      waist: [[-2.2, 0.88], [-1.5, 0.96], [0, 0.92], [1.5, 0.95], [2.25, 0.8]], low: [[-2.2, 0.5], [-1, 0.38], [1, 0.38], [2.25, 0.52]],
      shoulder: [[-2.2, 1.08], [-0.6, 1.1], [0.7, 1.08], [1.6, 1.02], [2.25, 0.9]], deck: [[-2.2, 1.12], [-0.6, 1.14], [0.8, 1.2], [1.6, 1.14], [2.25, 0.98]],
    }).cabin({ z: [-0.66, 1.0], rear: [-0.62, -0.5], height: [[-0.66, 1.14], [-0.5, 1.66], [-0.2, 1.76], [0.3, 1.74], [1.0, 1.18]], base: 0.8, edge: 0.66, screen: [0.36, 0.94], sides: [[-0.42, 0.56]] })
    k.doors(-0.5, 0.62, 0.5).mirrors(0.7, 1.3, CHROME)
    // Flames, from the front wheels back, twice as many as anybody needs.
    for (const [y, c, w] of [[0.84, YELLOW, 0.2], [0.66, 0xff7a2e, 0.17]] as const) k.onSide([[2.0, y], [1.1, y + 0.05], [0.5, y - 0.06], [-0.1, y + 0.07], [-0.7, y + 0.02]], w, k.shine, c).onSide([[1.2, y + 0.1], [0.7, y + 0.16], [0.3, y + 0.14]], w * 0.5, k.shine, c)
    k.onTop([[0.42, 2.1], [0.4, 1.7], [0.52, 1.3], [0.36, 1.08]], 0.2, k.shine, YELLOW).onTop([[0.14, 2.1], [0.16, 1.6], [0.08, 1.2]], 0.16, k.shine, 0xff7a2e)
    // An engine that wouldn't fit, and the pipes from it.
    k.soft(k.trim, 0x3b4048, 0.6, 0.3, 0.7, { y: 1.26, z: 1.46 }, 0.05).soft(k.shine, CHROME, 0.44, 0.34, 0.5, { y: 1.5, z: 1.44 }, 0.06).soft(k.trim, BLACK, 0.36, 0.16, 0.04, { y: 1.54, z: 1.7 }, 0.02); for (const x of [-0.12, 0.12]) k.shine.cylinder(RED, 0.09, 0.1, { x, y: 1.66, z: 1.44 }, 12)
    pair(s => { k.rod([s * 0.78, 0.7, -0.74], [s * 0.78, 2.1, -0.82], 0.09); k.shine.cylinder(BLACK, 0.075, 0.03, { x: s * 0.78, y: 2.09, z: -0.82 }, 12) }); k.rod([-0.7, 1.86, -0.86], [0.7, 1.86, -0.86], 0.045, k.trim, BLACK); pair(s => k.rod([s * 0.7, 1.86, -0.86], [s * 0.76, 1.08, -1.8], 0.045, k.trim, BLACK))
    k.pod(-0.86, 1.92, [0.18, 0.5], 0.13, true)
    k.soft(k.trim, BLACK, 1.1, 0.26, 0.06, { y: 0.78, z: 2.33 }, 0.03); for (let i = 0; i < 7; i++) k.soft(k.shine, CHROME, 0.06, 0.24, 0.05, { x: -0.45 + i * 0.15, y: 0.78, z: 2.36 }, 0.015); k.lamp(k.head, 0.68, 0.82, 2.32, 0.15).soft(k.shine, CHROME, 1.8, 0.18, 0.16, { y: 0.5, z: 2.36 }, 0.05).soft(k.shine, CHROME, 1.8, 0.16, 0.14, { y: 0.52, z: -2.32 }, 0.05)
    pair(s => k.soft(k.tail, 0xffffff, 0.16, 0.34, 0.06, { x: s * 0.74, y: 0.86, z: -2.3 }, 0.03)); k.number([-0.06, 0.34, 'roof'], [0.06, 0.8, 0.25])
  },
  /** A sheep. There was a van under there once. */
  flossie(k) {
    const wool = (x: number, y: number, z: number, r: number) => k.paint.add(new SphereGeometry(r, 12, 9), shade(BODY, 0.93 + ((x * 7 + z * 13 + y * 5) % 1) * 0.07), { x, y, z })
    k.soft(k.paint, BODY, 1.5, 1.3, 3.3, { y: 1.08, z: -0.3 }, 0.5)
    for (const [y, w, l, r, n] of [[0.66, 0.78, 1.72, 0.4, 15], [1.08, 0.86, 1.86, 0.46, 16], [1.52, 0.66, 1.66, 0.45, 14], [1.82, 0.26, 1.2, 0.42, 9]]) for (let i = 0; i < n; i++) { const a = (i + (y * 10 % 2) * 0.25) / n * Math.PI * 2; wool(Math.sin(a) * w, y, -0.3 + Math.cos(a) * l, r * (0.92 + (i % 3) * 0.07)) }
    // Her face, which is where the windscreen should be, and is looking at something behind you.
    k.soft(k.trim, 0x34323a, 0.94, 1.02, 1.0, { y: 1.26, z: 1.86, rx: 0.12 }, 0.34).soft(k.trim, 0x44424c, 0.74, 0.44, 0.3, { y: 0.98, z: 2.36 }, 0.14); eyes(k, 0.27, 1.5, 2.24, 0.17)
    pair(s => { k.soft(k.trim, 0x34323a, 0.62, 0.2, 0.34, { x: s * 0.72, y: 1.5, z: 1.76, rz: -s * 0.42 }, 0.1).soft(k.trim, 0xe79aa6, 0.4, 0.06, 0.2, { x: s * 0.74, y: 1.45, z: 1.92, rz: -s * 0.42 }, 0.03).ball(k.trim, BLACK, 0.045, { x: s * 0.12, y: 1.06, z: 2.52 }) })
    for (const [x, y, z, r] of [[0, 1.94, 1.66, 0.34], [-0.28, 1.86, 1.6, 0.28], [0.28, 1.86, 1.6, 0.28], [0, 1.86, 1.94, 0.24]]) wool(x, y, z, r) // a fringe
    k.trim.add(new SphereGeometry(0.17, 12, 10), YELLOW, { y: 0.62, z: 2.2, sy: 1.1 }).add(new TorusGeometry(0.42, 0.06, 8, 18, Math.PI), RED, { y: 0.78, z: 1.96, rz: Math.PI, rx: -0.3 }) // a bell, not that you'd hear it
    wool(0, 1.32, -2.3, 0.34); k.soft(k.trim, BLACK, 1.5, 0.16, 0.2, { y: 0.42, z: 2.16 }, 0.06); k.lamp(k.head, 0.56, 0.6, 2.22, 0.15); pair(s => k.soft(k.tail, 0xffffff, 0.26, 0.16, 0.08, { x: s * 0.62, y: 0.6, z: -2.44 }, 0.03))
    k.trim.cylinder(BLACK, 0.4, 0.03, { y: 2.2, z: -0.36 }, 24); k.plate([0, 2.24, -0.36], 0.37, true); pair(s => k.trim.cylinder(BLACK, 0.36, 0.03, { x: s * 1.24 + (s < 0 ? 0 : 0.03), y: 1.12, z: -0.36, rz: Math.PI / 2 }, 24)); k.plate([1.29, 1.12, -0.36], 0.33)
  },
  /** A removal van with a wardrobe on the roof, in case it needs to land on something. */
  bernard(k) {
    k.body({
      z: [-2.35, 2.2], square: 14, lean: 0.04, flare: 0.06, tyre: [0.42, 0.2], axles: AXLES, track: 1,
      waist: [[-2.35, 1], [1.4, 1.02], [2.2, 0.94]], low: [[-2.35, 0.46], [-1, 0.38], [1, 0.38], [2.2, 0.48]], shoulder: [[-2.35, 1.86], [0.9, 1.86], [1.5, 1.8], [2.2, 1.18]], deck: [[-2.35, 1.92], [0.9, 1.93], [1.5, 1.88], [2.2, 1.24]],
    })
    k.onTop([[0, 1.52], [0, 2.02]], 1.46, k.shine, SMOKE, false).onTop([[0, 1.5], [0, 2.06]], 0.07, k.paint, BODY, false).onSide([[0.72, 1.46], [1.32, 1.46]], 0.48, k.shine, SMOKE)
    k.onSide([[-2.3, 0.76], [2.1, 0.76]], 0.34, k.shine, CREAM).onSide([[-2.3, 0.98], [2.1, 0.98]], 0.05, k.shine, YELLOW).onSide([[-2.3, 0.54], [2.1, 0.54]], 0.05, k.shine, YELLOW).doors(0.62, 1.42, 0.5).mirrors(1.46, 1.5, BLACK).onSide([[0.5, 1.84], [0.5, 0.48]], 0.03)
    // The wardrobe, and what's holding it on.
    k.soft(k.trim, 0x8a5533, 1.34, 0.62, 2.1, { y: 2.28, z: -0.86 }, 0.05).soft(k.trim, 0x6f4226, 1.46, 0.68, 0.14, { y: 2.28, z: 0.2 }, 0.04).soft(k.trim, 0x6f4226, 1.42, 0.66, 0.1, { y: 2.28, z: -1.9 }, 0.03)
    pair(s => k.soft(k.trim, 0xa56a42, 0.54, 0.04, 1.7, { x: s * 0.31, y: 2.6, z: -0.86 }, 0.02).ball(k.shine, YELLOW, 0.05, { x: s * 0.07, y: 2.65, z: -0.8 }))
    for (const z of [-1.5, -0.3]) { k.soft(k.trim, 0xff9d2e, 1.44, 0.03, 0.1, { y: 2.64, z }, 0.01); pair(s => k.soft(k.trim, 0xff9d2e, 0.03, 0.72, 0.1, { x: s * 0.72, y: 2.28, z }, 0.01)) }
    k.soft(k.trim, BLACK, 1.0, 0.3, 0.06, { y: 0.86, z: 2.28 }, 0.04); for (let i = 0; i < 3; i++) k.soft(k.shine, CHROME, 0.92, 0.04, 0.05, { y: 0.78 + i * 0.09, z: 2.31 }, 0.01); k.lamp(k.head, 0.7, 0.88, 2.28, 0.17).soft(k.shine, CHROME, 1.98, 0.2, 0.18, { y: 0.48, z: 2.3 }, 0.05).soft(k.shine, CHROME, 1.98, 0.18, 0.16, { y: 0.5, z: -2.46 }, 0.05)
    pair(s => k.soft(k.tail, 0xffffff, 0.14, 0.42, 0.06, { x: s * 0.84, y: 0.92, z: -2.46 }, 0.03).rod([s * 1.0, 0.5, 0.5], [s * 1.0, 2.5, 0.5], 0.08)); k.onTop([[0, -2.3], [0, -2.34]], 1.4)
    k.plate([1.09, 1.4, -0.9], 0.36).plate([0, 1.99, 0.86], 0.34, true)
  },
  /** A shark. It has to keep moving. */
  nibbles(k) {
    k.body({
      z: [-2.3, 2.5], square: 2.6, lean: 0.1, flare: 0.06, tyre: [0.42, 0.2], axles: AXLES, track: 1,
      waist: [[-2.3, 0.26], [-1.6, 0.6], [-0.4, 0.92], [0.8, 0.96], [1.7, 0.86], [2.5, 0.42]], low: [[-2.3, 0.86], [-1.4, 0.5], [0, 0.36], [1.4, 0.4], [1.9, 0.66], [2.5, 0.92]],
      shoulder: [[-2.3, 1.06], [-1.2, 1.12], [0.4, 1.16], [1.6, 1.12], [2.5, 1.06]], deck: [[-2.3, 1.18], [-1.2, 1.42], [0.2, 1.66], [1.4, 1.5], [2.5, 1.16]],
    })
    k.onSide([[-1.9, 0.62], [-0.6, 0.6], [1.5, 0.62]], 0.3, k.shine, 0xeef3f4).onTop([[0, 0.72], [0, 1.24]], 1.1, k.shine, SMOKE, false).onTop([[0, 0.7], [0, 1.26]], 0.05, k.paint, BODY, false) // a windscreen
    const fin = (pts: [number, number][], x: number, thick: number, place: Place = {}) => { const g: V[] = pts.map(([z, y]) => [0, y, z]), p: number[] = []; for (let i = 1; i < g.length - 1; i++) for (const s of [-1, 1]) { const q: V[] = [g[0], g[i], g[i + 1]].map(([, y, z], n) => [s * thick * (n === 0 ? 1 : 0.5), y, z]); p.push(...q[0], ...(s > 0 ? [...q[2], ...q[1]] : [...q[1], ...q[2]])) } for (let i = 0; i < g.length; i++) { const a = g[i], b = g[(i + 1) % g.length], w = thick * 0.5; p.push(-w, a[1], a[2], w, a[1], a[2], w, b[1], b[2], -w, a[1], a[2], w, b[1], b[2], -w, b[1], b[2], w, a[1], a[2], -w, a[1], a[2], w, b[1], b[2], -w, a[1], a[2], -w, b[1], b[2], w, b[1], b[2]) } k.paint.add(solid(p), shade(BODY, 0.94), { x, ...place }) }
    fin([[-0.35, 1.5], [0.55, 1.6], [-0.2, 2.2], [-0.72, 2.56], [-0.66, 2.05]], 0, 0.16) // the bit you see first
    fin([[-2.05, 1.05], [-1.9, 1.3], [-2.5, 2.05], [-2.95, 2.3], [-2.62, 1.2], [-2.84, 0.5], [-2.5, 0.66]], 0, 0.13) // the bit you see last
    pair(s => { fin([[0, 0], [0.7, 0], [0.12, 0.9], [-0.24, 0.96]], s * 0.9, 0.12, { y: 0.74, z: 0.1, rz: -s * 1.95 }); for (let i = 0; i < 3; i++) k.onSide([[0.74 - i * 0.2, 1.1], [0.66 - i * 0.2, 0.78]], 0.045) })
    // Its mouth. All its own teeth, and some of somebody else's.
    k.soft(k.trim, 0x9e2b34, 1.16, 0.34, 0.6, { y: 0.74, z: 2.14, rx: -0.3 }, 0.14); for (let i = 0; i < 9; i++) { const u = (i - 4) / 4, z = 2.5 - u * u * 0.44; k.shine.cone(0xffffff, 0.085, 0.24, { x: u * 0.56, y: 0.98, z, rx: Math.PI }, 6); if (i % 2) k.shine.cone(0xffffff, 0.08, 0.2, { x: u * 0.54, y: 0.52, z: z - 0.1 }, 6) }
    eyes(k, 0.66, 1.3, 1.72, 0.15); k.lamp(k.head, 0.5, 0.42, 2.3, 0.14).soft(k.trim, BLACK, 1.5, 0.14, 0.18, { y: 0.4, z: 2.2 }, 0.05); pair(s => k.soft(k.tail, 0xffffff, 0.24, 0.12, 0.08, { x: s * 0.34, y: 0.98, z: -2.2, ry: s * 0.5 }, 0.03).rod([s * 0.62, 0.7, -0.9], [s * 0.82, 1.5, -1.5], 0.08))
    k.number([-0.9, 0.24, 'body'], [-0.34, 0.86, 0.26])
  },
}

/** A different wheel for each: how many spokes, how wide each is, and its colour. */
const WHEELS: Record<Model, [spokes: number, wide: number, colour: number]> = { maureen: [5, 0.2, 0xffbe3d], flossie: [8, 0.12, 0xf27fb2], bernard: [6, 0.18, 0xf3ead6], nibbles: [3, 0.3, 0xe9edf0] }
/** How big they are (m), and how far the body rides above where it was built to. */
const RADIUS = 0.86, HALF = 0.42, RIDE = 0.78
/** A tractor tyre that got promoted. */
function wheel([spokes, wide, colour]: typeof WHEELS[Model]) {
  const b = new Batch(), lay = { rz: Math.PI / 2 }, r = RADIUS, h = HALF, hub = r * 0.52, spin = (c: number, p: [r: number, x: number][]) => b.add(new LatheGeometry(p.map(([u, x]) => new Vector2(u, x)), 30), c, lay)
  spin(0x1d1e23, [[hub * 1.08, -h * 0.8], [r * 0.74, -h * 0.98], [r * 0.9, -h * 0.94], [r * 0.95, -h * 0.72], [r * 0.95, h * 0.72], [r * 0.9, h * 0.94], [r * 0.74, h * 0.98], [hub * 1.08, h * 0.8]])
  for (let i = 0; i < 15; i++) pair(s => { const a = (i + (s > 0 ? 0.5 : 0)) / 15 * Math.PI * 2; b.box(0x30313a, h * 1.0, 0.1, r * 0.16, { x: s * h * 0.46, y: Math.cos(a) * r * 0.93, z: Math.sin(a) * r * 0.93, rx: a, ry: 0 }) }) // lugs
  pair(s => { spin(colour, s < 0 ? [[hub * 0.9, h * 0.42], [hub * 0.96, h * 0.78], [hub * 1.1, h * 0.86]] : [[hub * 1.1, -h * 0.86], [hub * 0.96, -h * 0.78], [hub * 0.9, -h * 0.42]]); b.cylinder(CHROME, hub * 0.26, h * 0.9, { rz: s * -Math.PI / 2 }, 12); b.cylinder(0x2b2c33, hub * 0.94, 0.04, { x: s * h * 0.36, rz: Math.PI / 2 }, 24) })
  for (let i = 0; i < spokes; i++) pair(s => { const a = i / spokes * Math.PI * 2; b.box(colour, 0.05, hub * 0.98, wide, { x: s * h * 0.6, rx: a }) })
  return toCreasedNormals(b.geometry(), 0.7)
}
/** What holds it all together: rails and springs under the body, and an axle that goes up and down with the wheels. */
const chassis = once(() => {
  const k = new Kit()
  pair(s => { k.rod([s * 0.5, 0.18, -2], [s * 0.5, 0.18, 2], 0.07, k.trim, BLACK); for (const z of AXLES) for (const o of [-0.34, 0.34]) k.rod([s * 0.62, 0.42, z + o * 0.6], [s * 0.88, -RIDE + RADIUS + 0.02, z + o], 0.1, k.shine, YELLOW).rod([s * 0.6, 0.46, z + o * 0.6], [s * 0.89, -RIDE + RADIUS, z + o], 0.05).rod([s * 0.5, 0.12, 0], [s * 0.6, -RIDE + RADIUS - 0.08, z], 0.045, k.trim, 0x3b4048) })
  return toCreasedNormals(k.trim.geometry(), 0.7)
})
const springs = once(() => {
  const b = new Batch(), k = new Kit()
  for (const z of AXLES) pair(s => { for (const o of [-0.34, 0.34]) { k.rod([s * 0.62, 0.42, z + o * 0.6], [s * 0.88, -RIDE + RADIUS + 0.02, z + o], 0.05); for (let i = 0; i < 6; i++) { const u = i / 5; k.ring(k.shine, YELLOW, 0.1, 0.026, { x: s * mix(0.64, 0.86, u), y: mix(0.36, -RIDE + RADIUS + 0.1, u), z: z + mix(o * 0.6, o, u), rx: Math.PI / 2, rz: 0 }) } } }); void b
  return k.shine.geometry()
})
const axle = once(() => { const b = new Batch(); b.cylinder(0x3b4048, 0.1, CAR.track * 2, { x: CAR.track, rz: Math.PI / 2 }, 10).blob(0x4a505a, 0.26, { sx: 1.1 }, 1).box(CHROME, 0.3, 0.06, 0.3, { y: 0.2 }); return b.geometry() })
function once<T>(make: () => T) { let v: T | undefined; return () => v ??= make() }

interface Built { paint: BufferGeometry; trim: BufferGeometry; shine: BufferGeometry; glass: BufferGeometry; head: BufferGeometry; tail: BufferGeometry; badges: BufferGeometry; wheel: BufferGeometry }
const built = new Map<Model, Built>() // each car is only made once; its colour and number are added when it's drawn
function build(id: Model) {
  let c = built.get(id)
  if (!c) {
    const k = new Kit(), smooth = (b: Batch) => toCreasedNormals(b.geometry(), 0.62)
    BODIES[id](k)
    const badges = solid(k.badges.p); badges.setAttribute('uv', new BufferAttribute(new Float32Array(k.badges.uv), 2)); badges.computeVertexNormals()
    built.set(id, c = { paint: smooth(k.paint), trim: smooth(k.trim), shine: smooth(k.shine), glass: smooth(k.glass), head: k.head.geometry(), tail: k.tail.geometry(), badges, wheel: wheel(WHEELS[id]) })
  }
  return c
}
const flames = (() => { let g: BufferGeometry | undefined; return () => {
  if (!g) { const b = new Batch(); pair(s => b.cone(0xffd27a, 0.17, 1.7, { x: s * 0.5, y: 0.5, z: -2.2, rx: -Math.PI / 2 }, 9).cone(0xff7a3d, 0.25, 1.05, { x: s * 0.5, y: 0.5, z: -2.2, rx: -Math.PI / 2 }, 9)); g = b.geometry() }
  return g
} })()

/** What each surface does to the bodywork: the colour of it, how much sticks each second, and how dirty it can make a car. Water washes it off again. */
export const GRIME: Record<Surface, { colour: number; rate: number; most: number }> = {
  mud: { colour: 0x452b18, rate: 0.05, most: 1 }, dirt: { colour: 0x8a5a38, rate: 0.022, most: 0.7 }, sand: { colour: 0xcda06a, rate: 0.02, most: 0.6 }, grass: { colour: 0x6a5a34, rate: 0.016, most: 0.55 }, tarmac: { colour: 0, rate: 0, most: 0 },
}
/** How dirty a car is after a moment on a surface, 0 to 1. More sticks when it's sideways, and nothing in the air. */
export function soil(dirt: number, on: Surface, speed: number, slide: number, dt: number) {
  const { rate, most } = GRIME[on], more = rate * Math.min(1, speed / 12) * dt
  return Math.max(dirt, Math.min(most, dirt + more * (1 + slide)))
}
/** Paint that gets dirty in splodges, from the sills up and most at the back. Every part of one car shares its `dirt`; `thick` is how well it covers. */
interface Dirt { level: { value: number }; colour: { value: Color } }
function dirty<T extends MeshPhongMaterial | MeshLambertMaterial>(m: T, { level, colour }: Dirt, thick: number) {
  m.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { uDirt: level, uGrime: colour, uThick: { value: thick } })
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position;')
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vSpot; uniform float uDirt, uThick; uniform vec3 uGrime;
      float speck(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.55); }
      float lump(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 e = vec2(0., 1.);
        return mix(mix(mix(speck(i), speck(i + e.yxx), f.x), mix(speck(i + e.xyx), speck(i + e.yyx), f.x), f.y), mix(mix(speck(i + e.xxy), speck(i + e.yxy), f.x), mix(speck(i + e.xyy), speck(i + e.yyy), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      if (uDirt > .001) {
        float splat = lump(vSpot * 5.) * .6 + lump(vSpot * 14.) * .4, reach = uDirt * 1.42 - max(0., vSpot.y - .4) * .56 - vSpot.z * .07;
        diffuseColor.rgb = mix(diffuseColor.rgb, uGrime * (.78 + .44 * splat), smoothstep(-.06, .06, reach - splat) * uThick);
      }`)
  }
  return m
}
const trim = flat(), shine = new MeshPhongMaterial({ vertexColors: true, specular: 0x9a9a9a, shininess: 70 }), glass = new MeshPhongMaterial({ vertexColors: true, specular: 0xffffff, shininess: 110, transparent: true, opacity: 0.66, depthWrite: false })
const lamps = new MeshBasicMaterial({ color: 0xfff2cf }), fire = new MeshBasicMaterial({ vertexColors: true }), lift = new Color(0xffffff), tint = new Color()
/** Cars are lifted and warmed at night, so that they still stand out. Goes for every car made after it. */
export const vehicleMood = (glow: number) => { lift.setRGB(1 + glow * 2, 1 + glow * 1.5, 1 + glow * 0.8); for (const m of [trim, shine, glass]) m.color.copy(lift) }

/** The middle of the truck, which it turns round in the air (m above the ground). */
const MIDDLE = 1.35
/** Gets dirty, bounces, leans, stands up on its back wheels, and lets each wheel find its own way over whatever is under it. */
export class CarModel {
  readonly root = new Group()
  private rig = new Group()
  private body = new Group()
  private wheels: Group[]
  private axles: Mesh[]
  private own: Material[]
  private dirt: Dirt = { level: { value: 0 }, colour: { value: new Color() } }
  private grime = new Color()
  private tail: MeshBasicMaterial
  private flames: Mesh
  private spin = 0; private last = 0
  /** How far the body has sunk on its springs, and leaned each way, and how fast. */
  private sag = [0, 0, 0]; private rate = [0, 0, 0]
  private travel = [0, 0, 0, 0]
  constructor(def: CarDef, colour: number, number: number) {
    const c = build(def.id), { dirt } = this, coat = dirty(new MeshPhongMaterial({ vertexColors: true, color: new Color(colour).multiply(lift), specular: def.id === 'flossie' ? 0 : 0x6a6a6a, shininess: 55 }), dirt, 0.92)
    const badge = dirty(new MeshLambertMaterial({ map: roundel(number), alphaTest: 0.5, color: lift }), dirt, 0.3), plastic = dirty(trim.clone(), dirt, 0.7), stripes = dirty(shine.clone(), dirt, 0.92) // the number stays readable
    this.tail = new MeshBasicMaterial({ color: 0x7a1d1a }); this.own = [coat, badge, plastic, stripes, this.tail]
    const add = (g: BufferGeometry, m: Mesh['material'], cast = true) => { const o = new Mesh(g, m); o.castShadow = cast; o.receiveShadow = cast; this.body.add(o); return o }
    add(c.paint, coat); add(c.trim, plastic); add(c.shine, stripes); add(c.badges, badge, false).receiveShadow = true; add(c.head, lamps, false); add(c.tail, this.tail, false); if (c.glass.attributes.position.count) add(c.glass, glass, false)
    add(chassis(), plastic); add(springs(), stripes, false); this.flames = add(flames(), fire, false); this.flames.visible = false
    this.wheels = AXLES.flatMap(z => [-1, 1].map(s => {
      const pivot = new Group(), m = new Mesh(c.wheel, plastic)
      m.castShadow = m.receiveShadow = true; pivot.add(m); pivot.position.set(s * CAR.track, RADIUS, z); return pivot
    }))
    this.axles = AXLES.map(z => { const m = new Mesh(axle(), plastic); m.position.set(0, RADIUS, z); return m })
    this.body.position.y = RIDE; this.rig.position.y = -MIDDLE; this.rig.add(this.body, ...this.wheels, ...this.axles); this.root.position.y = MIDDLE; this.root.add(this.rig)
  }
  update(c: Car, dt: number, time: number) {
    const push = dt ? Math.max(-40, Math.min(40, (c.v - this.last) / dt)) : 0, { sag, rate, travel } = this, free = c.flying || c.over > 0
    this.last = c.v
    const raise = c.over > 0 ? 0 : Math.sin(Math.abs(c.lift)) * CAR.axle, sin = Math.sin(c.yaw), cos = Math.cos(c.yaw)
    this.root.position.set(c.x, c.y + MIDDLE + raise, c.z); this.root.rotation.set(-c.tilt, c.yaw, -c.bank, 'YXZ')
    // Springs: down on landing, back on the throttle, and out in the corners. Each is pulled to where it wants to be, and overshoots.
    const lean = Math.sin(c.way - c.yaw) * 0.16 + c.steer * Math.min(1, Math.abs(c.v) / 12) * (free ? 0 : 0.1), want = [free ? 0.12 : 0, -push * 0.0045, lean], n = Math.max(1, Math.ceil(dt * 120))
    for (let k = 0; k < n; k++) for (let i = 0; i < 3; i++) { rate[i] += ((want[i] - sag[i]) * 150 - rate[i] * 8.5) * dt / n; sag[i] += rate[i] * dt / n }
    sag[0] = Math.max(-0.42, Math.min(0.3, sag[0]))
    const rattle = free || c.surface === 'tarmac' ? 0 : Math.sin(time * 47 + c.x) * Math.min(0.03, Math.abs(c.v) * 0.0013)
    this.body.rotation.set(sag[1], 0, sag[2]); this.body.position.y = RIDE + sag[0] + rattle
    // Each wheel goes to the ground under it, as far as its spring will let it.
    const ease = dt ? 1 - Math.exp(-20 * dt) : 1, st = Math.sin(c.tilt), sb = Math.sin(c.bank)
    this.wheels.forEach((w, i) => {
      const u = i > 1 ? 1 : -1, v = i % 2 ? 1 : -1 // v is towards +x, which is the left
      let to = -0.3
      if (!free) { const x = c.x + sin * u * CAR.axle + cos * v * CAR.track, z = c.z + cos * u * CAR.axle - sin * v * CAR.track; to = Math.max(-0.35, Math.min(0.5, c.ground(x, z) - (c.y + raise + st * u * CAR.axle - sb * v * CAR.track))) }
      travel[i] += (to - travel[i]) * ease; w.position.y = RADIUS + travel[i]
      w.rotation.y = i > 1 ? -c.steer * 0.42 : c.steer * 0.12; w.children[0].rotation.x = this.spin // the back ones steer a bit as well
    })
    this.axles.forEach((a, i) => { const l = travel[i * 2], r = travel[i * 2 + 1]; a.position.y = RADIUS + (l + r) / 2; a.rotation.z = Math.atan2(r - l, CAR.track * 2) })
    this.spin += (c.flying ? c.v + (c.throttle ? 14 : 0) : c.v) * dt / RADIUS
    if (!free) { // new dirt covers the old, a bit at a time
      const { level, colour } = this.dirt, before = level.value, { rate: more, most, colour: fresh } = GRIME[c.surface]
      level.value = soil(before, c.surface, Math.abs(c.v), c.slide, dt)
      if (more > 0 && before < most + 0.1) this.grime.lerp(tint.set(fresh), before < 0.02 ? 1 : Math.min(1, more * 2.5 * dt / before))
      colour.value.copy(this.grime).multiply(lift)
    }
    this.tail.color.set(c.v < -0.2 ? 0xffffff : c.braking ? 0xff4a3a : 0x7a1d1a)
    this.flames.visible = c.boosting; if (c.boosting) this.flames.scale.set(1, 1, 1 + 0.08 * Math.sin(time * 70))
  }
  /** Down on its springs, as hard as it landed (m/s). */
  thump(by: number) { this.rate[0] -= Math.min(7, by * 0.42) }
  dispose() { for (const m of this.own) m.dispose() } // the shapes are shared, and stay
}
