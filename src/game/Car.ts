import { clamp, wrap } from './Arena.ts'
import type { Arena, Junk } from './Arena.ts'
import { KINDS } from './Arenas.ts'

export interface Drive { steer: number; throttle: number; brake: number; boost: number; handbrake: number }
export const COAST: Drive = { steer: 0, throttle: 0, brake: 0, boost: 0, handbrake: 0 }

/** What every truck shares. Angles are in radians. */
export const CAR = {
  halfWidth: 1.55, halfLength: 2.3,
  /** Where the wheels are, from the middle (m). */
  track: 1.3, axle: 1.55,
  top: 28, // m/s
  accel: 19, // m/s² from rest, falling to nothing at top speed
  braking: 30, reverse: 10,
  corner: 25, // the most the tyres turn the truck (m/s²)
  steer: 2.8, // the most the nose turns (rad/s)
  /** More push and more speed, for `lasts` seconds a tank. Tricks fill it, and it fills `trickle` of itself a second. */
  boost: { push: 18, top: 1.25, lasts: 3, trickle: 0.035 },
  gravity: 18,
  /** Springs hang down this far before the truck is off the ground (m). */
  hang: 0.4,
  /** The highest step that the tyres will climb (m). */
  climb: 1.1,
  /** In the air: the quickest it flips, rolls and spins, how soon it gets there, and how hard it straightens itself up. */
  air: { flip: 5.3, roll: 5.6, spin: 5.2, quick: 7, level: 7 },
  /** How far from level it can land and stay on its wheels, and how near counts as clean. */
  land: { tilt: 0.95, bank: 0.85, clean: 0.2 },
  /** The nose comes up on the boost and goes over backwards past `over`. */
  lift: { boost: 9.5, weight: 5.2, over: 1.4 },
  /** Seconds on its roof before somebody turns it over. */
  over: 2,
}
export type Model = 'maureen' | 'flossie' | 'bernard' | 'nibbles'
export interface CarDef { id: Model; name: string; note: string; colour: number; number: number; top: number; accel: number; corner: number; /** How quickly it turns in the air. */ spin: number; /** How crooked it can land. */ sturdy: number; /** What its crushing is worth. */ heavy: number }
/** Each as a share of an ordinary monster truck, if there were one. */
export const CARS: CarDef[] = [
  { id: 'maureen', name: 'Maureen', note: 'Good at everything. Sorry about your car', colour: 0xd8352c, number: 21, top: 1, accel: 1, corner: 1, spin: 1, sturdy: 1, heavy: 1 },
  { id: 'flossie', name: 'Flossie', note: 'Light on her feet. Woolly everywhere else', colour: 0xf3ead6, number: 8, top: 0.97, accel: 1.02, corner: 1.04, spin: 1.2, sturdy: 0.92, heavy: 0.8 },
  { id: 'bernard', name: 'Bernard', note: 'Lands like a wardrobe, on his feet', colour: 0x37b78c, number: 60, top: 0.94, accel: 0.94, corner: 0.95, spin: 0.9, sturdy: 1.25, heavy: 1.4 },
  { id: 'nibbles', name: 'Nibbles', note: 'Very fast. Do not hand-feed', colour: 0x3f7fd0, number: 77, top: 1.08, accel: 1.08, corner: 0.97, spin: 1.05, sturdy: 0.85, heavy: 0.9 },
]

/** What the garage has in stock. */
export const PAINTS: [name: string, colour: number][] = [
  ['Post box', 0xd8352c], ['Marmalade', 0xf08a2c], ['Custard', 0xffc23d], ['Pistachio', 0x37b78c],
  ['Bubblegum', 0xf27fb2], ['Council blue', 0x3f7fd0], ['Plum', 0x8d5bd1], ['Clotted cream', 0xf3ead6],
]

/** How far sideways a truck has to be before its tyres pull as hard as they can (radians). */
const bend = (loose: number) => 0.03 + 0.4 * loose
/** What somebody did between leaving the ground and meeting it again: seconds, and radians turned each way. */
export interface Jump { air: number; high: number; flip: number; roll: number; spin: number; clean: boolean; crashed: boolean }

