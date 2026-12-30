import { Batch, shade } from '../Shapes'
import type { Kind } from '../game/Arenas'

const DARK = 0x26272d, STEEL = 0x9aa0a8, CREAM = 0xf3ead6, GLASS = 0x2c3f4d, YELLOW = 0xffbe3d, RED = 0xd8352c, WOOD = 0x9a7550
const pair = (f: (side: number) => void) => { f(-1); f(1) }
const wheels = (b: Batch, x: number, zs: number[], r = 0.33) => { for (const z of zs) pair(s => b.cylinder(DARK, r, 0.24, { x: s * x + 0.12, y: r, z, rz: Math.PI / 2 }, 12).cylinder(STEEL, r * 0.55, 0.26, { x: s * x + 0.13, y: r, z, rz: Math.PI / 2 }, 8)) }
const lights = (b: Batch, x: number, y: number, front: number, back: number) => pair(s => b.box(0xfff2cf, 0.34, 0.16, 0.06, { x: s * x, y, z: front }).box(0xc23a30, 0.3, 0.16, 0.06, { x: s * x, y, z: back }))
export const COLOURS = [0x5b8a9a, 0xb58a52, 0x7d9a62, 0x9a7fa6, 0xd8d2c4, 0xc76a5a, 0x4b6fa5, 0xe0a83e, 0x8d9299, 0x3f8f86]

