import { CARS, PAINTS } from '../game/Car'
import type { Control, Input } from '../game/Input'
import type { Show, Trick } from '../game/Show'
import { loadBest, loadChoice, saveChoice, unlocked } from '../game/Storage'
import { ARENAS, KINDS } from '../game/Arenas'
import type { ArenaDef } from '../game/Arenas'
import { CORNER } from '../game/Arena'
import { digits } from '../roundel'
import { icons } from './icons'
import { LOGO } from './logo'

export const points = (n: number) => n.toLocaleString('en-GB')
/** ?unlock opens every arena. Never saved. */
export const open = (i: number, cheat = true) => cheat && new URLSearchParams(location.search).has('unlock') || unlocked(ARENAS, i)
export interface Choice { stage: number; car: number }
export interface Actions { start(): void; next(): void; resume(): void; restart(): void; menu(): void; pause(): void; mute(): void; garage(): void; choose(what: keyof Choice | 'look'): void; turn(by: number): void }

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0')
const starRow = (stars: boolean[]) => `<span class="stars" aria-label="${stars.filter(Boolean).length} of 3 stars">${stars.map(s => `<i class="${s ? 'on' : ''}">${icons.star}</i>`).join('')}</span>`
const pad = (control: Control, label: string, icon: string, text = '') => `<button class="pad ${control}" data-control="${control}" aria-label="${label}">${icon}${text && `<span>${text}</span>`}</button>`
/** An arena from above: the way up each ramp, and everything that's about to be flat. `you` is drawn on top. */
function plan({ half: [a, b], look, ramps, mounds, junk, prize, start }: ArenaDef, you = '') {
  const box = (x: number, z: number, turn: number, w: number, l: number, c: string) => `<rect class="${c}" x="${-w / 2}" y="${-l / 2}" width="${w}" height="${l}" rx="1" transform="translate(${x} ${z}) rotate(${-turn})"/>`
  return `<svg class="plan ${look}" viewBox="${-a - 3} ${-b - 3} ${a * 2 + 6} ${b * 2 + 6}" aria-hidden="true"><rect class="floor" x="${-a}" y="${-b}" width="${a * 2}" height="${b * 2}" rx="${CORNER}"/>${mounds.map(([x, z, r]) => [0.95, 0.6, 0.28].map(k => `<circle class="mound" cx="${x}" cy="${z}" r="${r * k}"/>`).join('')).join('')}
    ${junk.flatMap(([kind, x, z, turn, n = 1, dx = 0, dz = 0]) => Array.from({ length: n }, (_, i) => box(x + dx * i, z + dz * i, turn, KINDS[kind].wide, KINDS[kind].long, `junk ${kind}`))).join('')}${box(prize[2], prize[3], prize[4], 4, 6, 'junk prize')}
    ${ramps.map(([kind, x, z, turn, l, w]) => `<g class="ramp" transform="translate(${x} ${z}) rotate(${-turn})"><rect x="${-w / 2}" y="${-l / 2}" width="${w}" height="${l}"/>${kind === 'kick' ? `<path d="M${-w / 2 + 1.4} 0L0 ${l / 2 - 1.4} ${w / 2 - 1.4} 0"/>` : `<path d="M${-w / 2} ${-l * 0.14}H${w / 2}M${-w / 2} ${l * 0.14}H${w / 2}"/>`}</g>`).join('')}
    ${you || `<path class="start" d="M0 4.6L-3.4-3.4 0-1.6 3.4-3.4z" transform="translate(${start[0]} ${start[1]}) rotate(${-start[2]})"/>`}</svg>`
}
/** How a car compares with the others, from a short bar for the worst to a full one for the best. */
const STATS = ([['Speed', 'top'], ['Spin', 'spin'], ['Landing', 'sturdy'], ['Crush', 'heavy']] as const).map(([name, key]) => {
  const all = CARS.map(c => c[key]), least = Math.min(...all), most = Math.max(...all)
  return { name, share: all.map(v => 0.3 + 0.7 * (v - least) / (most - least)) }
})
const HEADLINES = ['Mind the paintwork', 'Dented reputation', 'Smashing', 'Flat out brilliant']