/**
 * A monster truck. On the ground it's an arcade car: the tyres pull the way it's going round to the way it's pointing, but only so hard.
 * In the air it can turn any way it likes, as long as the wheels are underneath when it comes down.
 */
export class Car {
  readonly stage: Arena
  readonly def: CarDef
  x = 0; z = 0
  /** Where the nose points, and which way the truck is going. They differ in a slide. */
  yaw = 0; way = 0
  v = 0
  /** Height of the wheels (m), how fast that is changing, how far that is off the ground, and how long it has been (s). */
  y = 0; vy = 0; height = 0; air = 0
  /** Nose up, and right side up, from level. */
  tilt = 0; bank = 0
  /** How far the nose is up off the front wheels, or (less than 0) the tail off the back ones. */
  lift = 0
  /** How fast each is changing. */
  private dTilt = 0; private dBank = 0; private dYaw = 0; private dLift = 0
  /** How high whatever is under the wheels has it, eased. */
  private perch = 0
  steer = 0; throttle = 0
  braking = false; boosting = false
  /** The boost, 0 to 1. */
  tank = 0.5
  /** How hard the tyres are sliding, 0 to 1. */
  slide = 0
  /** Hardest knock and landing since the game last read them (m/s). */
  hit = 0; landed = 0
  /** What it has driven over since the show last looked, and how hard it came down on it. */
  squashed: { item: Junk; fall: number }[] = []
  /** The last jump, until the show reads it. */
  jump?: Jump
  private flight = { flip: 0, roll: 0, spin: 0, high: 0 }
  /** Whether the pedal has been let go since it took off: holding it all the way over a ramp isn't asking for a backflip. */
  private armed = false
  /** Radians turned on the spot without a break. */
  donut = 0
  /** Seconds left upside down. */
  over = 0

  constructor(stage: Arena, def: CarDef) { this.stage = stage; this.def = def }

  reset(x: number, z: number, yaw: number) {
    Object.assign(this, { x, z, y: this.stage.land(x, z), vy: 0, height: 0, air: 0, yaw, way: yaw, v: 0, tilt: 0, bank: 0, lift: 0, dTilt: 0, dBank: 0, dYaw: 0, dLift: 0, perch: 0, steer: 0, throttle: 0, slide: 0, hit: 0, landed: 0, donut: 0, over: 0, braking: false, boosting: false, jump: undefined })
    this.squashed = []; this.settle(1)
  }
  get flying() { return this.air > 0.05 }
  get surface() { return this.stage.def.surface }
  get top() { return CAR.top * this.def.top * this.stage.feel.top }

  step(dt: number, drive: Drive) {
    if (this.over > 0) { this.lie(dt); return }
    const { throttle, brake, boost, steer } = drive
    this.steer = steer; this.throttle = throttle
    this.boosting = boost > 0 && this.tank > 0; this.braking = brake > 0 && this.v > 0.5
    this.tank = clamp(this.tank + dt * (this.boosting ? -1 / CAR.boost.lasts : CAR.boost.trickle), 0, 1)
    if (this.flying) this.tumble(dt, drive); else this.roll(dt, drive)
    const { x, z } = this
    this.x += Math.sin(this.way) * this.v * dt; this.z += Math.cos(this.way) * this.v * dt
    this.solids(x, z); this.crush(); this.fly(dt, x, z)
    if (!this.flying && !this.over) this.settle(1 - Math.exp(-16 * dt))
  }

