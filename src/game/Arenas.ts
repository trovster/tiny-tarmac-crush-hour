export type Light = 'noon' | 'morning' | 'dusk' | 'rain' | 'sunset' | 'night'
export type Look = 'farm' | 'airport' | 'scrap' | 'beach' | 'roadworks' | 'stadium'
export type Surface = 'grass' | 'tarmac' | 'dirt' | 'sand' | 'mud'
/** Grip and top speed are shares of tarmac's. `loose` is how far sideways the tyres have to be before they pull, and `drag` slows everything down. */
export const SURFACES: Record<Surface, { grip: number; loose: number; drag: number; top: number }> = {
  tarmac: { grip: 1, loose: 0.12, drag: 0, top: 1 },
  dirt: { grip: 0.88, loose: 0.42, drag: 0.02, top: 0.98 },
  grass: { grip: 0.84, loose: 0.5, drag: 0.03, top: 0.97 },
  sand: { grip: 0.82, loose: 0.6, drag: 0.05, top: 0.95 },
  mud: { grip: 0.74, loose: 0.75, drag: 0.06, top: 0.94 },
}

/** Things to drive over. `squash` ones go flat, `smash` ones fly to bits, and `drop` ones are too tall to climb: land on them. */
export type Kind = 'car' | 'van' | 'caravan' | 'loo' | 'icecream' | 'stall' | 'hut' | 'bus'
export const KINDS: Record<Kind, { name: string; how: 'squash' | 'smash' | 'drop'; wide: number; long: number; high: number; flat: number; points: number }> = {
  car: { name: 'Car crush', how: 'squash', wide: 1.9, long: 4, high: 1.45, flat: 0.5, points: 300 },
  van: { name: 'Van crush', how: 'squash', wide: 2, long: 4.8, high: 1.95, flat: 0.65, points: 400 },
  caravan: { name: 'Caravan', how: 'smash', wide: 2.1, long: 4.6, high: 2.2, flat: 0.25, points: 500 },
  loo: { name: 'Portable toilet', how: 'smash', wide: 1.3, long: 1.3, high: 2.3, flat: 0.15, points: 350 },
  icecream: { name: 'Ice cream van', how: 'squash', wide: 2, long: 4.6, high: 2, flat: 0.65, points: 600 },
  stall: { name: 'Stall', how: 'smash', wide: 3, long: 1.8, high: 2.1, flat: 0.15, points: 200 },
  hut: { name: 'Beach hut', how: 'smash', wide: 2, long: 2.2, high: 2.7, flat: 0.2, points: 300 },
  bus: { name: 'Bus crush', how: 'drop', wide: 2.5, long: 9.6, high: 3, flat: 1.25, points: 1500 },
}

/** Its middle, the way it is driven up (degrees), and its size (m). A `kick` stops dead at the top, and a `table` has a flat top and a way down. */
export type Ramp = [kind: 'kick' | 'table', x: number, z: number, turn: number, long: number, wide: number, high: number]
/** A row of things: the middle of the first, which way they face, how many there are, and how far it is to the next. */
export type Row = [kind: Kind, x: number, z: number, turn: number, count?: number, dx?: number, dz?: number]
export interface ArenaDef {
  id: string; name: string; note: string; look: Look; light: Light; surface: Surface
  /** Half its length and width (m), to the wall. */
  half: [x: number, z: number]
  start: [x: number, z: number, turn: number]
  /** Points for each star. The first opens the next arena. */
  stars: [number, number, number]
  /** The one that somebody will be upset about. */
  prize: [name: string, kind: Kind, x: number, z: number, turn: number]
  ramps: Ramp[]; mounds: [x: number, z: number, r: number, high: number][]; junk: Row[]
}
/** How long a show lasts (s). */
export const SHOW = 90

