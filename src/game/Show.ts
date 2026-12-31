import { clamp } from './Arena.ts'
import type { Arena } from './Arena.ts'
import { KINDS, SHOW } from './Arenas.ts'
import { Car, COAST } from './Car.ts'
import type { CarDef, Drive, Jump } from './Car.ts'
import { Driver } from './Driver.ts'

export interface Trick { name: string; points: number }
export interface Options { car: CarDef; colour?: number; number?: number; /** The computer drives. */ auto?: boolean; seed?: number }
const TAU = Math.PI * 2
/** A chain ends after this long on four wheels with nothing happening (s). The more different tricks are in it, the more it is worth, up to `most` times. */
export const CHAIN = { hold: 2.2, most: 6 }
const TIMES = ['', '', 'Double ', 'Triple ', 'Quadruple ']
const worth = (each: number, n: number) => Math.round(each * n * (1 + (n - 1) * 0.35) / 50) * 50
/** What a jump was, and what it's worth. Turning most of the way round counts, because the ground isn't always where you left it. */
export function name({ air, flip, roll, spin, clean, crashed }: Jump): Trick[] {
  if (crashed) return []
  const list: Trick[] = [], times = (turned: number, over = 0.72) => Math.floor(Math.abs(turned) / TAU + 1 - over)
  const add = (n: number, what: string, each: number) => { if (n) list.push({ name: `${TIMES[n] ?? `${n} × `}${n > 1 ? what.toLowerCase() : what}`, points: worth(each, n) }) }
  add(times(flip), flip > 0 ? 'Backflip' : 'Front flip', flip > 0 ? 1000 : 1200); add(times(roll), 'Barrel roll', 1100)
  const half = Math.floor(Math.abs(spin) / Math.PI + 0.25)
  if (half) list.push({ name: `${half * 180} spin`, points: [0, 300, 800, 1400, 2200][half] ?? half * 600 })
  if (air > 1.1) list.push({ name: air > 2.2 ? 'Enormous air' : air > 1.6 ? 'Big air' : 'Air', points: Math.round(air * air * 12) * 10 })
  if (clean && list.length) list.push({ name: 'Clean landing', points: 200 })
  return list
}

/** One go in one arena: a truck, a clock, and people who like it when things go wrong for somebody else's car. */
export class Show {
  readonly stage: Arena
  readonly car: Car
  readonly colour: number
  readonly number: number
  readonly auto: boolean
  countdown = 3.1
  left = SHOW
  /** Seconds since the start. */
  time = 0
  done = false
  /** What's been banked. */
  score = 0
  /** What's in hand, which a crash loses. */
  chain: Trick[] = []
  /** How long the chain has left, as a share. */
  hold = 0
  best = 0; crashes = 0; crushed = 0
  /** How many times each trick has been done, and what it has earned. */
  readonly tally = new Map<string, { times: number; points: number }>()
  /** What has happened since the game last looked. */
  events: ({ kind: 'trick'; trick: Trick } | { kind: 'bank'; points: number; times: number } | { kind: 'lost'; points: number } | { kind: 'crash' } | { kind: 'crush'; item: Car['squashed'][number]['item'] })[] = []
  /** A wheelie, or the other sort, that's still going: how long (s), and which. */
  stand = 0; up = 0
  private driver?: Driver
  private flattening: { item: Arena['junk'][number]; rate: number }[] = []
  private turned = 0

  constructor(stage: Arena, { car, colour, number, auto = false, seed = 1 }: Options) {
    stage.reset()
    this.stage = stage; this.car = new Car(stage, car); this.colour = colour ?? car.colour; this.number = number ?? car.number; this.auto = auto
    this.car.reset(stage.start.x, stage.start.z, stage.start.yaw)
    if (auto) { this.driver = new Driver(this.car, seed); this.countdown = 0 }
  }
  get times() { return Math.min(CHAIN.most, new Set(this.chain.map(t => t.name)).size) }
  get pot() { return this.chain.reduce((n, t) => n + t.points, 0) }
  get stars() { return this.stage.def.stars.map(s => this.score >= s) }
  /** Whether there's anything in the air, one way or another. */
  get busy() { return this.car.flying || this.stand > 0 || Math.abs(this.car.donut) > 2 }

