// Lets the computer put on whole shows and prints what they were worth: node tests/play.mjs [arena] [goes]
import { modules } from './harness.mjs'
const { server, result: [{ ARENAS }, { Arena }, { Show }, { CARS }] } = await modules(['game/Arenas', 'game/Arena', 'game/Show', 'game/Car'])
const only = Number(process.argv[2]), goes = Number(process.argv[3]) || 4
for (const [n, def] of ARENAS.entries()) {
  if (only && n !== only - 1) continue
  console.log(`\n${def.name} (${def.stars.join(', ')})`)
  for (const car of CARS) {
    const runs = Array.from({ length: goes }, (_, seed) => {
      const show = new Show(new Arena(def), { car, auto: true, seed: seed + 1 }); let air = 0, top = 0, most = 0
      while (!show.done && show.time < 130) { show.step(1 / 120); if (show.car.flying) air++; top = Math.max(top, show.car.v); most = Math.max(most, show.car.air) }
      return { show, air: air / 120, top, most }
    })
    const mean = f => runs.reduce((a, r) => a + f(r), 0) / goes, all = new Map(); for (const { show } of runs) for (const [k, v] of show.tally) all.set(k, (all.get(k) ?? 0) + v.times)
    console.log(`  ${car.name.padEnd(8)} ${runs.map(r => String(r.show.score).padStart(6)).join(' ')} | crashes ${mean(r => r.show.crashes).toFixed(1)} crushed ${mean(r => r.show.crushed).toFixed(0)}/${runs[0].show.stage.junk.length} air ${mean(r => r.air).toFixed(0)}s longest ${Math.max(...runs.map(r => r.most)).toFixed(1)}s top ${mean(r => r.top).toFixed(0)} ends ${mean(r => r.show.time).toFixed(0)}s`)
    if (car === CARS[0]) console.log('    ' + [...all].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / goes).toFixed(1)}`).join(', '))
  }
}
await server.close()
