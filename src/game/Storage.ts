const NS = 'tt-crush'

function read<T>(key: string, fallback: T, valid: (v: T) => boolean): T {
  try {
    const v = localStorage.getItem(`${NS}:${key}`), value = v === null ? fallback : JSON.parse(v) as T
    return valid(value) ? value : fallback
  } catch { return fallback }
}
function write(key: string, value: unknown) {
  try { localStorage.setItem(`${NS}:${key}`, JSON.stringify(value)) } catch { /* private mode or full: nothing to save to */ }
}
/** The most points in one show at an arena. */
export const loadBest = (id: string) => read(`arena:${id}`, 0, v => Number.isFinite(v) && v >= 0)
export function saveShow(id: string, score: number) {
  const old = loadBest(id)
  if (score > old) write(`arena:${id}`, score)
  return { best: Math.max(old, score), record: old > 0 && score > old }
}
/** One star opens the next arena. */
export const unlocked = (all: readonly { id: string; stars: readonly number[] }[], i: number) => i === 0 || loadBest(all[i - 1].id) >= all[i - 1].stars[0]

export const loadMuted = () => read('muted', false, v => typeof v === 'boolean')
export const saveMuted = (on: boolean) => write('muted', on)
export const loadChoice = (key: string, size: number, fallback = 0) => read(key, fallback, v => Number.isInteger(v) && v >= 0 && v < size)
export const saveChoice = (key: string, i: number) => write(key, i)