  /** Driving, with at least two wheels on the ground. */
  private roll(dt: number, { steer, throttle, brake, handbrake }: Drive) {
    const on = this.stage.feel, top = this.top * (this.boosting ? CAR.boost.top : 1), speed = Math.abs(this.v)
    // Round and round on the spot, for as long as anybody can stand it.
    if (handbrake && throttle && Math.abs(steer) > 0.4 && speed < 16) {
      const turn = -Math.sign(steer) * 4.6 * dt
      this.v += (5 - this.v) * Math.min(1, 2.5 * dt); this.yaw = wrap(this.yaw + turn); this.way = wrap(this.yaw - Math.sign(turn) * 0.9)
      this.donut = Math.sign(turn) === Math.sign(this.donut || turn) ? this.donut + turn : 0; this.slide = 1; this.raise(dt, 0, 0)
      return
    }
    this.donut = 0
    const bite = 0.5 + 0.5 * on.grip
    if (brake > 0) this.v = this.v > 0.3 ? Math.max(0, this.v - CAR.braking * bite * brake * dt) : Math.max(-CAR.reverse, this.v - CAR.accel * 0.7 * dt)
    else if ((throttle > 0 || this.boosting) && !handbrake) {
      const push = CAR.accel * bite * this.def.accel * throttle * Math.max(0, 1 - (Math.max(0, this.v) / top) ** 2) * 1.2 + (this.boosting ? CAR.boost.push * Math.max(0, 1 - this.v / top) * 2 : 0)
      this.v += (this.v < 0 ? CAR.braking : push) * dt
    } else this.v -= Math.sign(this.v) * Math.min(speed, 6 * dt)
    if (handbrake > 0) this.v -= Math.sign(this.v) * Math.min(Math.abs(this.v), 11 * dt)
    this.v -= this.v * on.drag * dt + clamp(Math.sin(this.tilt - this.lift), -0.6, 0.6) * 7 * dt
    if (this.v > top) this.v = Math.max(top, this.v - 9 * dt)
    this.raise(dt, throttle, brake)

    // Steering turns the nose. The tyres then turn the truck, as hard as they can and no harder.
    const loose = handbrake > 0 && speed > 6, hold = CAR.corner * this.def.corner * on.grip, slip = wrap(this.yaw - this.way), most = loose ? 1.05 : 0.42 + on.loose * 0.3
    let turn = -steer * Math.sign(this.v || 1) * (loose ? Math.min(CAR.steer, hold * 2.3 / speed) : Math.min(CAR.steer * clamp(speed / 5, 0, 1), hold * (1.32 + on.loose * 0.45) / Math.max(speed, 1)))
    if (turn * slip > 0) turn *= Math.max(0, 1 - Math.abs(slip) / most) // the further out the tail, the less it turns
    if (Math.abs(steer) < 0.2) turn -= slip * 2.2 * on.loose // let go of the wheel, and the nose comes back into line
    this.yaw = wrap(this.yaw + turn * dt)
    const off = wrap(this.yaw - this.way), pull = Math.min(hold * (loose ? 0.75 : 1) * Math.min(1, Math.abs(off) / bend(on.loose) + 0.04) / Math.max(speed, 1), 9), fix = clamp(off, -pull * dt, pull * dt)
    this.way = speed < 3 ? this.yaw : wrap(this.way + fix)
    this.v -= this.v * Math.sin(off - fix) ** 2 * (1.5 - on.loose) * dt
    this.slide = speed < 5 ? 0 : Math.max(loose ? 0.45 : 0, this.braking && speed > 18 ? 0.4 : 0, clamp((Math.abs(slip) - 0.16) * 3.4, 0, 1))
  }
  /** Wheelies, and the other sort. Boost brings the nose up; letting go of it lets the nose down slowly, the pedal quicker, and the brakes at once. */
  private raise(dt: number, throttle: number, brake: number) {
    const { boost, weight, over } = CAR.lift, up = this.boosting && !brake, stop = brake > 0 && this.v > 13
    if (stop && this.lift <= 0.05) this.dLift += (-3.4 * this.def.spin - this.dLift) * Math.min(1, 6 * dt)
    else if (this.lift < 0) this.dLift += (up ? boost : 7) * dt
    else this.dLift += ((up ? boost * (0.75 + 0.25 * this.def.spin) : brake ? -14 : 0) - weight * (up ? 1 : throttle ? 0.34 : 1.1) * Math.cos(this.lift)) * dt
    const was = this.lift
    this.lift += this.dLift * dt
    if (this.lift < -0.8) { this.lift = -0.8; this.dLift = 0 }
    if (was * this.lift < 0 || !was && this.dLift < 0 && !stop) { if (was > 0.35) this.landed = Math.max(this.landed, 8); this.lift = 0; this.dLift = 0 } // back on all fours
    if (this.lift > over) this.crash(Math.PI, 0)
  }

