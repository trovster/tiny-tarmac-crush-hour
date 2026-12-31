import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3 } from 'three'
import type { Material } from 'three'
import { BANK, CORNER, CURL, profile } from '../game/Arena'
import type { Arena, Junk, Slope } from '../game/Arena'
import { KINDS } from '../game/Arenas'
import type { Look, Surface } from '../game/Arenas'
import { Batch, flat, Grid, seeded, shade } from '../Shapes'
import type { Colour } from '../Shapes'
import { redTruck } from '../models'
import { COLOURS, MODELS, wreckage } from './junk'
import { SCENES } from './scenes'

const YELLOW = 0xffbe3d, INK = 0x26272d, RED = 0xd8352c, WHITE = 0xf3ead6
export const EARTH: Record<Surface, { floor: number; dark: number; ramp: number }> = {
  grass: { floor: 0x8fb157, dark: 0x6d8f42, ramp: 0xa87f52 }, tarmac: { floor: 0x83848f, dark: 0x6c6d78, ramp: 0x9a8f80 }, dirt: { floor: 0xb58258, dark: 0x976844, ramp: 0xc6935f },
  sand: { floor: 0xecc98a, dark: 0xd9b06d, ramp: 0xd9a864 }, mud: { floor: 0xa5805f, dark: 0x846247, ramp: 0xb98d62 },
}
/** How the edge is dressed: rows of seats, and the colours of the wall and of the ground outside. */
const EDGE: Record<Look, { rows: number; seats: number[]; outside: number }> = {
  farm: { rows: 3, seats: [0xd9b45f, 0xcda650], outside: 0x86a84f }, airport: { rows: 4, seats: [0x4b6fa5, 0x5a80b8], outside: 0x7c7d88 }, scrap: { rows: 3, seats: [0x8f6a50, 0xa07a5c], outside: 0x9a7452 },
  beach: { rows: 4, seats: [0x7fc4d8, 0xf3ead6], outside: 0xe8c484 }, roadworks: { rows: 3, seats: [0xe0803a, 0xc96d2c], outside: 0x74604c }, stadium: { rows: 7, seats: [0xd8352c, 0x3b4a78], outside: 0x3a3448 },
}
const ADS = ['CRUSH HOUR', 'YOU BEND IT, WE MEND IT', 'PARK ON ANYTHING', 'DENTS WELCOME', 'BUMPER SALE', 'NO CLAIMS BONUS', 'WHEELY GOOD TYRES', 'IT’LL BUFF OUT']
export interface Around { x: number; z: number; nx: number; nz: number }
export interface Kit { solid: Grid; glow: Batch; rand: () => number; stage: Arena; at: (a: Around, off: number) => { x: number; z: number; yaw: number }; ring: Around[]; world: World }

/** Everything in an arena that isn't a truck. */
export class World {
  readonly root = new Group()
  readonly stage: Arena
  private crowd: InstancedMesh[] = []
  private items: { junk: Junk; whole: Mesh; bits?: Mesh; seen: number }[] = []
  /** Things that move by themselves. */
  readonly moving: ((time: number) => void)[] = []
  private glowing = new MeshBasicMaterial({ vertexColors: true })
  private pools: Mesh[] = []
  private constructor(stage: Arena) { this.stage = stage }

