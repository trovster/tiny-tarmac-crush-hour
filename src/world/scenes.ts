import { Group } from 'three'
import type { Look } from '../game/Arenas'
import { Batch, flat, shade } from '../Shapes'
import type { Around, Kit } from './World'
import { COLOURS, MODELS } from './junk'

const DARK = 0x3b4048, STEEL = 0x9aa0a8, CREAM = 0xf3ead6, GLASS = 0x3d5564, YELLOW = 0xffbe3d, RED = 0xd8352c, WOOD = 0x9a7550, INK = 0x26272d, ORANGE = 0xf08a2c
const pair = (f: (side: number) => void) => { f(-1); f(1) }
/** `f` for every `each`th place round the outside, `off` metres past the wall. */
function round({ ring, at }: Kit, off: number, each: number, f: (p: { x: number; z: number; yaw: number }, i: number, a: Around) => void, from = 0) { for (let i = from, n = 0; i < ring.length; i += each, n++) f(at(ring[i], off), n, ring[i]) }
const tree = ({ solid, rand }: Kit, x: number, z: number, green = 0x5f8f45, size = 1) => {
  const r = (2.6 + rand() * 1.4) * size, b = solid.at(x, z), l = 0.85 + rand() * 0.25
  b.cylinder(0x6b5140, 0.3, r * 1.4, {}, 6).blob(shade(green, l * 0.8), r, { y: r * 1.6, sy: 0.8, ry: rand() * 6 }); for (let i = 0, a = rand() * 6; i < 4; i++, a += 1.6) b.blob(shade(green, l * (0.95 + rand() * 0.2)), r * 0.55, { x: Math.cos(a) * r * 0.6, y: r * 1.95, z: Math.sin(a) * r * 0.6, ry: a })
}
const hill = ({ solid }: Kit, x: number, z: number, r: number, h: number, c: number) => solid.at(x, z).blob(c, 1, { sx: r, sy: h, sz: r, ry: x }, 2)
/** Big lamps on a pole, looking at the floor. */
const floodlight = ({ solid, glow }: Kit, p: { x: number; z: number; yaw: number }, h = 24) => {
  solid.put(p, p.yaw).box(DARK, 0.9, h, 0.9).box(INK, 7, 3.4, 0.5, { y: h - 0.6, z: 0.4, rx: 0.3 }); glow.offset = { ...p, ry: p.yaw }
  for (let i = 0; i < 8; i++) glow.box(0xfff6dc, 1.4, 1.25, 0.2, { x: -2.5 + (i % 4) * 1.66, y: h - 0.3 + Math.floor(i / 4) * 1.55, z: 0.75 - Math.floor(i / 4) * 0, rx: 0.3 })
  glow.offset = undefined
}
const moving = (kit: Kit, b: Batch) => { const g = new Group(), m = b.mesh(flat()); m.castShadow = false; g.add(m); kit.world.root.add(g); return g }