  /** In the air. The pedals turn it end over end, the wheel turns it round, and with the handbrake on, the wheel rolls it over. */
  private tumble(dt: number, { steer, throttle, brake, handbrake }: Drive) {
    const { flip, roll, spin, quick, level } = CAR.air, { spin: agile } = this.def, ease = Math.min(1, quick * dt)
    if (!throttle) this.armed = true
    const ends = brake ? -1 : throttle && this.armed ? 1 : 0, over = handbrake ? -steer : 0, round = handbrake ? 0 : -steer
    const free = (at: number, speed: number, to: number) => { const off = wrap(at - to); return Math.abs(off) < 1.5 ? speed + (-off * level - speed * 4.4) * dt : speed * (1 - 0.3 * dt) }
    this.dTilt = ends ? this.dTilt + (ends * flip * agile - this.dTilt) * ease : free(this.tilt, this.dTilt, clamp(Math.atan2(this.vy, 16), -0.5, 0.5) * 0.8)
    this.dBank = over ? this.dBank + (over * roll * agile - this.dBank) * ease : free(this.bank, this.dBank, 0)
    this.dYaw += (round * spin * agile - this.dYaw) * (round ? ease : Math.min(1, 5 * dt))
    this.tilt += this.dTilt * dt; this.bank += this.dBank * dt; this.yaw = wrap(this.yaw + this.dYaw * dt)
    this.flight.flip += this.dTilt * dt; this.flight.roll += this.dBank * dt; this.flight.spin += this.dYaw * dt; this.flight.high = Math.max(this.flight.high, this.height)
    this.v -= this.v * 0.04 * dt; this.slide = 0; this.donut = 0; this.lift = 0
  }
  /** Follows the ground up and down, and leaves it where it drops away faster than the truck can fall. `x` and `z` are where it was. */
  private fly(dt: number, x: number, z: number) {
    const { stage } = this, high = this.under()
    this.perch += (high - this.perch) * (this.flying ? 1 : 1 - Math.exp(-14 * dt))
    const land = stage.land(this.x, this.z), ground = land + this.perch
    this.vy -= CAR.gravity * dt
    const free = this.y + this.vy * dt
    if (free > ground + 0.002) {
      if (!this.air) { this.flight = { flip: 0, roll: 0, spin: 0, high: 0 }; this.armed = !this.throttle; this.dYaw = 0; this.dTilt = 0; this.dBank = 0; this.tilt = Math.atan(this.pitch()) + this.lift; this.lift = 0; this.dLift = 0 }
      this.y = free; this.height = free - ground
      this.air = this.height > CAR.hang || this.air > 0.05 ? this.air + dt : 1e-6
      return
    }
    const climb = clamp((land - stage.land(x, z)) / dt, -30, 17), fall = climb - this.vy
    this.y = ground; this.vy = climb; this.height = 0
    if (this.flying) this.touch(fall)
    this.air = 0
  }
  /** Down again, one way up or another. */
  private touch(fall: number) {
    const { tilt: far, bank: wide, clean } = CAR.land, { sturdy } = this.def, tilt = wrap(this.tilt - Math.atan(this.pitch())), bank = wrap(this.bank - Math.atan(this.across())), crashed = Math.abs(tilt) > far * sturdy || Math.abs(bank) > wide * sturdy
    this.landed = Math.max(this.landed, fall); this.flat(fall)
    const slip = Math.abs(wrap(this.yaw - this.way))
    this.jump = { air: this.air, high: this.flight.high, flip: this.flight.flip, roll: this.flight.roll, spin: this.flight.spin, clean: Math.abs(tilt) < clean && Math.abs(bank) < clean && Math.min(slip, Math.PI - slip) < 0.35, crashed }
    if (crashed) { this.crash(Math.abs(tilt) > far * sturdy ? Math.PI * Math.sign(tilt) : 0, Math.abs(tilt) > far * sturdy ? 0 : Math.abs(bank) > 2.2 ? Math.PI : Math.PI / 2 * Math.sign(bank)); return }
    if (slip > Math.PI / 2) { this.v = -this.v; this.way = wrap(this.way + Math.PI) } // it came down backwards, and carries on that way
    this.v *= 1 - Math.min(0.25, Math.abs(tilt) * 0.2 + Math.abs(bank) * 0.2)
    this.lift = clamp(tilt, 0, 0.8) * (this.v > 0 ? 1 : 0); this.dLift = 0; this.tilt = wrap(this.tilt); this.bank = wrap(this.bank)
  }
  /** Over it goes: `tilt` and `bank` are how it ends up. */
  private crash(tilt: number, bank: number) {
    this.over = CAR.over; this.end = [tilt, bank]; this.tilt = wrap(this.tilt); this.bank = wrap(this.bank); this.lift = 0; this.dLift = 0; this.air = 0; this.height = 0; this.boosting = false; this.hit = Math.max(this.hit, 12)
  }
  private end: [number, number] = [0, 0]
  /** Lying there, sliding to a stop, until somebody turns it over. */
  private lie(dt: number) {
    this.over -= dt; this.boosting = this.braking = false; this.throttle = 0; this.slide = 0
    const { x, z } = this, up = this.over < 0.4, ease = 1 - Math.exp(-(up ? 12 : 7) * dt)
    this.v -= this.v * 1.7 * dt; this.x += Math.sin(this.way) * this.v * dt; this.z += Math.cos(this.way) * this.v * dt
    this.solids(x, z); this.y = this.stage.land(this.x, this.z); this.vy = 0; this.perch = 0
    this.tilt += wrap((up ? 0 : this.end[0]) - this.tilt) * ease; this.bank += wrap((up ? 0 : this.end[1]) - this.bank) * ease
    if (this.over <= 0) { this.over = 0; this.v = 0; this.way = this.yaw; this.tilt = wrap(this.tilt); this.bank = wrap(this.bank); this.tank = Math.max(this.tank, 0.25) }
  }

