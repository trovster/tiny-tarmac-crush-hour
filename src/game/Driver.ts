import { clamp, wrap } from './Arena.ts'
import type { Slope } from './Arena.ts'
import { CAR, COAST } from './Car.ts'
import type { Car, Drive } from './Car.ts'
import { KINDS } from './Arenas.ts'

type Goal = { x: number; z: number; ramp?: Slope; run?: boolean }
/** Drives for the title screen, the artwork and the tests: up a ramp, over with whatever there's time for, and on to the next. */
export class Driver {
  private car: Car
  private goal?: Goal
  private since = 0; private stuck = 0; private back = 0
  private plan = 0
  private seed: number
  constructor(car: Car, seed = 1) { this.car = car; this.seed = seed * 7919 + 13 }
  private rand() { this.seed = this.seed * 16807 % 2147483647; return this.seed / 2147483647 }
  /** Where a run up to a ramp starts: as far back as there's room for. */
  private foot(r: Slope) { let far = 22; const at = (d: number) => ({ x: r.x - Math.sin(r.yaw) * (r.long / 2 + d), z: r.z - Math.cos(r.yaw) * (r.long / 2 + d) }); while (far > 6 && this.car.stage.inside(at(far).x, at(far).z) < 5) far--; return at(far) }
  private choose(): Goal {
    const { car } = this, far = (p: { x: number; z: number }) => Math.hypot(p.x - car.x, p.z - car.z), whole = car.stage.junk.filter(j => !j.hit && KINDS[j.kind].how !== 'drop')
    const all: [number, Goal][] = [...car.stage.ramps.map((ramp): [number, Goal] => { const p = this.foot(ramp); return [far(p) + this.rand() * 45, { ...p, ramp }] }), ...whole.map((j): [number, Goal] => [far(j) + 26 + this.rand() * 40, j])]
    return all.reduce((a, b) => b[0] < a[0] ? b : a)[1]
  }
  think(dt: number): Drive {
    const { car } = this
    if (car.over) { this.goal = undefined; return COAST }
    if (car.flying) return this.trick()
    this.plan = 0; this.wait = 0; this.since += dt
    if (this.back > 0) { this.back -= dt; return { ...COAST, brake: 1, steer: 0.6 } }
    this.stuck = Math.abs(car.v) < 2 ? this.stuck + dt : 0
    if (this.stuck > 0.9) { this.stuck = 0; this.back = 1; this.goal = undefined }
    if (!this.goal || this.since > 11) { this.goal = this.choose(); this.since = 0 }
    const g = this.goal, r = g.ramp
    if (r && !g.run && Math.hypot(g.x - car.x, g.z - car.z) < 9) this.goal = { x: r.x + Math.sin(r.yaw) * r.long / 2, z: r.z + Math.cos(r.yaw) * r.long / 2, ramp: r, run: true }
    if ((g.run || !r) && Math.hypot(g.x - car.x, g.z - car.z) < 3.5) this.goal = undefined
    let dx = g.x - car.x, dz = g.z - car.z
    if (r && g.run) { const along = -(dx * Math.sin(r.yaw) + dz * Math.cos(r.yaw)), at = Math.min(0, along + 9); dx = g.x + Math.sin(r.yaw) * at - car.x; dz = g.z + Math.cos(r.yaw) * at - car.z }
    const off = wrap(Math.atan2(dx, dz) - car.yaw), far = Math.hypot(dx, dz), sharp = Math.abs(off) > 0.5, slow = !g.run && Math.abs(car.v) > (sharp ? 11 : 9 + far * 0.8)
    if (g.run && Math.abs(off) > 1.2) this.goal = undefined
    return { steer: clamp(-off * 2.4, -1, 1), throttle: slow ? 0 : 1, brake: slow && car.v > 13 ? 1 : 0, boost: g.run && car.tank > 0.15 && Math.abs(off) < 0.15 && car.lift < 0.25 ? 1 : 0, handbrake: 0 }
  }
  /** Picks something there's time for, does it, and lets the truck straighten up. */
  private trick(): Drive {
    const { car } = this, left = (car.vy + Math.sqrt(Math.max(0, car.vy ** 2 + 2 * CAR.gravity * car.height))) / CAR.gravity
    if (!this.plan) { const turn = Math.PI * 2 / (CAR.air.flip * car.def.spin) + 0.2; this.plan = left > turn ? 1 + Math.floor(this.rand() * 4) : 5; this.turned = 0; this.last = [car.tilt, car.bank] }
    this.turned += this.plan === 3 ? car.bank - this.last[1] : car.tilt - this.last[0]; this.last = [car.tilt, car.bank]
    const go = Math.abs(this.turned) < 4.9
    if (this.wait < 2) { this.wait++; return COAST } // lets go of the pedal first
    switch (this.plan) {
      case 1: return go ? { ...COAST, throttle: 1 } : COAST
      case 2: return go ? { ...COAST, brake: 1 } : COAST
      case 3: return go ? { ...COAST, steer: 1, handbrake: 1 } : COAST
      case 4: return left > 0.35 ? { ...COAST, steer: 1 } : COAST
      default: return COAST
    }
  }
  private turned = 0
  private last: [number, number] = [0, 0]
  private wait = 0
}
