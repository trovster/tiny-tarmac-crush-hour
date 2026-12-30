import { PerspectiveCamera, Vector3 } from 'three'
import type { Car } from './Car'
import { CAR } from './Car'
import { wrap } from './Arena'

// Low enough to see how high up you are.
const TILT = 67 * Math.PI / 180, FOV = 46, LOW = 22, HIGH = 31
const VIEW = 2 * Math.tan(FOV / 2 * Math.PI / 180) // metres seen from top to bottom, per metre away
const NARROWEST = 15 // always show at least this many metres across, so portrait pulls back

/** Behind and above the car, turning as the car turns. */
export class Chase {
  readonly camera = new PerspectiveCamera(FOV, 1, 2, 520)
  readonly focus = new Vector3()
  /** Where the car itself is. */
  readonly car = new Vector3()
  /** How far away the edge of the picture is (m), for fitting shadows. */
  reach = 50
  /** Share of the picture's width and height to move the car right and up by, to clear whatever is over the picture. */
  aside = 0; raise = 0
  /** Turns the view, for the artwork (radians). */
  swing = 0
  /** The way it's looking along the ground, as an angle and as a direction. */
  heading = 0
  readonly ahead = new Vector3()
  private yaw = 0
  private away = LOW
  private jolt = 0
  /** Height of the ground under the car, a little late so that a jump doesn't throw the picture about. */
  private high = 0
  private lift = 0
  /** How far it has come in from the seats, and so up (m). */
  private crowded = 0
  private aspect = 1
  resize(width: number, height: number) { this.aspect = width / height; this.camera.aspect = this.aspect; this.camera.updateProjectionMatrix() }
  /** Mostly where it's going, so that neither a skid nor a spin swings the picture. */
  private toward(c: Car) { return c.donut ? this.yaw : c.v < -1 && !c.flying ? c.yaw : c.flying || c.over ? c.way + (c.v < 0 ? Math.PI : 0) : c.way + wrap(c.yaw - c.way) * 0.4 }
  shake(amount: number) { this.jolt = Math.min(1, Math.max(this.jolt, amount)) }
  update(c: Car, dt: number, snap = false) {
    const pace = Math.min(1.15, Math.max(0, c.v) / CAR.top), ease = (rate: number) => snap ? 1 : 1 - Math.exp(-rate * dt)
    this.yaw = wrap(this.yaw + wrap(this.toward(c) - this.yaw) * ease(c.flying || c.donut ? 1.2 : 3.4))
    this.away += (Math.max(LOW + (HIGH - LOW) * pace + Math.min(6, c.height * 0.9), NARROWEST / (VIEW * this.aspect)) - this.away) * ease(1.6)
    this.high += (c.y - c.height * 0.45 - this.high) * ease(5)
    const yaw = this.yaw + this.swing, deep = this.away * VIEW, wide = deep * this.aspect, sin = Math.sin(yaw), cos = Math.cos(yaw)
    this.heading = yaw; this.ahead.set(sin, 0, cos)
    this.reach = 46 + Math.min(20, wide * 0.3)
    const lead = 2.6 - deep * this.raise, side = wide * this.aside
    this.car.set(c.x, c.y + 0.9, c.z)
    this.focus.set(c.x + sin * lead + cos * side, this.high, c.z + cos * lead - sin * side)
    this.jolt *= Math.exp(-5 * dt)
    const t = performance.now() / 1000, sx = Math.sin(t * 61) * this.jolt * 0.4, sz = Math.cos(t * 47) * this.jolt * 0.4, tall = Math.cos(TILT) * this.away
    let back = Math.sin(TILT) * this.away
    const whole = back; while (back > 4 && c.stage.inside(this.focus.x - sin * back, this.focus.z - cos * back) < 0) back -= 0.5 // not from behind somebody's head
    this.crowded += (whole - back - this.crowded) * ease(5); back = whole - this.crowded
    const up = tall + this.crowded * 0.55, x = this.focus.x - sin * back + sx, z = this.focus.z - cos * back + sz
    this.lift += (Math.max(0, c.stage.land(x, z) + 5 - this.high - up) - this.lift) * ease(3) // over the top of a hill, not through it
    this.camera.position.set(x, this.high + up + this.lift, z)
    this.camera.lookAt(this.focus.x + sx, this.high + 1, this.focus.z + sz)
  }
}
