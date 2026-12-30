import { KINDS, SURFACES } from './Arenas.ts'
import type { ArenaDef, Kind, Ramp } from './Arenas.ts'

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
/** An angle between -π and π. */
export const wrap = (a: number) => { a %= Math.PI * 2; return a > Math.PI ? a - Math.PI * 2 : a < -Math.PI ? a + Math.PI * 2 : a }
const RAD = Math.PI / 180

/** Something to drive over. `high` is how tall it is now, and `at` is when it was hit (s), or 0. */
export interface Junk { kind: Kind; name: string; prize: boolean; x: number; z: number; yaw: number; high: number; hit: boolean; points: number }
export interface Slope { kind: Ramp[0]; x: number; z: number; yaw: number; long: number; wide: number; high: number }

/** The corners are rounded this much, and the floor curls up to the wall over the last few metres (m). */
export const CORNER = 22, CURL = { wide: 9, high: 2.6 }
/** The sides of the ramps are banks of earth this wide (m). */
export const BANK = 1.6
/** How high a ramp is, `t` of the way along it (0 to 1), as a share of its height. */
export const profile = (kind: Ramp[0], t: number) => {
  if (t < 0 || t > 1) return 0
  if (kind === 'kick') return t ** 1.55
  const u = Math.min(t, 1 - t) / 0.36
  return u >= 1 ? 1 : u * u * (3 - 2 * u)
}

/** The floor of an arena, everything on it, and how flat that is so far. */
export class Arena {
  readonly def: ArenaDef
  readonly ramps: Slope[]
  readonly junk: Junk[]
  readonly start: { x: number; z: number; yaw: number }
  constructor(def: ArenaDef) {
    this.def = def
    this.ramps = def.ramps.map(([kind, x, z, turn, long, wide, high]) => ({ kind, x, z, yaw: turn * RAD, long, wide, high }))
    this.start = { x: def.start[0], z: def.start[1], yaw: def.start[2] * RAD }
    const item = (kind: Kind, x: number, z: number, turn: number, prize = ''): Junk => ({ kind, name: prize || KINDS[kind].name, prize: !!prize, x, z, yaw: turn * RAD, high: KINDS[kind].high, hit: false, points: prize ? 2500 : KINDS[kind].points })
    this.junk = def.junk.flatMap(([kind, x, z, turn, count = 1, dx = 0, dz = 0]) => Array.from({ length: count }, (_, i) => item(kind, x + dx * i, z + dz * i, turn)))
    const [name, kind, x, z, turn] = def.prize; this.junk.push(item(kind, x, z, turn, name))
  }
  /** Puts everything back the way it was found. */
  reset() { for (const j of this.junk) { j.high = KINDS[j.kind].high; j.hit = false } }
  /** How far it is to the wall (m), less than 0 outside. */
  inside(x: number, z: number) {
    const [a, b] = this.def.half, u = Math.abs(x) - (a - CORNER), v = Math.abs(z) - (b - CORNER)
    return CORNER - Math.hypot(Math.max(u, 0), Math.max(v, 0)) - Math.min(Math.max(u, v), 0)
  }
  /** The floor without the ramps: mounds, and the curl at the edge. */
  floor(x: number, z: number) {
    let y = 0
    for (const [mx, mz, r, high] of this.def.mounds) { const d = Math.hypot(x - mx, z - mz) / r; if (d < 1) y = Math.max(y, high * (0.5 + 0.5 * Math.cos(d * Math.PI))) }
    const edge = 1 - clamp(this.inside(x, z) / CURL.wide, 0, 1)
    return y + CURL.high * edge ** 2
  }
  /** How high a ramp is at a point, with its banks. */
  slope(r: Slope, x: number, z: number) {
    const dx = x - r.x, dz = z - r.z, sin = Math.sin(r.yaw), cos = Math.cos(r.yaw), along = dx * sin + dz * cos, across = Math.abs(dx * cos - dz * sin) - r.wide / 2
    if (across > BANK) return 0
    return r.high * profile(r.kind, along / r.long + 0.5) * (across <= 0 ? 1 : 1 - across / BANK)
  }
  /** The ground, without anything that's parked on it. */
  land(x: number, z: number) { let y = this.floor(x, z); for (const r of this.ramps) y = Math.max(y, this.slope(r, x, z)); return y }
  /** The highest thing at a point, above the ground, as it is now. The edges slope a little. */
  on(x: number, z: number): { high: number; item?: Junk } {
    let high = 0, item: Junk | undefined
    for (const j of this.junk) {
      const edge = this.edge(j, x, z)
      if (edge < 0) continue
      const h = j.high * Math.min(1, 0.4 + edge * 1.4)
      if (h > high) { high = h; item = j }
    }
    return { high, item }
  }
  /** How far inside something a point is (m), less than 0 outside. */
  edge(j: Junk, x: number, z: number) {
    const { wide, long } = KINDS[j.kind], dx = x - j.x, dz = z - j.z, sin = Math.sin(j.yaw), cos = Math.cos(j.yaw)
    return Math.min(wide / 2 - Math.abs(dx * cos - dz * sin), long / 2 - Math.abs(dx * sin + dz * cos))
  }
  get feel() { return SURFACES[this.def.surface] }
}