  /** Where each wheel is on the ground: back right, back left, front right, front left. */
  wheels(): [number, number][] { const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw); return [-1, 1].flatMap(u => [1, -1].map((v): [number, number] => [this.x + sin * u * CAR.axle - cos * v * CAR.track, this.z + cos * u * CAR.axle + sin * v * CAR.track])) }
  /** Height of the ground under a point, with whatever is on it. */
  ground(x: number, z: number) { return this.stage.land(x, z) + this.stage.on(x, z).high }
  /** How high things have the truck: between the average of the wheels and the highest. */
  private under() { const all = [...this.wheels(), [this.x, this.z] as [number, number]].map(([x, z]) => this.stage.on(x, z).high); return Math.max(...all) * 0.6 + all.reduce((a, b) => a + b) / 5 * 0.4 }
  private pitch() { const [a, b, c, d] = this.wheels().map(([x, z]) => this.ground(x, z)); return clamp((c + d - a - b) / (4 * CAR.axle), -0.9, 0.9) }
  private across() { const [a, b, c, d] = this.wheels().map(([x, z]) => this.ground(x, z)); return clamp((a + c - b - d) / (4 * CAR.track), -0.9, 0.9) }
  private settle(ease: number) { this.tilt += wrap(Math.atan(this.pitch()) + this.lift - this.tilt) * (this.lift ? Math.max(ease, 0.3) : ease); this.bank += wrap(Math.atan(this.across()) - this.bank) * ease }

  /** Squashes and smashes whatever the truck is on or in. */
  private crush() {
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), spots = [...this.wheels(), [this.x, this.z], [this.x + sin * 2.2, this.z + cos * 2.2], [this.x - sin * 2.2, this.z - cos * 2.2]]
    for (const item of this.stage.junk) {
      if (item.hit || Math.abs(item.x - this.x) > 9 || Math.abs(item.z - this.z) > 9) continue
      const { how, high } = KINDS[item.kind]
      if (this.y - this.stage.land(item.x, item.z) > (how === 'smash' ? high : high + 0.1)) continue // over the top of it
      if (how === 'drop' && !this.flying) continue
      if (spots.some(([x, z]) => this.stage.edge(item, x, z) > (how === 'smash' ? -0.4 : 0.1))) this.squash(item, Math.max(0, -this.vy))
    }
  }
  /** A bus only gives in to somebody landing on it. */
  private flat(fall: number) { for (const item of this.stage.junk) if (!item.hit && KINDS[item.kind].how !== 'smash' && this.wheels().some(([x, z]) => this.stage.edge(item, x, z) > 0)) this.squash(item, fall) }
  private squash(item: Junk, fall: number) {
    const { how, flat } = KINDS[item.kind]
    if (how === 'drop' && fall < 4) return
    item.hit = true; this.squashed.push({ item, fall })
    if (how === 'smash') { item.high = flat; if (!this.flying) this.v *= 0.95 }
  }

  /** The wall, the sides of the ramps, and buses. The truck is two circles, nose and tail. */
  private solids(x: number, z: number) {
    const { stage } = this
    const in0 = stage.inside(this.x, this.z)
    if (in0 < CAR.halfWidth) { const e = 0.5, nx = stage.inside(this.x + e, this.z) - stage.inside(this.x - e, this.z), nz = stage.inside(this.x, this.z + e) - stage.inside(this.x, this.z - e), l = Math.hypot(nx, nz) || 1; this.push(nx / l, nz / l, CAR.halfWidth - in0, 0) }
    // Too steep to climb: back to where it was, and along the side of it.
    const step = 0.7, dir = this.v < 0 ? -1 : 1, ax = this.x + Math.sin(this.way) * step * dir, az = this.z + Math.cos(this.way) * step * dir
    if (stage.land(ax, az) - Math.max(this.y, stage.land(this.x, this.z)) > CAR.climb) {
      const e = 1.2, gx = stage.land(ax - e, az) - stage.land(ax + e, az), gz = stage.land(ax, az - e) - stage.land(ax, az + e), l = Math.hypot(gx, gz)
      this.x = x; this.z = z
      if (l > 0.01) this.push(gx / l, gz / l, 0.04, 0); else this.v *= -0.25
    }
    for (const item of stage.junk) {
      const { how, wide, long } = KINDS[item.kind]
      if (how !== 'drop' || this.y > stage.land(item.x, item.z) + item.high - 0.9 || Math.abs(item.x - this.x) > 11 || Math.abs(item.z - this.z) > 11) continue
      const sin = Math.sin(item.yaw), cos = Math.cos(item.yaw)
      for (const end of [1.2, -1.2]) {
        const dx = this.x + Math.sin(this.yaw) * end - item.x, dz = this.z + Math.cos(this.yaw) * end - item.z, u = dx * cos - dz * sin, v = dx * sin + dz * cos, cu = u - clamp(u, -wide / 2, wide / 2), cv = v - clamp(v, -long / 2, long / 2), far = Math.hypot(cu, cv)
        if (far > CAR.halfWidth) continue
        const [nu, nv, deep] = far > 1e-6 ? [cu / far, cv / far, CAR.halfWidth - far] : [Math.sign(u) || 1, 0, wide / 2 - Math.abs(u) + CAR.halfWidth]
        this.push(nu * cos + nv * sin, -nu * sin + nv * cos, deep, end)
      }
    }
  }
  /** Moved out of something, bouncing off it a little. A graze costs little, and head-on costs nearly everything. */
  private push(nx: number, nz: number, deep: number, end: number) {
    this.x += nx * deep; this.z += nz * deep
    const vx = Math.sin(this.way) * this.v, vz = Math.cos(this.way) * this.v, into = -(vx * nx + vz * nz)
    if (into <= 0) return
    this.hit = Math.max(this.hit, into)
    const wx = vx + nx * into * 1.3, wz = vz + nz * into * 1.3, back = wx * Math.sin(this.yaw) + wz * Math.cos(this.yaw) < 0 ? -1 : 1
    this.v = Math.hypot(wx, wz) * back * (1 - Math.min(0.35, into * 0.018))
    if (Math.abs(this.v) > 0.5) this.way = Math.atan2(wx * back, wz * back)
    this.yaw = wrap(this.yaw + clamp((nx * Math.cos(this.yaw) - nz * Math.sin(this.yaw)) * (end || 1) * into * 0.02, -0.25, 0.25)) // and turned by it
  }
}