  /** Builds an arena in slices of a few milliseconds, so that it can go up while something else is on the screen. */
  static *build(stage: Arena): Generator<void, World> {
    const w = new World(stage), { def } = stage, rand = seeded(def.id.length * 911 + 37), ring = around(stage)
    const kit: Kit = { solid: new Grid(60), glow: new Batch(), rand, stage, ring, world: w, at: (a, off) => ({ x: a.x + a.nx * off, z: a.z + a.nz * off, yaw: Math.atan2(-a.nx, -a.nz) }) }
    yield* w.ground(rand)
    for (const r of stage.ramps) w.ramp(kit, r)
    yield
    w.edge(kit); yield
    yield* SCENES[def.look](kit)
    const t = kit.at(ring[Math.floor(ring.length * 0.62)], 17 + EDGE[def.look].rows * 1.5); redTruck(kit.solid.put(t, t.yaw)) // it came to watch
    stage.junk.forEach((junk, i) => w.item(junk, i, rand)); yield
    for (const m of kit.solid.meshes(flat())) { w.root.add(m); yield }
    const lit = kit.glow.mesh(w.glowing, false); lit.receiveShadow = false; w.root.add(lit)
    return w
  }
  /** The floor, as one sheet, with what the weather and everybody's wheels have done to it painted on. */
  private *ground(rand: () => number): Generator<void> {
    const { stage } = this, { def } = stage, [a, b] = def.half, { floor, dark } = EARTH[def.surface], step = 1.25, nx = Math.ceil((a * 2 + 4) / step), nz = Math.ceil((b * 2 + 4) / step), n = (nx + 1) * (nz + 1)
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), index: number[] = [], light = new Color(floor), deep = new Color(dark), c = new Color(), lumps = Array.from({ length: 60 }, () => [(rand() - 0.5) * a * 2, (rand() - 0.5) * b * 2, 4 + rand() * 9, rand() - 0.3])
    for (let i = 0, k = 0; i <= nz; i++) {
      for (let j = 0; j <= nx; j++, k++) {
        const x = (j - nx / 2) * step, z = (i - nz / 2) * step, inside = stage.inside(x, z)
        let worn = 0; for (const [lx, lz, r, amount] of lumps) { const d = Math.hypot(x - lx, z - lz) / r; if (d < 1) worn += (1 - d) * amount }
        for (const r of stage.ramps) { const dx = x - r.x, dz = z - r.z, along = dx * Math.sin(r.yaw) + dz * Math.cos(r.yaw), across = Math.abs(dx * Math.cos(r.yaw) - dz * Math.sin(r.yaw)); if (across < 3.4 && along < 0 && along > -r.long / 2 - 20) worn += 0.7 * (1 - Math.abs(across - 1.4) / 2) } // the way in
        c.copy(light).lerp(deep, Math.min(1, Math.max(0, worn * 0.8 + 0.18 + (inside < CURL.wide ? 0.4 * (1 - inside / CURL.wide) : 0)))).multiplyScalar(0.97 + rand() * 0.06)
        pos.set([x, stage.floor(x, z), z], k * 3); col.set([c.r, c.g, c.b], k * 3)
        if (i && j && inside > -3) { const q = k - nx - 1; index.push(q - 1, k - 1, k, q - 1, k, q) }
      }
      if (i % 12 === 0) yield
    }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('color', new BufferAttribute(col, 3)); g.setIndex(index); g.computeVertexNormals()
    const m = new Mesh(g, flat()); m.receiveShadow = true; this.root.add(m)
    const out = new Mesh(new PlaneGeometry(900, 900).rotateX(-Math.PI / 2), new MeshLambertMaterial({ color: EDGE[def.look].outside })); out.position.y = -0.06; out.receiveShadow = true; this.root.add(out)
    if (def.surface === 'tarmac') this.bays()
  }
  /** Parking bays, for anybody who still wants one. */
  private bays() {
    const b = new Batch()
    for (const r of this.stage.def.junk) { const [, x, z, turn, count = 1, dx = 0, dz = 0] = r; if (turn % 90) continue; for (let i = 0; i <= count; i++) b.quad(0xd9d4c6, turn % 180 ? 5 : 0.14, turn % 180 ? 0.14 : 5, x + dx * (i - 0.5), z + dz * (i - 0.5), 0.03) }
    const m = b.mesh(flat(), false); this.root.add(m)
  }
  /** Packed earth with boards down the middle, and stripes where the ground stops. */
  private ramp({ solid }: Kit, r: Slope) {
    const { stage } = this, { ramp } = EARTH[stage.def.surface], b = solid.put(r, r.yaw), n = 18, w = r.wide / 2
    const at = (i: number) => { const t = i / n, z = (t - 0.5) * r.long; return { z, y: r.high * profile(r.kind, t) + 0.02 } }
    const quad = (c: Colour, p: number[][]) => { const g = new BufferGeometry(), [q, s, t, u] = p; g.setAttribute('position', new BufferAttribute(new Float32Array([...q, ...s, ...t, ...q, ...t, ...u]), 3)); b.add(g, c) }
    for (let i = 0; i < n; i++) {
      const p = at(i), q = at(i + 1), last = r.kind === 'kick' && i > n - 4, tint = 0.92 + (i % 2) * 0.08
      quad(last ? (i % 2 ? RED : 0xffffff) : shade(ramp, tint), [[-w, p.y, p.z], [-w, q.y, q.z], [w, q.y, q.z], [w, p.y, p.z]])
      if (!last) for (const x of [-w * 0.42, w * 0.42]) quad(shade(0xd8b27a, tint), [[x - 0.8, p.y + 0.03, p.z], [x - 0.8, q.y + 0.03, q.z], [x + 0.8, q.y + 0.03, q.z], [x + 0.8, p.y + 0.03, p.z]])
      const side = shade(ramp, 0.78)
      quad(side, [[-w - BANK, 0, p.z], [-w - BANK, 0, q.z], [-w, q.y, q.z], [-w, p.y, p.z]]); quad(side, [[w, p.y, p.z], [w, q.y, q.z], [w + BANK, 0, q.z], [w + BANK, 0, p.z]])
    }
    if (r.kind !== 'kick') return
    const z = r.long / 2, h = r.high
    // The back: one bank of mud from side to side, dented here and there. The edges stay straight, to meet the sides.
    const mud = shade(ramp, 0.6).lerp(new Color(0x5e3f28), 0.6), rand = seeded(Math.round(r.long * r.wide * h) + 7), across = 9, up = 5
    const lumps = Array.from({ length: up + 1 }, (_, v) => Array.from({ length: across + 1 }, (_, u) => {
      const edge = !u || !v || u === across || v === up, y = h * (v + (edge ? 0 : (rand() - 0.5) * 0.6)) / up, x = (u + (edge ? 0 : (rand() - 0.5) * 0.6)) / across * 2 - 1
      return [x * (w + BANK * (1 - y / h)), y, z - (edge ? 0 : rand() * 0.4)]
    }))
    for (let v = 0; v < up; v++) for (let u = 0; u < across; u++) quad(shade(mud, 0.86 + rand() * 0.26), [lumps[v][u], lumps[v][u + 1], lumps[v + 1][u + 1], lumps[v + 1][u]])
    for (let i = 0; i < 7; i++) b.box(i % 2 ? YELLOW : INK, r.wide / 7, 0.7, 0.1, { x: -w + (i + 0.5) * r.wide / 7, y: h - 0.78, z: z + 0.02 })
    for (const s of [-1, 1]) b.box(INK, 0.14, h + 1.5, 0.14, { x: s * (w - 0.1), z: z + 0.1 }).box(s > 0 ? YELLOW : RED, 0.9, 0.55, 0.05, { x: s * (w - 0.1) + 0.5, y: h + 0.9, z: z + 0.1 })
  }
  /** The wall with its adverts, the seats, and everybody in them. */
  private edge({ ring, rand, at, solid }: Kit) {
    const { look } = this.stage.def, { rows, seats } = EDGE[look], n = ring.length, people: { x: number; y: number; z: number; yaw: number }[] = [], first = CURL.high
    const strip = new Batch(), wall = (c: Colour, a: Around, b: Around, off: number, y: number, h: number, deep = 0.3) => {
      const p = at(a, off), q = at(b, off), l = Math.hypot(q.x - p.x, q.z - p.z); strip.box(c, deep, h, l + 0.1, { x: (p.x + q.x) / 2, y, z: (p.z + q.z) / 2, ry: Math.atan2(q.x - p.x, q.z - p.z) })
    }
    for (let i = 0; i < n; i++) {
      const a = ring[i], b = ring[(i + 1) % n], stripe = i % 2
      wall(stripe ? RED : 0xffffff, a, b, 0.2, first - 0.5, 0.62, 0.5); wall(INK, a, b, 0.5, first - 2.6, 3.8)
      for (let r = 0; r < rows; r++) wall(shade(seats[(Math.floor(i / 3) + r) % seats.length], 0.94 + (r % 2) * 0.1), a, b, 3 + r * 1.35, 0, first + 0.5 + r * 0.85, 1.4)
      const p = at(a, 0), l = Math.hypot(b.x - a.x, b.z - a.z)
      for (let r = 0; r < rows; r++) for (let u = 0; u < l; u += 1.05) if (rand() < 0.66) { const o = at(a, 3 + r * 1.35), t = u / l, e = at(b, 3 + r * 1.35); people.push({ x: o.x + (e.x - o.x) * t, y: first + 0.5 + r * 0.85, z: o.z + (e.z - o.z) * t, yaw: p.yaw }) }
      if (i % 5 === 2) { const f = at(a, 3 + rows * 1.35), top = first + 1 + rows * 0.85; solid.put(f, f.yaw).box(0xd8d2c4, 0.12, top + 3, 0.12).box([RED, YELLOW, 0x37b78c, 0x3f7fd0][i % 4], 1.7, 0.9, 0.05, { x: 0.9, y: top + 2, z: 0 }) }
    }
    this.root.add(strip.mesh(flat())); this.adverts(ring, at)
    // The crowd is in four lots, each with its own idea of when to jump.
    const b = new Batch().cylinder(0xffffff, 0.32, 0.9, {}, 6, 0.24).box(0xffffff, 0.86, 0.2, 0.22, { y: 0.62, z: 0.12, rx: -0.3 }), h = new Batch().blob(0xffffff, 0.25, { y: 1.12 }, 0), body = b.geometry(), head = h.geometry(), m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), tint = new Color()
    for (let lot = 0; lot < 4; lot++) {
      const some = people.filter((_, i) => i % 4 === lot)
      for (const [g, colours] of [[body, [0xff8f7a, 0x3f7fd0, YELLOW, 0x37b78c, WHITE, 0x8d5bd1, 0x5a6470, 0xf27fb2]], [head, [0xf0c9a4, 0xc98f62, 0x8a5a3c, 0x5b3b29, 0xe3b48c]]] as const) {
        const mesh = new InstancedMesh(g, flat(), some.length)
        some.forEach((p, i) => { mesh.setMatrixAt(i, m.compose(new Vector3(p.x, p.y, p.z), q.setFromAxisAngle(up, p.yaw), new Vector3(1, 1, 1).multiplyScalar(0.95 + (i % 5) * 0.06))); mesh.setColorAt(i, tint.set(colours[(i * 7 + lot * 3 + (i >> 3)) % colours.length])) })
        mesh.frustumCulled = false; mesh.userData.lot = lot; this.crowd.push(mesh); this.root.add(mesh)
      }
    }
  }
  /** One picture with every advert on it, and a board for each all the way round. */
  private adverts(ring: Around[], at: Kit['at']) {
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!, looks = [[ '#4fe3b4', '#26272d'], ['#26272d', '#ffbe3d'], ['#d8352c', '#fff6e4'], ['#fff6e4', '#d8352c'], ['#3f7fd0', '#fff6e4'], ['#ffbe3d', '#26272d'], ['#37b78c', '#fff6e4'], ['#fff6e4', '#26272d']]
    canvas.width = 1024; canvas.height = 128 * ADS.length; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ADS.forEach((text, i) => { ctx.fillStyle = looks[i][0]; ctx.fillRect(0, i * 128, 1024, 128); ctx.fillStyle = looks[i][1]; let size = 104; do ctx.font = `italic 900 ${size -= 4}px Barlow, sans-serif`; while (ctx.measureText(text).width > 960); ctx.fillText(text, 512, i * 128 + 68) })
    const map = new CanvasTexture(canvas); map.colorSpace = SRGBColorSpace; map.anisotropy = 4
    const pos: number[] = [], uv: number[] = [], long = 11
    for (let i = 0, k = 0; i + 2 < ring.length; i += 2, k++) {
      const a = at(ring[i], 0.3), b = at(ring[i + 2], 0.3), mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, d = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / d, uz = (b.z - a.z) / d, w = Math.min(long, d * 0.94) / 2, y0 = CURL.high + 0.16, y1 = y0 + w * 0.25, v = 1 - (k % ADS.length) / ADS.length, e = 1 / ADS.length, off = 0.12, nx = -ring[i + 1].nx * off, nz = -ring[i + 1].nz * off
      const p = (s: number, y: number) => [mid.x + ux * w * s + nx, y, mid.z + uz * w * s + nz], left = ux * ring[i + 1].nz - uz * ring[i + 1].nx > 0 ? 1 : -1 // reads from the inside
      const [A, B, C, D] = [p(left, y0), p(-left, y0), p(-left, y1), p(left, y1)]; pos.push(...A, ...B, ...C, ...A, ...C, ...D); uv.push(0, v - e, 1, v - e, 1, v, 0, v - e, 1, v, 0, v)
    }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.computeVertexNormals()
    this.root.add(new Mesh(g, new MeshBasicMaterial({ map })))
  }
  private item(junk: Junk, i: number, rand: () => number) {
    const { wide, long, how } = KINDS[junk.kind], c = junk.prize ? { car: 0xf27fb2, van: 0x1d1e23, icecream: 0x8d5bd1 }[junk.kind as 'car'] ?? YELLOW : junk.kind === 'bus' ? RED : junk.kind === 'loo' ? 0x4b9fc5 : junk.kind === 'icecream' ? [0xf2b8c6, 0x9fd8d0][i % 2] : junk.kind === 'hut' ? [0xf27fb2, 0x7fc4d8, 0xffd36b, 0x8fcf9a][i % 4] : COLOURS[(i * 7) % COLOURS.length]
    const b = new Batch(); MODELS[junk.kind](b, c, i, junk.prize)
    const whole = b.mesh(flat()), y = this.stage.land(junk.x, junk.z), o: World['items'][number] = { junk, whole, seen: -1 }
    whole.position.set(junk.x, y, junk.z); whole.rotation.y = junk.yaw; this.root.add(whole)
    if (how === 'smash') { const d = new Batch(); wreckage(d, wide, long, [c, WHITE, shade(c, 0.7).getHex(), 0x9a7550], rand); o.bits = d.mesh(flat()); o.bits.position.copy(whole.position); o.bits.rotation.y = junk.yaw; o.bits.visible = false; this.root.add(o.bits) }
    this.items.push(o)
  }
  /** How brightly the lights are lit, 0 to 1. */
  mood(glow: number) { this.glowing.color.setScalar(0.75 + glow * 0.35) }
  /** A pool of light on the floor. */
  pool(x: number, z: number, size: number, colour: number, strength: number) {
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d')!; canvas.width = canvas.height = 64
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(0.5, '#fff5'); g.addColorStop(1, '#fff0'); ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64)
    const m = new Mesh(new PlaneGeometry(size, size).rotateX(-Math.PI / 2), new MeshBasicMaterial({ map: new CanvasTexture(canvas), color: colour, transparent: true, opacity: strength, blending: AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12 }))
    m.position.set(x, 0.12, z); this.pools.push(m); this.root.add(m)
  }
  /** `thrill` is how much there is to shout about, 0 to 1. */
  update(time: number, thrill: number) {
    this.crowd.forEach(m => { const { lot } = m.userData; m.position.y = Math.abs(Math.sin(time * (4 + thrill * 3) + lot * 1.7)) * (lot === 0 ? 0.04 : 0.06 + thrill * 0.5) })
    for (const f of this.moving) f(time)
    for (const o of this.items) {
      const { junk, whole, bits } = o
      if (junk.high === o.seen) continue
      o.seen = junk.high
      const s = junk.high / KINDS[junk.kind].high
      if (bits) { bits.visible = junk.hit; whole.visible = !junk.hit; continue }
      whole.scale.set(1 + (1 - s) * 0.16, s, 1 + (1 - s) * 0.07); whole.rotation.z = junk.hit ? (1 - s) * 0.05 * (junk.x % 2 > 0 ? 1 : -1) : 0
    }
  }
  dispose() {
    this.root.traverse(o => { const m = o as Mesh; if (!m.isMesh) return; m.geometry.dispose(); for (const x of [m.material].flat() as Material[]) { (x as MeshBasicMaterial).map?.dispose(); x.dispose() } })
  }
}
/** Points all the way round the wall, about 6 m apart, and which way is out. */
function around({ def: { half: [a, b] } }: Arena): Around[] {
  const list: Around[] = [], u = a - CORNER, v = b - CORNER, line = (x0: number, z0: number, x1: number, z1: number, nx: number, nz: number) => { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 6)); for (let i = 0; i < n; i++) list.push({ x: x0 + (x1 - x0) * i / n, z: z0 + (z1 - z0) * i / n, nx, nz }) }
  const turn = (cx: number, cz: number, from: number) => { for (let i = 0; i < 6; i++) { const t = from + i / 6 * Math.PI / 2, nx = Math.cos(t), nz = Math.sin(t); list.push({ x: cx + nx * CORNER, z: cz + nz * CORNER, nx, nz }) } }
  line(a, -v, a, v, 1, 0); turn(u, v, 0); line(u, b, -u, b, 0, 1); turn(-u, v, Math.PI / 2); line(-a, v, -a, -v, -1, 0); turn(-u, -v, Math.PI); line(-u, -b, u, -b, 0, -1); turn(u, -v, Math.PI * 1.5)
  return list
}