/** Everything people have left lying about, facing along z. `c` is its colour, and `n` which of its kind it is. */
export const MODELS: Record<Kind, (b: Batch, c: number, n: number, prize: boolean) => void> = {
  car(b, c, n, prize) {
    const shape = prize ? 2 : n % 3, long = shape === 1 ? 1.7 : 1.15, back = shape === 1 ? -0.55 : -0.25
    b.taper(c, 1.8, 0.62, 3.9, 1.72, 3.75, { y: 0.28 }).taper(GLASS, 1.62, 0.5, long + 1, 1.36, long, { y: 0.9, z: back }).taper(c, 1.4, 0.1, long + 0.06, 1.3, long - 0.1, { y: 1.38, z: back })
    for (const z of [back - long / 2 + 0.06, back + 0.1]) b.box(c, 1.46, 0.5, 0.09, { y: 0.9, z })
    b.box(STEEL, 1.78, 0.14, 0.12, { y: 0.36, z: 1.95 }).box(STEEL, 1.78, 0.14, 0.12, { y: 0.36, z: -1.95 }).box(DARK, 0.8, 0.2, 0.06, { y: 0.54, z: 1.92 }).box(shade(c, 0.86), 1.5, 0.02, 0.03, { y: 0.9, z: 1.1 }); lights(b, 0.64, 0.6, 1.93, -1.93); wheels(b, 0.82, [-1.18, 1.2])
    if (shape === 0) b.box(WOOD, 1, 0.26, 0.7, { y: 1.48, z: back, ry: 0.1 }) // somebody was going on holiday
    if (prize) { b.box(CREAM, 0.3, 0.02, 1.2, { y: 0.905, z: 1.35 }).box(CREAM, 0.3, 0.02, 1.1, { y: 1.485, z: back }); for (const x of [-0.55, 0, 0.55]) b.cone(YELLOW, 0.13, 0.36, { x, y: 1.48, z: back + 0.3 }, 5) }
  },
  van(b, c, n, prize) {
    b.taper(c, 1.94, 1.5, 4.6, 1.8, 4.2, { y: 0.3, z: -0.04 }).taper(GLASS, 1.84, 0.52, 0.9, 1.7, 0.5, { y: 1.12, z: 1.62 }).box(shade(c, 0.85), 1.98, 0.1, 4.5, { y: 0.72 })
    pair(s => b.box(GLASS, 0.04, 0.45, 0.8, { x: s * 0.93, y: 1.14, z: 1.05 }).box(CREAM, 0.03, 0.44, 2, { x: s * 0.95, y: 1.06, z: -0.8 }))
    b.box(DARK, 1.94, 0.18, 0.14, { y: 0.34, z: 2.3 }).box(DARK, 1.94, 0.18, 0.14, { y: 0.34, z: -2.36 }); lights(b, 0.7, 0.62, 2.28, -2.36); wheels(b, 0.88, [-1.5, 1.45], 0.36)
    if (n % 2 || prize) pair(s => b.box(STEEL, 0.06, 0.08, 3, { x: s * 0.35, y: 1.86, z: -0.4 })) // a ladder
    if (prize) for (const x of [-0.6, 0, 0.6]) b.cone(YELLOW, 0.15, 0.4, { x, y: 1.8, z: 0.4 }, 5)
  },
  caravan(b, c) {
    b.taper(CREAM, 2, 0.9, 4.3, 2, 4.5, { y: 0.45 }).taper(CREAM, 2, 0.8, 4.5, 1.7, 3.7, { y: 1.35 }).box(c, 2.04, 0.2, 4.44, { y: 1.12 }).box(GLASS, 1.4, 0.5, 0.06, { y: 1.42, z: 2.12, rx: -0.3 }).box(GLASS, 1.4, 0.5, 0.06, { y: 1.42, z: -2.12, rx: 0.3 })
    pair(s => b.box(GLASS, 0.05, 0.5, 1, { x: s * 0.97, y: 1.42, z: 0.8 }).box(shade(c, 0.9), 0.05, 1.3, 0.7, { x: s * 1.01, y: 0.55, z: -0.8 })); b.box(STEEL, 0.1, 0.1, 0.9, { y: 0.45, z: 2.5 }); wheels(b, 0.94, [0])
  },
  loo(b, c) {
    b.box(c, 1.2, 2, 1.2, { y: 0.08 }).box(shade(c, 0.6), 1.3, 0.1, 1.3).taper(CREAM, 1.3, 0.22, 1.3, 0.9, 0.9, { y: 2.08 }).box(shade(c, 1.25), 0.86, 1.7, 0.05, { y: 0.2, z: 0.61 }).box(CREAM, 0.3, 0.2, 0.04, { y: 1.5, z: 0.65 }).box(DARK, 0.06, 0.14, 0.05, { x: 0.3, y: 1, z: 0.65 }).cylinder(DARK, 0.07, 0.4, { x: 0.4, y: 2.1, z: -0.4 }, 6)
  },
  icecream(b, c, _, prize) {
    b.taper(c, 1.94, 0.75, 4.5, 1.94, 4.4, { y: 0.3 }).box(CREAM, 1.94, 0.85, 3, { y: 1.02, z: -0.65 }).taper(GLASS, 1.84, 0.62, 1.1, 1.6, 0.7, { y: 1.04, z: 1.3 }).taper(c, 1.98, 0.14, 3.9, 1.7, 3.6, { y: 1.86, z: -0.3 }); lights(b, 0.7, 0.62, 2.24, -2.26); wheels(b, 0.88, [-1.45, 1.4])
    pair(s => { b.box(GLASS, 0.05, 0.5, 1.3, { x: s * 0.97, y: 1.2, z: -0.6 }); for (let i = 0; i < 4; i++) b.box(i % 2 ? CREAM : RED, 0.5, 0.04, 0.36, { x: s * 1.18, y: 1.76, z: -1.14 + i * 0.36, rz: -s * 0.3 }) })
    b.cone(0xd39a55, 0.4, 1.3, { y: 2.42, z: 0.1, rx: Math.PI / 2 }, 9).blob(0xfdf6e6, 0.5, { y: 2.5, z: -0.1 }).blob(prize ? YELLOW : 0xf7cdd6, 0.38, { y: 2.62, z: -0.5 }).blob(0xfdf6e6, 0.24, { y: 2.68, z: -0.86 }).blob(RED, 0.12, { y: 2.74, z: -1.08 })
  },
  stall(b, c, n) {
    b.box(WOOD, 2.8, 0.1, 1.2, { y: 0.8 }).box(shade(WOOD, 0.8), 2.7, 0.7, 0.06, { y: 0.1, z: 0.55 }); for (const x of [-1.35, 1.35]) for (const z of [-0.7, 0.7]) b.box(CREAM, 0.07, 1.9, 0.07, { x, z })
    for (let i = 0; i < 6; i++) b.box(i % 2 ? CREAM : c, 0.5, 0.06, 1.9, { x: -1.25 + i * 0.5, y: 1.95, rx: 0.12 })
    for (let i = 0; i < 6; i++) b.box(COLOURS[(i + n) % COLOURS.length], 0.26, 0.2 + (i % 3) * 0.1, 0.26, { x: -1.1 + i * 0.44, y: 0.9, z: (i % 2) * 0.4 - 0.2, ry: i })
  },
  hut(b, c) {
    b.box(c, 1.8, 1.7, 2, { y: 0.1 }).gable(shade(c, 0.7), CREAM, 2.3, 0.7, 2.1, { y: 1.8, ry: Math.PI / 2 }).box(CREAM, 0.7, 1.4, 0.05, { y: 0.1, z: 1.02 }); for (let i = 0; i < 4; i++) b.box(CREAM, 0.12, 1.7, 0.03, { x: -0.8 + i * 0.53, y: 0.1, z: 1.005 })
  },
  bus(b, c) {
    b.box(c, 2.4, 1.15, 9.3, { y: 0.4 }).box(CREAM, 2.4, 0.2, 9.3, { y: 1.55 }).box(c, 2.4, 1.05, 9.3, { y: 1.75 }).taper(CREAM, 2.4, 0.18, 9.3, 2.1, 9, { y: 2.8 })
    pair(s => { for (const y of [1, 1.95]) for (let i = 0; i < 7; i++) b.box(GLASS, 0.05, 0.52, 1.05, { x: s * 1.2, y, z: -3.8 + i * 1.24 }) }); for (const y of [1, 1.95]) b.box(GLASS, 2.1, 0.6, 0.06, { y, z: 4.65 }).box(GLASS, 1.6, 0.5, 0.06, { y, z: -4.65 })
    b.box(DARK, 1.4, 0.2, 0.08, { y: 1.62, z: 4.67 }).box(YELLOW, 0.9, 0.1, 0.1, { y: 1.67, z: 4.68 }); lights(b, 0.9, 0.55, 4.67, -4.67); wheels(b, 1.08, [-2.9, 2.7], 0.46)
  },
}
/** What's left of something that was only ever plywood. */
export function wreckage(b: Batch, wide: number, long: number, colours: number[], rand: () => number) {
  for (let i = 0; i < 13; i++) b.box(shade(colours[i % colours.length], 0.8 + rand() * 0.3), 0.3 + rand() * wide * 0.5, 0.06, 0.2 + rand() * long * 0.35, { x: (rand() - 0.5) * wide * 1.7, y: 0.02 + i * 0.012, z: (rand() - 0.5) * long * 1.4, ry: rand() * 6, rx: (rand() - 0.5) * 0.35 })
}
/** The colours that fly off each kind. */
export const BITS: Record<Kind, number[]> = { car: [STEEL, GLASS, 0xe8f4f8], van: [STEEL, GLASS, 0xe8f4f8], caravan: [CREAM, 0xd98f4a, GLASS], loo: [0x7fc4d8, CREAM, 0x4b8fb5], icecream: [0xfdf6e6, 0xf7cdd6, 0xd39a55], stall: [WOOD, RED, CREAM, 0x3f7fd0], hut: [CREAM, 0xf27fb2, 0x7fc4d8], bus: [RED, GLASS, STEEL, 0xe8f4f8] }