  step(dt: number, input: Drive = COAST) {
    if (this.countdown > 0) { this.countdown = Math.max(0, this.countdown - dt); return }
    const { car } = this
    this.time += dt; this.left = Math.max(0, this.left - dt)
    // After the hooter, whatever is in the air still counts.
    car.step(dt, this.done || !this.left && !this.busy ? { ...COAST, brake: car.v > 1 ? 1 : 0 } : this.driver?.think(dt) ?? input)
    for (const { item, fall } of car.squashed.splice(0)) {
      const { how, flat } = KINDS[item.kind]
      if (how !== 'smash') this.flattening.push({ item, rate: (item.high - flat) * (4 + fall * 0.5) })
      this.crushed++; this.events.push({ kind: 'crush', item })
      this.add({ name: item.name, points: Math.round(item.points * car.def.heavy * (fall > 6 ? 1.5 : 1) / 10) * 10 }) // from a height is better
    }
    this.flattening = this.flattening.filter(({ item, rate }) => { const { flat } = KINDS[item.kind]; item.high = Math.max(flat, item.high - rate * dt); return item.high > flat })
    if (car.jump) { for (const t of name(car.jump)) this.add(t); car.jump = undefined }
    if (car.over && !this.stopped) { this.stopped = true; this.crashes++; this.stand = 0; this.events.push({ kind: 'crash' }); if (this.chain.length) this.events.push({ kind: 'lost', points: this.pot * this.times }); this.chain = []; this.hold = 0 }
    if (!car.over) this.stopped = false
    this.balance(dt)
    if (Math.abs(car.donut) < Math.abs(this.turned)) this.turned = 0
    if (Math.abs(car.donut) - Math.abs(this.turned) >= TAU) { this.turned = car.donut; this.add({ name: 'Donut', points: 250 }) }
    if (this.chain.length && !this.busy) { this.hold -= dt / CHAIN.hold; if (this.hold <= 0 || !this.left) this.bank() }
    if (!this.left && !this.busy && !car.over && !this.chain.length) this.done = true
  }
  private stopped = false
  /** On two wheels. Counts once it's over, and it wasn't an accident. */
  private balance(dt: number) {
    const { lift, flying, over, v } = this.car, way = flying || over || Math.abs(v) < 3 ? 0 : lift > 0.28 ? 1 : lift < -0.3 ? -1 : 0
    if (way && way === (this.up || way)) { this.up = way; this.stand += dt; return }
    if (this.stand > (this.up > 0 ? 0.7 : 0.75)) this.add(this.up > 0 ? { name: 'Wheelie', points: Math.round(this.stand ** 1.4 * 35) * 10 } : { name: 'Nose stand', points: Math.round(this.stand * 60) * 10 })
    this.stand = 0; this.up = way
  }
  /** The judges have a short memory for cars, and a long one for tricks: the same one again is worth less. */
  private add(trick: Trick) {
    if (this.done) return
    const seen = this.tally.get(trick.name) ?? { times: 0, points: 0 }, crush = Object.values(KINDS).some(k => k.name === trick.name)
    trick = { name: trick.name, points: Math.max(10, Math.round(trick.points * (crush ? 1 : Math.max(0.3, 1 - seen.times * 0.14)) / 10) * 10) }
    this.tally.set(trick.name, { times: seen.times + 1, points: seen.points + trick.points })
    this.chain.push(trick); this.hold = 1; this.car.tank = clamp(this.car.tank + trick.points / 6000, 0, 1)
    this.events.push({ kind: 'trick', trick })
  }
  private bank() {
    const { times, pot } = this
    this.score += pot * times; this.best = Math.max(this.best, pot * times); this.events.push({ kind: 'bank', points: pot * times, times }); this.chain = []; this.hold = 0
  }
  /** Back on its wheels, in the middle of somewhere flat. */
  recover() {
    const { car, stage } = this, spots = [stage.start, ...stage.ramps.map(r => ({ x: r.x - Math.sin(r.yaw) * (r.long / 2 + 12), z: r.z - Math.cos(r.yaw) * (r.long / 2 + 12), yaw: r.yaw }))].filter(p => stage.inside(p.x, p.z) > 6)
    const p = spots.reduce((a, b) => Math.hypot(a.x - car.x, a.z - car.z) < Math.hypot(b.x - car.x, b.z - car.z) ? a : b)
    car.reset(p.x, p.z, p.yaw); this.chain = []; this.hold = 0; this.stand = 0
  }
}
