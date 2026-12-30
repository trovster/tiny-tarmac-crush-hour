// What the truck can do with itself.
import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { modules } from './harness.mjs'
const { server, result: [{ ARENAS, KINDS }, { Arena }, { Car, CARS, CAR, COAST }, { name }] } = await modules(['game/Arenas', 'game/Arena', 'game/Car', 'game/Show'])
after(() => server.close())
const STEP = 1 / 120, flat = { ...ARENAS[1], ramps: [], mounds: [], junk: [], prize: ['Theirs', 'car', 60, 40, 0] }
const drop = (high, drive, setup = {}, car = CARS[0]) => { // from the air, doing whatever `drive` says
  const c = new Car(new Arena(flat), car); c.reset(0, 0, 0); Object.assign(c, { v: 18, y: c.y + high, vy: 8 }, setup)
  for (let t = 0; t < 5 && !c.jump; t += STEP) c.step(STEP, { ...COAST, ...drive(c, t) })
  return c
}
test('left alone, it lands on its wheels', () => { for (const car of CARS) { const c = drop(2, () => ({}), {}, car); assert.ok(c.jump.clean && !c.jump.crashed && !c.over, car.name) } })
test('holding Drive over a ramp does nothing silly; letting go first does', () => {
  const held = drop(4, () => ({ throttle: 1 }), { throttle: 1 }); assert.ok(Math.abs(held.jump.flip) < 0.8)
  const flip = drop(4, (c, t) => ({ throttle: t > 0.1 ? 1 : 0 }), { throttle: 1 }); assert.ok(flip.jump.flip > 2)
})
test('the pedals flip, the wheel spins, and the handbrake rolls', () => {
  const until = (key, turn, drive) => drop(5, c => Math.abs(c.flight[key]) < turn ? drive : {})
  assert.ok(until('flip', 5.2, { brake: 1 }).jump.flip < -4.5); assert.ok(Math.abs(until('spin', 2.6, { steer: 1 }).jump.spin) > 2.4); assert.ok(Math.abs(until('roll', 5, { steer: 1, handbrake: 1 }).jump.roll) > 4.5)
})
test('landing on the roof is a crash, and it gets better', () => {
  const c = drop(3, () => ({}), { tilt: Math.PI * 0.98, vy: -4, air: 0.2, flight: { flip: 0, roll: 0, spin: 0, high: 0 } }); assert.ok(c.jump.crashed && c.over > 0)
  for (let t = 0; t < CAR.over + 0.1; t += STEP) c.step(STEP, COAST)
  assert.ok(!c.over && Math.abs(c.tilt) < 0.2 && Math.abs(c.bank) < 0.2)
})
test('boost stands it up, and too much puts it on its back', () => {
  const c = new Car(new Arena({ ...flat, half: [400, 400] }), CARS[0]); c.reset(0, -300, 0); c.v = 12; c.tank = 9
  let up = 0; for (let t = 0; t < 4 && !c.over; t += STEP) { c.tank = 1; c.step(STEP, { ...COAST, throttle: 1, boost: 1 }); up = Math.max(up, c.lift) }
  assert.ok(up > 1.2 && c.over > 0)
})
test('names and prices', () => {
  const jump = { air: 1, high: 3, flip: 0, roll: 0, spin: 0, clean: false, crashed: false }, names = j => name({ ...jump, ...j }).map(t => t.name), T = Math.PI * 2
  assert.deepEqual(names({}), []); assert.deepEqual(names({ flip: T }), ['Backflip']); assert.deepEqual(names({ flip: -T }), ['Front flip']); assert.deepEqual(names({ flip: T * 2 }), ['Double backflip']); assert.deepEqual(names({ roll: -T }), ['Barrel roll'])
  assert.deepEqual(names({ spin: Math.PI }), ['180 spin']); assert.deepEqual(names({ spin: -T, clean: true }), ['360 spin', 'Clean landing']); assert.deepEqual(names({ air: 1.8 }), ['Big air']); assert.deepEqual(names({ flip: T, crashed: true }), [])
  assert.ok(name({ ...jump, flip: T * 2 })[0].points > 2 * name({ ...jump, flip: T })[0].points)
})
test('cars go flat, sheds go to pieces, and a bus has to be landed on', () => {
  const at = (kind, setup) => { const a = new Arena({ ...flat, junk: [[kind, 0, 0, 0]] }), c = new Car(a, CARS[0]); c.reset(0, -9, 0); Object.assign(c, setup); for (let t = 0; t < 1.5; t += STEP) c.step(STEP, { ...COAST, throttle: 1 }); return { item: a.junk.find(j => j.kind === kind), c } }
  for (const kind of Object.keys(KINDS)) if (KINDS[kind].how !== 'drop') { const { item, c } = at(kind, { v: 14 }); assert.ok(item.hit, kind); assert.ok(c.z > 3, `${kind} is in the way`) }
  const { item, c } = at('bus', { v: 14 }); assert.ok(!item.hit && c.z < 0, 'a bus from the side')
  assert.ok(at('bus', { z: -3, y: 7, vy: 0, v: 4 }).item.hit, 'a bus from above')
})
