![Tiny Tarmac: Crush Hour. A monster truck that is mostly a shark, in mid-air over three ice cream vans on a beach. One of the vans is flat. Behind it are a full stand of people and a big wheel.](public/assets/img/og-image.jpg)

# Tiny Tarmac: Crush Hour

> **Park on anything.**

[![Play Tiny Tarmac: Crush Hour](play-the-game.svg)](https://tiny-tarmac-crush-hour.games.trovster.com)
<br>
[Find out more](https://games.trovster.com/tiny-tarmac/crush-hour/)

A monster truck show. You have ninety seconds, an arena full of ramps, and everybody's cars. Points for tricks, points for flattening things, and a lot more points for doing both at once.

One of the Tiny Tarmac games: set in the same small world as [Tiny Tarmac](https://games.trovster.com/tiny-tarmac/), with no parcels.

## How to play

Every trick goes into a chain. Keep doing things and it keeps growing, multiplied by how many *different* tricks are in it, up to six. Drive quietly for a couple of seconds and it's banked. Land on the roof and it's gone.

- **In the air:** let go of Drive first, then Drive for a backflip or Brake for a front flip. Steer to spin, and Skid while steering for a barrel roll.
- **On the ground:** Boost lifts the nose for a wheelie, until it goes over the back. Brake hard from top speed for a nose stand. Drive, Skid and steer together for donuts.
- **Boost:** tricks fill it up. Use it before a ramp to go further.
- **Crushing:** cars, vans and caravans can be driven over, stalls, huts and toilets go to pieces, and buses need landing on. Falling on something is worth half as much again.
- **The prize:** each arena has something that belongs to somebody important.

| Arena | | Stars at |
| --- | --- | --- |
| 1. Boot Sale | A field, in the morning | 8,000, 25,000 and 60,000 |
| 2. Long Stay | An airport car park, at noon | 10,000, 35,000 and 80,000 |
| 3. Write-Off | A scrapyard, at sunset | 12,000, 40,000 and 90,000 |
| 4. Shore Thing | The beach, at noon | 15,000, 45,000 and 100,000 |
| 5. Contraflow | Roadworks, in the rain | 18,000, 50,000 and 110,000 |
| 6. Main Event | A stadium, at night | 20,000, 60,000 and 130,000 |

One star opens the next arena.

| Truck | |
| --- | --- |
| **Maureen** | A pickup, good at everything |
| **Flossie** | A sheep, and the quickest to spin |
| **Bernard** | A removal van: heavy, so everything it lands on is worth more |
| **Nibbles** | A shark: the fastest, and fussy about landings |

| | Keyboard | Touch |
| --- | --- | --- |
| Steer, spin | ← → or A D | Left thumb |
| Drive, backflip | ↑ or W | Drive |
| Brake, reverse, front flip | ↓ or S | Brake |
| Handbrake | Space | Skid |
| Boost | B | Boost |
| Rescue | R | ↻ |
| Pause / mute | P or Escape / M | Buttons |

It runs offline once it has loaded, and can be added to a phone's home screen.

## Development

```bash
npm install
npm run dev          # http://localhost:5173/
npm test             # the arenas, the tricks, the crushing, the rules, and the brand files
npm run build
npm run artwork      # icons, logo, artwork, social card and launch images: see docs/artwork.md
node tests/play.mjs  # the computer puts on a few shows in every arena, and prints what they were worth
```

`?arena=5` starts a show straight away, and `?unlock` opens every arena.

`src/game/Arenas.ts` describes the arenas, and `Arena.ts` turns each into something to drive on. `Car.ts` is the driving and the flying, `Show.ts` the points and `Driver.ts` the computer's turn behind the title, at a fixed 120 steps a second. None of those draw anything. `src/world/World.ts` draws an arena, with what's behind the seats from `scenes.ts` and everything that gets crushed from `junk.ts`. `src/cars.ts` makes the trucks. Three.js, TypeScript and Vite; every model and sound is made in code.