/** What's behind the seats at each arena. */
export const SCENES: Record<Look, (kit: Kit) => Generator<void>> = {
  *farm(kit) {
    const { solid, rand } = kit
    round(kit, 12, 1, p => { if (rand() < 0.5) tree(kit, p.x + rand() * 8, p.z + rand() * 8) }); yield
    round(kit, 34, 2, p => { if (rand() < 0.75) tree(kit, p.x + rand() * 14, p.z + rand() * 14, 0x6b9a4a, 1.3) }); yield
    round(kit, 130, 6, (p, i) => hill(kit, p.x, p.z, 46 + (i % 3) * 12, 14 + (i % 4) * 5, [0x8fb35c, 0x7fa552, 0xa3b862][i % 3]))
    round(kit, 21, 13, (p, i) => { const b = solid.put(p, p.yaw); if (i % 2) { b.box(0xb5483a, 13, 5, 9).gable(0x7a4a3c, 0xb5483a, 14, 3.4, 10, { y: 5 }).box(CREAM, 4, 3.8, 0.1, { z: 4.55 }).box(0x8a3a30, 3.5, 3.5, 0.14, { z: 4.56 }) } else for (let k = 0; k < 6; k++) b.taper(k % 2 ? CREAM : RED, 2, 3, 7, 2, 7, { x: -5 + k * 2 }).gable(k % 2 ? CREAM : RED, CREAM, 2, 2.2, 7.6, { x: -5 + k * 2, y: 3 }) }, 5)
    round(kit, 15, 3, (p, i) => { const b = solid.put(p, p.yaw + 0.3); MODELS[i % 3 ? 'car' : 'van'](b, COLOURS[i % COLOURS.length], i, false) }, 1)
    // Sheep, who have seen it all before.
    round(kit, 28, 3, p => { const b = solid.put({ x: p.x + rand() * 6, z: p.z + rand() * 6 }, rand() * 6); b.blob(CREAM, 0.7, { y: 0.9, sz: 1.35 }).blob(INK, 0.3, { y: 1.1, z: 1 }); for (const x of [-0.3, 0.3]) for (const z of [-0.5, 0.5]) b.box(INK, 0.12, 0.5, 0.12, { x, z }) }, 2)
  },
  *airport(kit) {
    const { solid, stage: { def: { half: [a, b] } }, glow } = kit
    const plane = (g: Batch, c: number, y = 0) => { g.cylinder(0xf6f3ea, 1.9, 24, { y: y + 3.6, z: -12, rx: Math.PI / 2 }, 14).blob(0xf6f3ea, 1.9, { y: y + 3.6, z: 12, sz: 1.7 }, 2).cone(0xf6f3ea, 1.9, 7, { y: y + 3.6, z: -12, rx: -Math.PI / 2 - 0.12 }, 14).box(c, 0.3, 5.4, 3.6, { y: y + 4.6, z: -16.5, rx: -0.25 }).box(c, 3.86, 0.5, 24, { y: y + 3.4 }).box(GLASS, 2, 0.6, 0.6, { y: y + 4.5, z: 13.2 }); pair(s => { g.box(0xdfe3e6, 12, 0.3, 3.4, { x: s * 7, y: y + 2.9, z: -1.6, ry: s * 0.36 }).box(0xdfe3e6, 5, 0.24, 1.8, { x: s * 2.8, y: y + 4.6, z: -16.8, ry: s * 0.3 }).cylinder(c, 0.85, 3, { x: s * 5.6, y: y + 2, z: -0.8, rx: Math.PI / 2 }, 12); for (let i = 0; i < 12; i++) g.box(GLASS, 0.06, 0.4, 0.5, { x: s * 1.86, y: y + 4, z: -9 + i * 1.6 }) }) }
    // The terminal, all along one side, and somewhere for people to look out of.
    const t = solid.put({ x: 0, z: b + 34 }, Math.PI); t.box(CREAM, 150, 3, 18).box(GLASS, 148, 6, 17, { y: 3 }).box(CREAM, 154, 1.2, 21, { y: 9 }); for (let i = 0; i < 25; i++) t.box(CREAM, 0.5, 6, 0.4, { x: -72 + i * 6, y: 3, z: 8.6 }); yield
    const c = solid.put({ x: 46, z: b + 46 }); c.cylinder(CREAM, 3, 26, {}, 12, 2.2).cylinder(CREAM, 5.6, 1.4, { y: 26 }, 12).cylinder(GLASS, 5, 3.4, { y: 27.4 }, 12, 5.6).cylinder(RED, 6, 0.8, { y: 30.8 }, 12).box(STEEL, 0.2, 6, 0.2, { y: 31 })
    const colours = [RED, 0x3f7fd0, 0x37b78c, ORANGE]
    for (let i = 0; i < 4; i++) { plane(solid.put({ x: -75 + i * 46, z: -b - 40 }, i % 2 ? 0.5 : -0.5), colours[i]); yield } plane(solid.put({ x: a + 42, z: 0 }, -1.9), colours[1]); plane(solid.put({ x: -a - 42, z: 10 }, 1.9), colours[2])
    round(kit, 13, 5, (p, i) => { const q = solid.put(p, p.yaw); if (i % 2) { q.box(DARK, 0.3, 10, 0.3).box(DARK, 3, 0.2, 0.5, { y: 10 }); glow.offset = { ...p, ry: p.yaw }; glow.box(0xfff2cf, 2.6, 0.1, 0.4, { y: 9.88 }); glow.offset = undefined } else { q.box(YELLOW, 2.2, 1.2, 3.4, { y: 0.4 }).box(GLASS, 1.8, 0.7, 1.2, { y: 1.6, z: 0.8 }); for (let k = 0; k < 2; k++) q.box(STEEL, 2, 0.4, 3, { y: 0.5, z: -4 - k * 3.6 }).box(COLOURS[(i + k) % 10], 1.5, 0.8, 1, { y: 0.9, z: -4.6 - k * 3.6 }).box(COLOURS[(i + k * 3 + 1) % 10], 1.2, 0.6, 0.8, { y: 0.9, z: -3.3 - k * 3.6 }) } })
    const f = new Batch(); plane(f, RED); const m = moving(kit, f)
    kit.world.moving.push(time => { const u = (time * 0.05) % 1; m.position.set(-240 + u * 480, 34 + u * 26, 70 - u * 40); m.rotation.set(-0.16, Math.PI / 2 + 0.08, 0, 'YXZ') })
  },
  *scrap(kit) {
    const { solid, rand, stage: { def: { half: [a, b] } } } = kit
    // Cars in piles, flatter towards the bottom.
    for (const off of [13, 20]) { round(kit, off, off === 13 ? 1 : 2, (p, i) => { const g = solid.put(p, p.yaw + Math.PI / 2 * (i % 2) + (rand() - 0.5) * 0.3), n = 3 + Math.floor(rand() * (off === 13 ? 3 : 6)); for (let k = 0; k < n; k++) { const h = 0.6 + k * 0.05, c = COLOURS[Math.floor(rand() * 10)], x = (rand() - 0.5) * 0.5; g.taper(shade(c, 0.8), 2, h * 0.7, 4.1, 1.9, 3.9, { x, y: k * 0.72, ry: (rand() - 0.5) * 0.25 }).box(INK, 1.7, h * 0.3, 2.4, { x, y: k * 0.72 + h * 0.62 }) } }); yield }
    for (const [x, z, s] of [[a + 26, -20, 1], [-a - 26, 24, -1]]) { // two cranes
      const c = solid.put({ x, z }, s * -Math.PI / 2); c.box(YELLOW, 4, 3, 5, { y: 1.4 }).box(INK, 5, 1.4, 6).box(GLASS, 1.6, 1.6, 1.8, { x: 1.4, y: 4.4, z: 1.4 }); for (let k = 0; k < 9; k++) c.box(YELLOW, 0.9, 0.9, 3.4, { y: 4 + k * 2.1, z: 2 + k * 2.4, rx: -0.72 })
      const m = new Batch().cylinder(INK, 0.08, 9, { y: 1 }, 5).cylinder(RED, 1.9, 0.7, { y: 0.3 }, 16); MODELS.car((m.offset = { y: -1.4 }, m), COLOURS[3], 1, false); const g = moving(kit, m); g.position.set(x - s * 23, 12, z); kit.world.moving.push(t => { g.rotation.set(Math.sin(t * 0.8) * 0.08, t * 0.2, Math.cos(t * 0.7) * 0.08) })
    }
    round(kit, 34, 4, (p, i) => { const g = solid.put(p, p.yaw); for (let k = 0; k < 1 + i % 3; k++) g.box([0xb5543a, 0x3f7f8f, 0x7d8a4a, ORANGE][(i + k) % 4], 12, 2.7, 2.6, { x: (k % 2) * 1.4, y: k * 2.75 }); })
    const s = solid.put({ x: 0, z: b + 42 }, Math.PI); s.box(0x8a6a58, 40, 11, 16).gable(0x6b5248, 0x8a6a58, 41, 5, 17, { y: 11 }).box(INK, 9, 7, 0.2, { z: 8.05 }); for (const x of [-14, 14]) s.cylinder(0x9a5a48, 1.8, 26, { x, z: -4 }, 12, 1.4).cylinder(CREAM, 1.6, 1.4, { x, y: 22, z: -4 }, 12)
    round(kit, 120, 7, (p, i) => hill(kit, p.x, p.z, 44, 12 + (i % 3) * 5, 0xa0705a))
  },
  *beach(kit) {
    const { solid, rand, glow, stage: { def: { half: [a, b] } } } = kit
    // The sea is all along the far side, and comes in and out a bit.
    const sea = new Batch().box(0x4fa8c4, 900, 0.1, 300, { z: 150 }).box(0xf4fbfb, 900, 0.12, 1.6), s = moving(kit, sea); s.position.set(0, 0, b + 26); kit.world.moving.push(t => { s.position.z = b + 25 + Math.sin(t * 0.7) * 2 })
    round(kit, 13, 1, (p, i, n) => { if (n.nz > 0.2 || rand() > 0.8) return; const c = [0xf27fb2, 0x7fc4d8, 0xffd36b, 0x8fcf9a, 0xff8f7a][i % 5]; MODELS.hut(solid.put({ x: p.x + n.nx * rand() * 3, z: p.z + n.nz * rand() * 3 }, p.yaw + Math.PI), c, i, false) }); yield
    round(kit, 17, 1, (p, i, n) => { if (n.nz < 0.2) return; const g = solid.put({ x: p.x + rand() * 4 - 2, z: p.z - rand() * 4 }); for (let k = 0; k < 8; k++) { const t = k / 8 * Math.PI * 2; g.taper(k % 2 ? CREAM : [RED, 0x3f7fd0, YELLOW][i % 3], 1.5, 0.12, 1.2, 0.3, 0.2, { x: Math.sin(t) * 0.8, y: 2.2, z: Math.cos(t) * 0.8, ry: t, rx: 0.3 }) } g.cylinder(CREAM, 0.06, 2.4, {}, 5).box([0x37b78c, 0xff8f7a][i % 2], 0.9, 0.12, 2, { x: 1.6, y: 0.3 }) })
    // A pier, with a big wheel on the end of it.
    const p = solid.put({ x: -30, z: b + 60 }); p.box(WOOD, 12, 0.8, 90, { y: 4 }); for (let z = -40; z <= 40; z += 8) pair(q => p.box(DARK, 0.6, 5, 0.6, { x: q * 5, y: -0.5, z })); p.box(CREAM, 9, 5, 14, { y: 4.8, z: 10 }).gable(RED, CREAM, 14, 3, 10, { y: 9.8, z: 10, ry: Math.PI / 2 })
    const w = new Batch(); for (let i = 0; i < 24; i++) { const t = i / 24 * Math.PI * 2; w.box(CREAM, 0.5, 4.2, 0.5, { x: Math.sin(t) * 16, y: Math.cos(t) * 16 - 2.1 * 0, rz: -t + Math.PI / 2 }); if (i % 2 === 0) w.box(DARK, 0.2, 16, 0.2, { rz: -t }).box([RED, YELLOW, 0x3f7fd0, 0x37b78c][i / 2 % 4], 2.2, 2, 2, { x: Math.sin(t) * 17, y: Math.cos(t) * 17 - 1 }) }
    const wheel = moving(kit, w); wheel.position.set(38, 21, b + 48); wheel.rotation.y = 0.25; kit.world.moving.push(t => { wheel.children[0].rotation.z = t * 0.12 }); const f = solid.put({ x: 38, z: b + 48 }, 0.25); pair(q => pair(r => f.box(CREAM, 0.7, 22, 0.7, { x: q * 4, z: r * 2, rz: q * 0.2 }))); yield
    const l = solid.put({ x: a + 44, z: b + 6 }); l.blob(0x8f8a80, 9, { sy: 0.5 }, 1); for (let i = 0; i < 6; i++) l.cylinder(i % 2 ? RED : CREAM, 3.6 - i * 0.28, 4, { y: 3 + i * 4 }, 14, 3.32 - i * 0.28); l.cylinder(INK, 2.6, 0.5, { y: 27 }, 14).cone(RED, 2.4, 2.4, { y: 30 }, 14); glow.offset = { x: a + 44, z: b + 6 }; glow.cylinder(0xfff0c0, 1.5, 2.6, { y: 27.4 }, 12); glow.offset = undefined
    // Guest houses. All of them have a sea view, if you lean out.
    for (let i = 0; i < 13; i++) { const c = [0xf2d9a8, 0xf5b8b0, 0xbfe0e4, 0xd8e8b8, CREAM][i % 5], h = 9 + (i % 3) * 2.4, g = solid.put({ x: -96 + i * 16, z: -b - 32 - (i % 2) * 2 }); g.box(c, 14, h, 11).gable(0x8a5a4a, c, 14.6, 4, 12, { y: h }).box(WOOD, 1.6, 2.6, 0.2, { z: 5.5 }); for (let y = 3.6; y < h - 1; y += 3) for (const x of [-4.4, 0, 4.4]) g.box(CREAM, 2.4, 2, 0.12, { x, y: y - 0.2, z: 5.5 }).box(GLASS, 2, 1.6, 0.16, { x, y, z: 5.52 }) }
  },
  *roadworks(kit) {
    const { solid, glow, rand, stage: { def: { half: [a, b] } } } = kit
    // The bypass, going over the top of everything, as it was always going to.
    const f = solid.put({ x: 0, z: b + 34 }); f.box(0x8f959d, 320, 1.8, 16, { y: 13 }).box(0x5a5b66, 320, 0.1, 13, { y: 14.8 }); pair(s => f.box(0xb5bac0, 320, 1.4, 0.5, { y: 14.8, z: s * 7.6 })); for (let x = -150; x <= 150; x += 30) f.box(0x7f858d, 3.6, 13, 9, { x }).box(0x8f959d, 5, 1.6, 15, { x, y: 11.4 })
    for (let i = 0; i < 9; i++) MODELS[i % 3 ? 'car' : 'van'](((q: Batch) => { q.offset = { x: -130 + i * 30, y: 14.9, z: b + 34 + (i % 2 ? 3 : -3), ry: Math.PI / 2 }; return q })(solid.at(-130 + i * 30, b + 34)), COLOURS[i], i, false); yield
    for (const [x, z, t] of [[a + 24, -24, 0.4], [-a - 26, 16, 2.4], [30, -b - 40, 1.2]]) { const c = solid.put({ x, z }, t); for (let k = 0; k < 16; k++) c.box(YELLOW, 1.6, 0.3, 1.6, { y: k * 2.2 }); pair(q => pair(r => c.box(YELLOW, 0.28, 35, 0.28, { x: q * 0.75, z: r * 0.75 }))); c.box(YELLOW, 1.2, 1.2, 40, { y: 35, z: 10 }).box(0x8f959d, 2.4, 3, 3, { y: 33, z: -8 }).box(GLASS, 1.8, 2, 2, { x: 1.4, y: 33, z: 1 }).box(INK, 0.1, 14, 0.1, { y: 21, z: 22 }) } yield
    round(kit, 12, 1, (p, i) => { const g = solid.put({ x: p.x + rand() * 2, z: p.z + rand() * 2 }, p.yaw + (rand() - 0.5) * 0.3); if (i % 4 === 0) { g.box(ORANGE, 3, 1.4, 4.4, { y: 1 }).box(INK, 3.4, 1, 5).box(GLASS, 1.4, 1.5, 1.6, { x: -0.6, y: 2.4, z: 0.4 }).box(ORANGE, 0.6, 0.6, 4, { x: 0.8, y: 3.2, z: 2.6, rx: -0.6 }).box(ORANGE, 0.5, 0.5, 3.6, { x: 0.8, y: 4.2, z: 5, rx: 0.8 }).box(INK, 1.4, 1, 1, { x: 0.8, y: 1.2, z: 7 }) } else if (i % 4 === 2) g.cone([0x9a7a58, 0x8f959d][i % 8 > 3 ? 1 : 0], 4, 3.6, {}, 9); else for (let k = 0; k < 3; k++) { const u = -2 + k * 2; g.box(ORANGE, 0.8, 0.08, 0.8, { x: u }).cone(ORANGE, 0.32, 1.1, { x: u }, 8).cylinder(CREAM, 0.24, 0.24, { x: u, y: 0.36 }, 8, 0.18) } }); yield
    round(kit, 11, 6, p => { solid.put(p, p.yaw).box(DARK, 0.2, 6, 0.2); glow.offset = { ...p, ry: p.yaw }; for (let k = 0; k < 9; k++) if (k % 3 !== 1 || k === 4) glow.box(0xffa53d, 0.4, 0.4, 0.1, { x: (k % 3 - 1) * 0.62, y: 5.6 + Math.floor(k / 3) * 0.62 }); glow.offset = undefined }, 3)
    round(kit, 110, 7, (p, i) => hill(kit, p.x, p.z, 40, 9 + (i % 3) * 4, 0x5f6f58))
  },
  *stadium(kit) {
    const { solid, glow, ring, at, stage: { def: { half: [a, b] } } } = kit
    // A roof all the way round, held up by hope.
    ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], m = at(p, 15), n = at(q, 15), l = Math.hypot(n.x - m.x, n.z - m.z) + 0.2, mid = { x: (m.x + n.x) / 2, z: (m.z + n.z) / 2 }, yaw = Math.atan2(-(p.nx + q.nx), -(p.nz + q.nz)); solid.put(mid, yaw).box(i % 2 ? 0x4a4560 : 0x413c56, l, 14, 0.6, { z: -1 }).box(i % 2 ? 0x5b5578 : 0x524c6c, l + 1, 0.4, 10, { y: 15, z: 2, rx: -0.1 }); glow.offset = { ...mid, ry: yaw }; glow.box(i % 4 < 2 ? 0xffd27a : 0xff6fa0, l, 0.24, 0.24, { y: 14.7, z: 7 }); glow.offset = undefined }); yield
    for (const [x, z] of [[a - 4, b - 4], [-a + 4, b - 4], [a - 4, -b + 4], [-a + 4, -b + 4]]) { const k = 1.28, p = { x: x * k, z: z * k, yaw: Math.atan2(-x, -z) }; floodlight(kit, p, 34) }
    for (const [x, z] of [[0, b + 20], [0, -b - 20]]) floodlight(kit, { x, z, yaw: z > 0 ? Math.PI : 0 }, 27)
    for (const [x, z] of [[-40, -20], [40, -20], [-40, 22], [40, 22], [0, 0]]) kit.world.pool(x, z, 74, 0xffe2b0, 0.2)
    for (let i = 0; i < 26; i++) { const t = i / 26 * Math.PI * 2, h = 14 + (i * 7 % 5) * 7, x = Math.cos(t) * (a + 88), z = Math.sin(t) * (b + 88), g = solid.put({ x, z }, -t + Math.PI / 2); g.box(shade(0x3a3654, 0.8 + (i % 3) * 0.16), 18, h, 12); glow.offset = { x, z, ry: -t - Math.PI / 2 }; for (let k = 0; k < 10; k++) if ((k * 5 + i) % 3) glow.box([0xffd27a, 0xffb45a][k % 2], 1.6, 1.4, 0.1, { x: -6.6 + (k % 5) * 3.3, y: 4 + Math.floor(k / 5) * 5, z: 6.1 }); glow.offset = undefined }
  },
}
