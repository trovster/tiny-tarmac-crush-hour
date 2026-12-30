// Everything in every arena is inside it, can be got at, and can be driven on.
import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { modules } from './harness.mjs'
const { server, result: [{ ARENAS, KINDS }, { Arena }, { Car, CARS, COAST }, { unlocked }] } = await modules(['game/Arenas', 'game/Arena', 'game/Car', 'game/Storage'])
after(() => server.close())
const STEP = 1 / 120

for (const def of ARENAS) {
  test(`${def.name}: nothing is through the wall, or on top of anything else`, () => {
    const a = new Arena(def)
    assert.ok(a.inside(a.start.x, a.start.z) > 5, 'the start')
    for (const j of a.junk) assert.ok(a.inside(j.x, j.z) > KINDS[j.kind].long / 2, `${j.kind} at ${j.x}, ${j.z}`)
    for (const r of a.ramps) assert.ok(a.inside(r.x, r.z) > 4, `ramp at ${r.x}, ${r.z}`)
    for (const j of a.junk) assert.equal(a.slope ? Math.max(...a.ramps.map(r => a.slope(r, j.x, j.z))) : 0, 0, `${j.kind} on a ramp`)
    for (const [i, p] of a.junk.entries()) for (const q of a.junk.slice(i + 1)) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > 1.7, `${p.kind} and ${q.kind} at ${p.x}, ${p.z}`)
    assert.equal(a.junk.filter(j => j.prize).length, 1)
  })
  test(`${def.name}: every ramp throws a truck into the air, and down the other side`, () => {
    for (const r of new Arena(def).ramps) {
      const a = new Arena(def), car = new Car(a, CARS[0]), sin = Math.sin(r.yaw), cos = Math.cos(r.yaw), back = r.long / 2 + 6
      car.reset(r.x - sin * back, r.z - cos * back, r.yaw); car.v = 22
      let air = 0
      for (let t = 0; t < 5; t += STEP) { car.step(STEP, { ...COAST, throttle: 1 }); air = Math.max(air, car.air); if (car.air > 0.3 || car.v < 1) break }
      assert.ok(air > (r.kind === 'kick' ? 0.29 : 0.1), `ramp at ${r.x}, ${r.z} gave ${air.toFixed(2)} s`)
    }
  })
}
test('the walls hold', () => {
  for (const def of ARENAS) for (const steer of [-0.3, 0, 0.3]) {
    const a = new Arena(def), car = new Car(a, CARS[3])
    car.reset(a.start.x, a.start.z, a.start.yaw)
    for (let t = 0; t < 20; t += STEP) { car.step(STEP, { ...COAST, throttle: 1, boost: 1, steer }); assert.ok(a.inside(car.x, car.z) > -0.5 && Number.isFinite(car.y), `${def.name} at ${car.x}, ${car.z}`) }
  }
})
test('one star opens the next arena', () => {
  const kept = new Map(); globalThis.localStorage = { getItem: k => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)) }
  assert.ok(unlocked(ARENAS, 0) && !unlocked(ARENAS, 1))
  return server.ssrLoadModule('/src/game/Storage.ts').then(({ saveShow }) => {
    assert.deepEqual(saveShow(ARENAS[0].id, ARENAS[0].stars[0] - 10), { best: ARENAS[0].stars[0] - 10, record: false }); assert.ok(!unlocked(ARENAS, 1))
    saveShow(ARENAS[0].id, ARENAS[0].stars[0]); assert.ok(unlocked(ARENAS, 1) && !unlocked(ARENAS, 2))
    assert.deepEqual(saveShow(ARENAS[0].id, 5), { best: ARENAS[0].stars[0], record: false }); assert.ok(saveShow(ARENAS[0].id, 99999).record)
  })
})