export class UI {
  readonly root = document.createElement('div')
  readonly choice: Choice = { stage: loadChoice('stage', ARENAS.length), car: loadChoice('car', CARS.length) }
  /** Which paint each car has on, and its number. */
  private paints = CARS.map(c => loadChoice(`paint:${c.id}`, PAINTS.length, PAINTS.findIndex(([, colour]) => colour === c.colour)))
  readonly numbers = CARS.map(c => loadChoice(`number:${c.id}`, 100, c.number))
  /** Whether the turntable is turning by itself. */
  spinning = !matchMedia('(prefers-reduced-motion: reduce)').matches
  /** The parts that players hold, for vibration. */
  readonly thumbs: HTMLElement[]
  /** Where the garage's cars are drawn: the big one, and one for each card. */
  readonly stage: Element
  readonly windows: Element[]
  private $ = <T extends Element = HTMLElement>(s: string) => this.root.querySelector<T>(s)!
  private actions: Actions
  private toastTimer = 0
  private shown: Record<string, string> = {}

  constructor(parent: HTMLElement, input: Input, actions: Actions) {
    this.actions = actions
    if (!open(this.choice.stage)) this.choice.stage = 0
    this.root.className = 'ui'
    this.root.innerHTML = `
      <section class="title" aria-label="Title screen">
        <h1 class="lockup">${LOGO}</h1>
        <div class="setup">
          <div class="tracks" role="group" aria-label="Arena"></div>
          <button class="big to-garage"><span>Choose your truck</span> ${icons.right}</button>
        </div>
        <p class="keys"><span><kbd>← → ↑ ↓</kbd> or <kbd>WASD</kbd> Drive</span><span><kbd>Space</kbd> Handbrake</span><span><kbd>B</kbd> Boost</span><span><kbd>R</kbd> Rescue</span></p>
      </section>
      <section class="garage" aria-label="Garage">
        <button class="back" aria-label="Back to the arenas">${icons.back}</button>
        <div class="stage"><div class="grab" tabindex="0" role="group" aria-label="Turntable: drag it, or use the left and right arrow keys"></div><button class="spin"></button></div>
        <div class="lineup" role="radiogroup" aria-label="Truck">${CARS.map((c, i) => `<label class="bay"><input type="radio" name="car" value="${i}"><i class="window"></i><span>${c.name}</span></label>`).join('')}</div>
        <div class="spec">
          <h2></h2><p class="about"></p>
          <label class="number">Number<select name="number">${Array.from({ length: 100 }, (_, i) => `<option value="${i}">${digits(i)}</option>`).join('')}</select></label>
          <dl class="stats">${STATS.map(s => `<div><dt>${s.name}</dt><dd role="meter" aria-label="${s.name}" aria-valuemin="0" aria-valuemax="100"><i></i></dd></div>`).join('')}</dl>
          <div class="paints" role="radiogroup" aria-label="Colour">${PAINTS.map(([name, colour], i) => `<label style="--paint:${hex(colour)}" title="${name}"><input type="radio" name="paint" value="${i}" aria-label="${name}"><span></span></label>`).join('')}</div>
        </div>
        <button class="big go">${icons.play} <span>Start the show</span></button>
      </section>
      <section class="hud" aria-label="Show">
        <div class="card score"><b>0</b><span class="goal"></span></div>
        <div class="card time"><b>1:30</b></div>
        <div class="chain" aria-live="off"><p class="list"></p><p class="pot"><b></b><i></i></p><span class="hold"><i></i></span></div>
        <div class="gauge" role="meter" aria-label="Boost" aria-valuemin="0" aria-valuemax="100"><i></i><span>Boost</span></div>
        <div class="lights" aria-hidden="true"><i></i><i></i><i></i></div>
        <div class="toast" role="status" aria-live="polite"></div>
      </section>
      <nav class="tools" aria-label="Game controls"><button class="mute"></button><button class="pause" aria-label="Pause">${icons.pause}</button></nav>
      <div class="touch-controls">
        <div class="steer">${pad('left', 'Steer left', icons.left)}${pad('right', 'Steer right', icons.right)}</div>
        <div class="pedals">${pad('handbrake', 'Handbrake', icons.skid, 'Skid')}${pad('boost', 'Boost', icons.boost, 'Boost')}${pad('brake', 'Brake and reverse', icons.stop, 'Brake')}${pad('throttle', 'Drive', icons.up, 'Drive')}</div>
        <div class="rescue">${pad('reset', 'Rescue: back on your wheels', icons.reset)}</div>
      </div>
      <section class="sheet paused" aria-label="Paused" hidden><div>
        <h2>Tea break</h2>
        <div class="paper"></div>
        <button class="big resume">${icons.play} <span>Carry on</span></button>
        <button class="big plain restart">${icons.reset} <span>Start again</span></button>
        <button class="link menu">Go home</button>
      </div></section>
      <section class="sheet results" aria-label="Results" hidden><div>
        <h2></h2>
        <div class="card-score"><p class="total"></p><ol class="tally"></ol></div>
        <div class="summary">
          <ul class="won"></ul>
          <dl></dl>
          <p class="opened"></p>
          <button class="big next">${icons.play} <span></span></button>
          <button class="big plain restart">${icons.reset} <span>Another go</span></button>
          <button class="link menu">Arenas and trucks</button>
        </div>
      </div></section>`
    parent.append(this.root)
    this.root.querySelectorAll<HTMLElement>('.touch-controls > div').forEach(el => input.bind(el))
    this.thumbs = [...this.root.querySelectorAll<HTMLElement>('.steer .pad, .pedals .pad')]
    const on = (s: string, f: () => void) => this.root.querySelectorAll(s).forEach(el => el.addEventListener('click', f))
    on('.go', actions.start); on('.next', actions.next); on('.resume', actions.resume); on('.restart', actions.restart); on('.menu', actions.menu); on('.pause', actions.pause); on('.mute', actions.mute); on('.to-garage', actions.garage); on('.back', actions.menu)
    for (const what of ['car'] as const) this.root.querySelectorAll<HTMLInputElement>(`[name=${what}]`).forEach(el => {
      el.checked = +el.value === this.choice[what]
      el.addEventListener('change', () => this.pick(what, +el.value))
    })
    this.root.querySelectorAll<HTMLInputElement>('[name=paint]').forEach(el => el.addEventListener('change', () => {
      const { car } = this.choice
      this.paints[car] = +el.value; saveChoice(`paint:${CARS[car].id}`, +el.value); this.spec(); actions.choose('look')
    }))
    const number = this.$<HTMLSelectElement>('[name=number]')
    number.addEventListener('change', () => { const { car } = this.choice; this.numbers[car] = +number.value; saveChoice(`number:${CARS[car].id}`, +number.value); actions.choose('look') })
    this.turntable()
    this.stage = this.$('.stage'); this.windows = [...this.root.querySelectorAll('.window')]
    const touch = () => document.body.classList.add('touch')
    if (matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).get('touch') === '1') touch()
    addEventListener('touchstart', touch, { once: true, passive: true })
    this.root.addEventListener('contextmenu', e => e.preventDefault())
  }
  get colours() { return this.paints.map(i => PAINTS[i][1]) }
  private pick(what: keyof Choice, i: number) { this.choice[what] = i; saveChoice(what, i); this.spec(); this.actions.choose(what) }
  /** Drag the turntable round, or stop it. Turning it yourself stops it too, so that it stays where you leave it. */
  private turntable() {
    const grab = this.$('.grab'), button = this.$('.spin'), spin = (on: boolean) => { this.spinning = on; button.innerHTML = on ? icons.pause : icons.play; button.ariaLabel = on ? 'Stop the turntable' : 'Start the turntable' }
    let last: number | undefined, moved = 0
    grab.addEventListener('pointerdown', e => { if (e.isPrimary && !e.button) { last = e.clientX; moved = 0; grab.setPointerCapture(e.pointerId) } })
    grab.addEventListener('pointermove', e => {
      if (last === undefined || !e.isPrimary) return
      const by = e.clientX - last; last = e.clientX; moved += Math.abs(by)
      if (moved > 4) { spin(false); this.actions.turn(by / Math.min(grab.clientWidth, grab.clientHeight * 1.8) * 2.4) }
    })
    for (const end of ['pointerup', 'pointercancel']) grab.addEventListener(end, () => { last = undefined })
    grab.addEventListener('keydown', e => { const by = { ArrowLeft: -0.15, ArrowRight: 0.15 }[e.key]; if (by) { spin(false); this.actions.turn(by) } })
    button.addEventListener('click', () => spin(!this.spinning)); spin(this.spinning)
  }
  /** The chosen car's name, figures, paint and number. */
  private spec() {
    const { car } = this.choice
    this.$('.spec h2').textContent = CARS[car].name; this.$('.about').textContent = CARS[car].note
    this.$('.garage').style.setProperty('--paint', hex(this.colours[car]))
    this.root.querySelectorAll<HTMLElement>('.stats dd').forEach((el, i) => { const share = STATS[i].share[car]; el.style.setProperty('--share', String(share)); el.ariaValueNow = String(Math.round(share * 100)) })
    this.root.querySelectorAll<HTMLInputElement>('[name=paint]').forEach(el => { el.checked = +el.value === this.paints[car] })
    this.$<HTMLSelectElement>('[name=number]').value = String(this.numbers[car])
  }
  private text(s: string, value: string) { if (this.shown[s] !== value) this.$(s).textContent = this.shown[s] = value }

  private screen(name: 'title' | 'garage' | 'playing' | 'paused' | 'results') {
    document.body.dataset.screen = name
    this.$('.paused').hidden = name !== 'paused'; this.$('.results').hidden = name !== 'results'
    this.$('.title').inert = name !== 'title'; this.$('.garage').inert = name !== 'garage'
  }
  title() {
    this.screen('title'); this.toast('')
    const list = this.$('.tracks')
    list.innerHTML = ARENAS.map((t, i) => {
      const best = loadBest(t.id), free = open(i)
      return `<button class="track" ${free ? '' : 'disabled'} aria-pressed="${i === this.choice.stage}">${plan(t)}<b>${t.name}</b>${free ? `${starRow(t.stars.map(s => best >= s))}<small>${best ? points(best) : `${points(t.stars[0])}<i> to pass</i>`}</small>` : `<span class="lock">${icons.lock}</span><small>One star in ${ARENAS[i - 1].name}</small>`}</button>`
    }).join('')
    list.querySelectorAll('button').forEach((el, i) => el.addEventListener('click', () => {
      list.querySelectorAll('button').forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)))
      this.pick('stage', i)
    }))
  }
  garage() { this.screen('garage'); this.spec() }
  /** Chooses the next arena, from the results. */
  advance() { this.choice.stage++; saveChoice('stage', this.choice.stage) }
  load(show: Show) { this.shown = {}; this.$('.chain').className = 'chain'; this.$('.list').textContent = ''; void show }
  play() { this.screen('playing'); if (document.activeElement instanceof HTMLElement) document.activeElement.blur() }
  pause({ car, stage }: Show) {
    this.$('.paper').innerHTML = plan(stage.def, `<path class="you" d="M0 6L-4.4-4.4 0-2 4.4-4.4z" transform="translate(${car.x.toFixed(1)} ${car.z.toFixed(1)}) rotate(${(-car.yaw * 180 / Math.PI).toFixed(0)})"/>`)
    this.root.querySelectorAll('.paper .junk').forEach((el, i) => el.classList.toggle('flat', stage.junk[i]?.hit))
    this.screen('paused'); this.$('.resume').focus({ preventScroll: true })
  }
  muted(on: boolean) { const b = this.$('.mute'); b.innerHTML = on ? icons.muted : icons.sound; b.setAttribute('aria-label', on ? 'Unmute' : 'Mute') }

  results(show: Show, best: number, record: boolean, opened: boolean, onStar: (i: number) => void) {
    this.screen('results')
    const { stars, score, crushed, crashes, stage: { def, junk } } = show, last = this.choice.stage >= ARENAS.length - 1, el = this.$('.results'), won = def.stars.filter(s => best >= s).length
    el.querySelector('h2')!.textContent = HEADLINES[stars.filter(Boolean).length]
    this.$('.total').innerHTML = `<b>${points(score)}</b>${record ? ' <mark>New best</mark>' : ''}`
    this.$('.tally').innerHTML = [...show.tally].sort((a, b) => b[1].points - a[1].points).slice(0, 6).map(([name, t]) => `<li><span>${name}</span><i>${t.times > 1 ? `× ${t.times}` : ''}</i><b>${points(t.points)}</b></li>`).join('') || '<li><span>A quiet drive</span><i></i><b>0</b></li>'
    el.querySelector('.won')!.innerHTML = def.stars.map((s, i) => `<li class="${best >= s ? 'on' : ''}" style="--i:${i}"><i>${icons.star}</i>${points(s)}</li>`).join('')
    el.querySelector('dl')!.innerHTML = [['Best chain', points(show.best)], ['Crushed', `${crushed} of ${junk.length}`], ['Landed on the roof', ['Never', 'Once', 'Twice'][crashes] ?? `${crashes} times`]].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')
    const on = !last && open(this.choice.stage + 1)
    this.$('.opened').textContent = opened ? `${ARENAS[this.choice.stage + 1].name} is open` : !on && !last ? `One star opens ${ARENAS[this.choice.stage + 1].name}` : ''
    this.$('.next').toggleAttribute('hidden', !on)
    if (on) this.$('.next span').textContent = ARENAS[this.choice.stage + 1].name
    for (let i = 0; i < won; i++) setTimeout(() => { if (document.body.dataset.screen === 'results') onStar(i) }, 350 + i * 260)
    el.querySelector<HTMLElement>(on ? '.next' : '.restart')!.focus({ preventScroll: true })
  }
  /** Something new in the chain. */
  trick({ name, points: n }: Trick) {
    const list = this.$('.list'), el = document.createElement('span')
    if (this.$('.chain').className !== 'chain on') { list.textContent = ''; this.$('.chain').className = 'chain on' }
    el.innerHTML = `${name} <b>${points(n)}</b>`; list.append(el); while (list.children.length > 4) list.firstChild!.remove()
  }
  bank(n: number) { this.$('.chain').className = 'chain banked'; this.$('.pot b').textContent = `+${points(n)}`; this.$('.pot i').textContent = ''; this.shown = {} }
  lost(n: number) { this.$('.chain').className = 'chain lost'; this.$('.pot b').textContent = `−${points(n)}`; this.$('.pot i').textContent = ''; this.shown = {} }
  toast(text: string, warn = false) {
    const el = this.$('.toast')
    clearTimeout(this.toastTimer)
    el.className = 'toast'; void el.offsetWidth
    el.textContent = text; if (!text) return
    el.classList.add('show'); el.classList.toggle('warn', warn)
    this.toastTimer = window.setTimeout(() => el.classList.remove('show'), 2400)
  }
  /** How many of the three start lights are on, or -1 for none and out of sight. */
  lights(n: number) { const el = this.$('.lights'); el.classList.toggle('show', n >= 0); el.querySelectorAll('i').forEach((l, i) => l.classList.toggle('on', i < n)) }
  /** Called every frame. */
  update(show: Show) {
    const { car, chain, score, stage: { def }, left } = show, next = def.stars.findIndex(s => score < s), secs = Math.ceil(left), g = this.$('.gauge')
    this.text('.score b', points(score)); this.text('.goal', next < 0 ? 'Three stars!' : `${'★'.repeat(next + 1)} ${points(def.stars[next])}`)
    this.text('.time b', `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`); this.$('.time').classList.toggle('late', secs <= 10 && !show.countdown)
    if (chain.length) { this.text('.pot b', points(show.pot)); this.text('.pot i', show.times > 1 ? `× ${show.times}` : ''); this.$('.hold i').style.scale = `${show.hold.toFixed(3)} 1` }
    g.style.setProperty('--charge', car.tank.toFixed(3)); g.classList.toggle('on', car.boosting); g.classList.toggle('full', car.tank >= 1)
    const v = String(Math.round(car.tank * 20) * 5); if (g.ariaValueNow !== v) g.ariaValueNow = v
  }
}