export const ARENAS: ArenaDef[] = [
  {
    id: 'boot-sale', name: 'Boot Sale', note: 'A car boot sale, in a field', look: 'farm', light: 'morning', surface: 'grass', half: [66, 48], start: [-50, 0, 90], stars: [8000, 25000, 60000],
    prize: ['The vicar’s estate', 'car', 50, 33, 40],
    ramps: [['kick', -22, 0, 90, 11, 8, 3.4], ['kick', 26, -28, 270, 11, 7, 3.6], ['table', 10, 30, 90, 24, 9, 2.8]],
    mounds: [[-38, -28, 11, 2.4], [44, 8, 10, 2.2]],
    junk: [['car', -9, 0, 0, 5, 2.5], ['car', 4, -28, 0, 4, 2.5], ['stall', -46, 26, 90, 4, 6.5], ['van', -46, -8, 20], ['caravan', 24, 0, 70], ['car', 40, -14, 30, 2, 5, 4]],
  },
  {
    id: 'long-stay', name: 'Long Stay', note: 'The airport car park. Nobody will notice', look: 'airport', light: 'noon', surface: 'tarmac', half: [72, 50], start: [0, -40, 0], stars: [10000, 35000, 80000],
    prize: ['The pilot’s convertible', 'car', -58, -36, 45],
    ramps: [['kick', 0, -14, 0, 11, 8, 3.8], ['kick', -34, 22, 90, 12, 8, 4], ['kick', 44, 22, 270, 12, 8, 4], ['table', 42, -26, 0, 24, 9, 3]],
    mounds: [[-36, -18, 10, 2.2]],
    junk: [['car', -8, 0.5, 0, 7, 2.7], ['car', -8, 7, 0, 7, 2.7], ['bus', 5, 24, 0], ['van', -56, 0, 0, 3, 3.4], ['car', 60, -8, 90, 4, 0, 3], ['car', -20, -38, 0, 4, 2.8]],
  },
  {
    id: 'write-off', name: 'Write-Off', note: 'The scrapyard. They had it coming', look: 'scrap', light: 'sunset', surface: 'dirt', half: [68, 54], start: [-52, -38, 45], stars: [12000, 40000, 90000],
    prize: ['The boss’s limousine', 'van', 0, 0, 90],
    ramps: [['kick', -20, -20, 45, 12, 8, 4], ['kick', 22, 22, 225, 12, 8, 4], ['kick', 34, -34, 0, 11, 8, 3.6], ['kick', -36, 34, 180, 11, 8, 3.6]],
    mounds: [[-50, 6, 11, 3], [50, -2, 11, 3], [2, 40, 10, 2.4]],
    junk: [['car', -8, -8, 45, 3, 2, -2], ['car', 8, 8, 45, 3, 2, -2], ['car', 34, -20, 90, 4, 0, 2.6], ['car', -36, 20, 90, 4, 0, -2.6], ['bus', 0, -40, 90], ['van', 18, 44, 80, 2, 6, -2], ['car', -20, 46, 10, 2, -5]],
  },
  {
    id: 'shore-thing', name: 'Shore Thing', note: 'The beach, before anybody has paid', look: 'beach', light: 'noon', surface: 'sand', half: [76, 48], start: [-62, 0, 90], stars: [15000, 45000, 100000],
    prize: ['The mayor’s ice cream', 'icecream', 62, -34, 320],
    ramps: [['kick', -30, 0, 90, 12, 9, 4.2], ['table', 30, 26, 270, 26, 10, 3.2], ['kick', 42, -20, 270, 12, 8, 4], ['kick', -52, 30, 90, 11, 8, 3.6]],
    mounds: [[-6, -30, 12, 3.2], [10, 8, 9, 1.8], [56, 6, 11, 2.8], [-54, -28, 10, 2.4]],
    junk: [['icecream', -14, 0, 0, 3, 3], ['caravan', 20, -20, 0, 4, -3.2], ['hut', -36, 30, 0, 6, 3], ['car', 28, 4, 60, 3, 4, 3], ['stall', -30, -40, 0, 3, 7], ['van', 4, 40, 90, 2, 6]],
  },
  {
    id: 'contraflow', name: 'Contraflow', note: 'Roadworks, in the rain. Expect delays', look: 'roadworks', light: 'rain', surface: 'mud', half: [80, 46], start: [-66, -20, 90], stars: [18000, 50000, 110000],
    prize: ['The foreman’s pickup', 'van', -68, 34, 120],
    ramps: [['kick', -34, -20, 90, 12, 9, 4.2], ['kick', 40, 20, 270, 12, 9, 4.2], ['table', 34, -22, 90, 26, 10, 3.4], ['kick', -40, 22, 90, 11, 8, 3.8]],
    mounds: [[-4, 0, 12, 3], [62, 0, 11, 3], [-64, 6, 10, 2.6]],
    junk: [['van', -20, -20, 0, 4, 2.9], ['car', 26, 20, 0, 4, -2.6], ['loo', -28, 22, 0, 4, 2.2], ['bus', 14, 38, 90], ['car', 0, -38, 90, 4, 6], ['loo', 68, -30, 0, 3, 0, 2.4], ['car', -14, 22, 0, 2, 2.6]],
  },
  {
    id: 'main-event', name: 'Main Event', note: 'The stadium, under the lights', look: 'stadium', light: 'night', surface: 'dirt', half: [84, 56], start: [0, -48, 0], stars: [20000, 60000, 130000],
    prize: ['The sponsor’s sports car', 'car', 0, 48, 90],
    ramps: [['kick', 0, -24, 0, 13, 10, 4.8], ['kick', -46, 0, 90, 13, 9, 4.6], ['kick', 46, 0, 270, 13, 9, 4.6], ['table', -40, -36, 90, 26, 10, 3.6], ['table', 40, -36, 270, 26, 10, 3.6], ['kick', -52, 36, 90, 11, 8, 3.8], ['kick', 52, 36, 270, 11, 8, 3.8]],
    mounds: [[-66, 14, 11, 3], [66, 14, 11, 3], [0, 30, 10, 2.4]],
    junk: [['bus', -4, 2, 0], ['bus', 0, 2, 0], ['bus', 4, 2, 0], ['car', -32, 0, 0, 5, 2.6], ['car', 32, 0, 0, 5, -2.6], ['caravan', -36, 36, 0, 4, 3.2], ['icecream', 36, 36, 0, 3, -3.2], ['van', -14, -44, 0, 2, 3], ['van', 14, -44, 0, 2, -3], ['loo', -78, -14, 0, 4, 0, 2.2]],
  },
]
