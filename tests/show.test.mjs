// Ninety seconds, chains, and what they're worth.
import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { modules } from './harness.mjs'
const { server, result: [{ ARENAS, SHOW }, { Arena }, { Show, CHAIN }, { CARS, COAST }] } = await modules(['game/Arenas', 'game/Arena', 'game/Show', 'game/Car'])
after(() => server.close())
const STEP = 1 / 120, T = Math.PI * 2
const show = () => { const s = new Show(new Arena(ARENAS[1]), { car: CARS[0] }); s.countdown = 0; return s }
const jump = (s, j) => { s.car.jump = { air: 1, high: 3, flip: 0, roll: 0, spin: 0, clean: false, crashed: false, ...j }; s.step(STEP) }
const wait = (s, seconds) => { for (let t = 0; t < seconds; t += STEP) s.step(STEP) }

test('nothing moves until the lights go out', () => { const s = new Show(new Arena(ARENAS[0]), { car: CARS[0] }); for (let t = 0; t < 3; t += STEP) s.step(STEP, { ...COAST, throttle: 1 }); assert.ok(s.countdown > 0 && s.car.v === 0 && s.left === SHOW) })
test('different tricks multiply, and are banked after a rest', () => {
  const s = show(); jump(s, { flip: T }); jump(s, { roll: T }); assert.equal(s.times, 2); assert.equal(s.score, 0)
  const { pot } = s; wait(s, CHAIN.hold + 0.1); assert.equal(s.score, pot * 2); assert.equal(s.chain.length, 0)
})
test('the same trick again is worth less, and doesn’t multiply', () => { const s = show(); jump(s, { flip: T }); jump(s, { flip: T }); assert.equal(s.times, 1); assert.ok(s.chain[1].points < s.chain[0].points) })
test('landing on the roof loses the chain, but not what’s banked', () => {
  const s = show(); jump(s, { flip: T }); wait(s, CHAIN.hold + 0.1); const { score } = s; jump(s, { roll: T }); s.car.over = 2; s.step(STEP)
  assert.equal(s.crashes, 1); assert.equal(s.chain.length, 0); wait(s, 3); assert.equal(s.score, score); assert.ok(s.events.some(e => e.kind === 'lost'))
})
test('tricks fill the boost', () => { const s = show(); s.car.tank = 0.1; jump(s, { flip: T }); assert.ok(s.car.tank > 0.2) })
test('it ends after ninety seconds, once everything has come down', () => {
  const s = show(); s.left = 0.05; Object.assign(s.car, { y: s.car.y + 6, vy: 4, v: 10 }); s.step(STEP); s.step(STEP); wait(s, 0.3); assert.ok(!s.done && !s.left, 'still in the air'); wait(s, 5); assert.ok(s.done)
})
test('rescue puts it somewhere sensible', () => { const s = show(); Object.assign(s.car, { x: 70, z: 50, tilt: 3 }); s.recover(); assert.ok(s.stage.inside(s.car.x, s.car.z) > 6 && Math.abs(s.car.tilt) < 0.3) })
