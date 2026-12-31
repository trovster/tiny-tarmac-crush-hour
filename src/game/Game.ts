import { MeshBasicMaterial, OrthographicCamera, Scene, WebGLRenderer, WebGLRenderTarget } from 'three'
import { World } from '../world/World'
import { Haptics } from '../Haptics'
import { CarModel, vehicleMood } from '../cars'
import { open, UI } from '../ui/UI'
import { Chase } from './Camera'
import { CARS } from './Car'
import type { Car } from './Car'
import { DIRT, Puffs, Rain, SkidMarks } from './Effects'
import { Input } from './Input'
import { Light } from './Mood'
import { Show } from './Show'
import { Sound } from './Sound'
import { Showroom } from './Showroom'
import { loadMuted, saveMuted, saveShow } from './Storage'
import { Arena } from './Arena'
import { ARENAS, KINDS } from './Arenas'
import { BITS } from '../world/junk'

const STEP = 1 / 120
const arenas = ARENAS.map(def => new Arena(def))
const finish = <T>(work: Generator<void, T>) => { for (;;) { const r = work.next(); if (r.done) return r.value } }
/** Vibration, in milliseconds on, off, on… */
const FEEL = { boost: [30, 12], land: [60], knock: [60], crush: [90, 30, 40], crash: [180, 50, 120, 40, 60], go: [70], bank: [30, 40, 60] }
type Mode = 'title' | 'garage' | 'playing' | 'paused' | 'results'

export class Game {
  readonly renderer: WebGLRenderer
  readonly input = new Input()
  readonly ui: UI
  readonly view = new Chase()
  show!: Show
  mode: Mode = 'title'
  private scene = new Scene()
  private light: Light
  private world?: World
  /** The next one, going up a few milliseconds at a time so that nothing stutters. */
  private site?: { stage: Arena; work: Generator<void, World>; world?: World }
  private showroom?: Showroom
  private truck?: CarModel
  private skids = new SkidMarks()
  private puffs = new Puffs()
  private rain = new Rain()
  private haptics: Haptics
  private sound?: Sound
  private muted = loadMuted()
  private accumulator = 0
  private last = 0
  private time = 0
  private ending = 0
  private lamps = -1
  /** How pleased everybody is, 0 to 1. */
  private thrill = 0
  private ticks = 0
  private told = new Set<string>()
  private ratio = Math.min(devicePixelRatio, 2)
  private slow = 0
  private controller = new AbortController()
  private canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement, parent: HTMLElement) {
    this.canvas = canvas
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
    this.light = new Light(this.scene, this.renderer)
    this.scene.add(this.skids.mesh, this.puffs.mesh, this.rain.mesh)
    this.ui = new UI(parent, this.input, {
      start: () => this.start(), next: () => { this.ui.advance(); this.start() }, resume: () => this.pause(), restart: () => this.start(), menu: () => this.title(),
      pause: () => this.pause(), mute: () => this.mute(), garage: () => this.garage(), turn: by => { this.showroom!.angle += by },
      choose: what => { this.sound?.play('tap'); if (what === 'stage') this.plan(arenas[this.ui.choice.stage]); else if (this.mode === 'garage') this.dress() },
    })
    this.ui.muted(this.muted)
    this.haptics = new Haptics(...this.ui.thumbs)
    const { signal } = this.controller, sizer = new ResizeObserver(() => this.resize())
    sizer.observe(canvas); signal.addEventListener('abort', () => sizer.disconnect())
    addEventListener('blur', () => { if (this.mode === 'playing') this.pause() }, { signal })
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.mode === 'playing') this.pause() }, { signal })
    // Sound needs a tap or key press first, which ?arena= skips.
    const wake = () => { if (this.mode === 'playing') this.wake() }
    addEventListener('pointerdown', wake, { signal }); addEventListener('keydown', wake, { signal })
    this.title()
    this.resize()
    this.renderer.setAnimationLoop(() => this.frame())
  }
  private resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight
    if (!w || !h) return
    this.renderer.setPixelRatio(this.ratio); this.renderer.setSize(w, h, false)
    this.view.resize(w, h); this.frameUp()
    this.view.update(this.show.car, 0, true)
    if (this.mode === 'garage') this.display(0); else this.draw()
  }
  /** On the title screen the car goes where the menu isn't. */
  private frameUp() {
    const wide = this.canvas.clientWidth > this.canvas.clientHeight, title = this.mode === 'title'
    this.view.aside = title && wide ? -0.09 : 0; this.view.raise = wide ? title ? -0.36 : 0 : 0.1
  }
  private wake() { try { this.sound ??= new Sound(this.muted); this.sound.setActive(true) } catch { /* sound is optional */ } }

  /** Starts building an arena, unless it's the one that is already here. */
  private plan(stage: Arena) {
    if (this.site?.stage === stage) return
    this.site?.world?.dispose()
    this.site = this.world?.stage === stage ? undefined : { stage, work: this.raise(stage) }
  }
  /** Builds everything in an arena, then sends it to the graphics card a piece at a time by drawing each on one unseen dot. */
  private *raise(stage: Arena): Generator<void, World> {
    const world = yield* World.build(stage), dot = new WebGLRenderTarget(1, 1), scene = new Scene(), all = new OrthographicCamera(-2e3, 2e3, 2e3, -2e3, -2e3, 2e3)
    scene.overrideMaterial = new MeshBasicMaterial()
    for (const piece of world.root.children) {
      scene.children = [piece] // borrowed, not moved
      this.renderer.setRenderTarget(dot); this.renderer.render(scene, all); this.renderer.setRenderTarget(null)
      yield
    }
    dot.dispose(); scene.overrideMaterial.dispose()
    return world
  }
  /** Carries on building for a few milliseconds. */
  private build(ms: number) {
    const { site } = this, end = performance.now() + ms
    while (site && !site.world && performance.now() < end) { const r = site.work.next(); if (r.done) site.world = r.value }
  }
  private load(show: Show) {
    this.show = show
    const { def } = show.stage
    this.plan(show.stage)
    if (this.site) {
      this.world?.root.removeFromParent(); this.world?.dispose()
      this.world = this.site.world ?? finish(this.site.work); this.site = undefined
      this.scene.add(this.world.root)
      const m = this.light.set(def.light)
      this.world.mood(m.glow); this.rain.mesh.visible = def.light === 'rain'
    }
    vehicleMood(this.light.current.glow * 0.6)
    this.truck?.root.removeFromParent(); this.truck?.dispose()
    this.truck = new CarModel(show.car.def, show.colour, show.number); this.scene.add(this.truck.root); this.truck.update(show.car, 0, 0)
    this.skids.clear(); this.ui.load(show)
    this.accumulator = 0; this.ending = 0; this.lamps = -1; this.thrill = 0; this.ticks = 11; this.last = performance.now()
    this.input.clear()
  }
  private get mine() { const { car } = this.ui.choice; return { car: CARS[car], colour: this.ui.colours[car], number: this.ui.numbers[car] } }
  /** The computer has a go behind the title. */
  private demo() {
    this.load(new Show(arenas[this.ui.choice.stage], { ...this.mine, auto: true, seed: 1 + Math.floor(this.time) % 9 }))
    for (let t = 0; t < 7; t += STEP) this.show.step(STEP) // start in the thick of it
    this.show.events = []; this.show.car.hit = this.show.car.landed = 0
    this.frameUp(); this.view.update(this.show.car, 0, true)
  }
  title() { this.mode = 'title'; this.haptics.stop(); this.sound?.setActive(false); this.ui.lights(-1); this.ui.title(); this.demo() }
  garage() { this.mode = 'garage'; this.wake(); this.sound?.setActive(false); this.sound?.play('tap'); this.showroom ??= new Showroom(); this.dress(); this.ui.garage(); this.last = performance.now() }
  /** Makes the garage while the title is up. */
  private prepare() { this.showroom = new Showroom(); this.dress(); vehicleMood(this.light.current.glow); void this.showroom.warm(this.renderer) }
  private dress() { this.showroom!.dress(this.ui.colours, this.ui.numbers) }
  private display(dt: number) { this.showroom!.render(this.renderer, this.canvas, this.ui.stage, this.ui.windows, this.ui.choice.car, this.ui.spinning ? dt : 0) }
  start() {
    this.mode = 'playing'; this.wake(); this.sound?.play('tap')
    this.load(new Show(arenas[this.ui.choice.stage], this.mine))
    this.ui.toast(''); this.ui.play()
    this.frameUp(); this.view.update(this.show.car, 0, true); this.ui.update(this.show)
  }
  pause() {
    if (this.mode === 'playing') { this.mode = 'paused'; this.ui.pause(this.show); this.sound?.setActive(false); this.haptics.stop() }
    else if (this.mode === 'paused') { this.mode = 'playing'; this.ui.play(); this.sound?.setActive(true); this.last = performance.now() }
    this.input.clear()
  }
  private mute() { this.muted = !this.muted; saveMuted(this.muted); this.sound?.setMuted(this.muted); this.ui.muted(this.muted) }
  /** Says something once, the first time it matters. */
  private tip(id: string, text: string) { if (this.told.has(id)) return; this.told.add(id); this.ui.toast(text) }

  private finish() {
    const { show } = this, { id, stars } = show.stage.def, next = this.ui.choice.stage + 1, more = next < ARENAS.length, before = more && open(next, false), { best, record } = saveShow(id, show.score), opened = more && !before && open(next, false)
    this.mode = 'results'; this.haptics.stop(); this.sound?.setActive(false); this.input.clear()
    if (more && show.score >= stars[0]) this.plan(arenas[next]) // most likely what's next
    this.ui.results(show, best, record, opened, i => this.sound?.play('star', i))
  }

  private frame() {
    const now = performance.now(), raw = (now - this.last) / 1000, dt = Math.min(0.1, raw)
    this.last = now
    if (this.input.consume('mute')) this.mute()
    if (this.input.consume('pause')) { if (this.mode === 'garage') this.title(); else if (this.mode === 'playing' || this.mode === 'paused') this.pause() }
    if (this.mode === 'paused' || document.hidden) return
    if (this.mode !== 'playing') this.build(6)
    if (this.mode === 'garage') { this.display(dt); return }
    if (!this.showroom && this.mode === 'title' && this.time > 0.6) this.prepare()
    if (this.mode === 'title' && this.site?.world) { this.demo(); if (!matchMedia('(prefers-reduced-motion: reduce)').matches) this.canvas.animate({ opacity: [0.3, 1] }, 260) }
    if (this.mode === 'title' && this.show.done) this.demo()
    const { show } = this, { car } = show
    if (this.input.consume('reset') && this.mode === 'playing' && !show.countdown && !show.done) { show.recover(); this.view.update(car, 0, true) }
    this.time += dt; this.accumulator += dt
    while (this.accumulator >= STEP) { this.input.update(STEP); show.step(STEP, this.input); this.accumulator -= STEP }

    this.happened(this.mode === 'playing'); this.knocks(car, this.mode === 'playing')
    this.truck!.update(car, dt, this.time); this.skids.update(car, 0); this.smoke(car, dt)
    this.puffs.update(dt)
    this.view.update(car, dt)
    const { x, y, z } = this.view.focus
    this.thrill = Math.max(0, this.thrill - dt * 0.35); this.world!.update(this.time, Math.min(1, this.thrill + (car.flying ? 0.35 : 0))); this.rain.update(dt, x, y - 8, z)
    if (this.mode === 'playing') {
      this.announce()
      this.sound?.update(car, this.thrill); this.ui.update(show)
      this.haptics.loop(car.boosting ? FEEL.boost : undefined)
      if (show.done && (this.ending += dt) > 1.6) this.finish()
    }
    this.draw()
    this.adapt(raw)
  }
  /** The start lights, the last ten seconds, and a word of advice. */
  private announce() {
    const { show } = this, { car } = show, touch = document.body.classList.contains('touch')
    const lamps = show.countdown > 0 ? Math.max(0, Math.min(3, Math.ceil(3 - show.countdown / 0.9))) : -1 // a light every 0.9 s, and go on the next beat
    if (lamps !== this.lamps) {
      if (lamps > 0) this.sound?.play('light')
      if (lamps < 0) { this.sound?.play('go'); this.haptics.play(FEEL.go); this.ui.toast('Go on, then!') }
      this.lamps = lamps; this.ui.lights(lamps)
    }
    if (show.countdown) return
    const left = Math.ceil(show.left)
    if (left < this.ticks) { if (left && left <= 10) this.sound?.play('light'); else if (!left) { this.sound?.play('hooter'); this.ui.toast(show.busy ? 'Time! But this one counts' : 'Time!') } this.ticks = left }
    if (show.done) return
    if (car.air > 0.35) this.tip('air', touch ? 'In the air: let go, then Drive or Brake to flip' : 'In the air: let go, then ↑ or ↓ to flip')
    else if (show.time > 14 && car.air > 0.2) this.tip('spin', touch ? 'Steer to spin. Skid and steer to roll' : '← → to spin. With Space, to roll')
    if (show.time > 9 && !car.flying && car.tank > 0.6) this.tip('boost', touch ? 'Hold Boost for a wheelie. Not too long' : 'Hold B for a wheelie. Not too long')
    if (show.time > 28 && !car.flying) this.tip('chain', 'Different tricks in a row multiply')
    if (show.time > 40 && !car.flying) this.tip('donut', touch ? 'Drive, Skid and steer for donuts' : '↑, Space and steer for donuts')
  }
  /** Points, and what they were for. */
  private happened(mine: boolean) {
    const { show } = this, { car } = show
    for (const e of show.events.splice(0)) {
      if (e.kind === 'crush') {
        const { item } = e, y = this.world!.stage.land(item.x, item.z), { high, how } = KINDS[item.kind]
        this.puffs.burst(item.x, y + high * 0.6, item.z, BITS[item.kind], how === 'smash' ? 26 : 14, how === 'smash' ? 0.3 : 0.17, how === 'smash' ? 9 : 6); this.puffs.burst(item.x, y + 0.4, item.z, [DIRT[car.surface].cloud], 6, 0.7, 3, 0)
        this.thrill = Math.min(1, this.thrill + 0.25)
        if (mine) { this.sound?.play(how === 'smash' ? 'smash' : 'crush', how === 'drop' ? 2 : 1); this.haptics.play(FEEL.crush); this.view.shake(0.35) }
      } else if (e.kind === 'trick') { this.thrill = Math.min(1, this.thrill + e.trick.points / 2500); if (mine) { this.sound?.play('trick', show.times); this.ui.trick(e.trick) } }
      else if (e.kind === 'bank') { if (mine) { this.sound?.play('bank', e.times); this.haptics.play(FEEL.bank); this.ui.bank(e.points) } if (e.points > 4000) { this.thrill = 1; this.puffs.burst(car.x, car.y + 3, car.z, [0x4fe3b4, 0xfff6e4, 0xffbe3d, 0xff6fa0], Math.min(60, 20 + e.points / 400), 0.26, 11); if (mine) this.sound?.play('cheer') } }
      else if (e.kind === 'crash') { this.puffs.burst(car.x, car.y + 0.8, car.z, [0xffe3a6, 0xffbe3d, 0x9aa0a8], 24, 0.2, 9); if (mine) { this.sound?.play('wreck'); this.haptics.play(FEEL.crash); this.view.shake(1); this.ui.toast(['Wheels go at the bottom', 'Nearly', 'That’s the roof', 'Ow'][show.crashes % 4], true) } }
      else if (mine) this.ui.lost(e.points)
    }
  }
  private knocks(c: Car, mine: boolean) {
    const { hit, landed, y } = c, { bits, cloud } = DIRT[c.surface]
    c.hit = 0; c.landed = 0
    if (landed > 5) {
      this.truck!.thump(landed)
      for (let i = 0; i < 14; i++) { const a = i * 0.449, u = Math.cos(a), v = Math.sin(a); this.puffs.add(c.x + u * 1.8, y + 0.3, c.z + v * 1.8, cloud, 0.5 + Math.random() * 0.6, 0.7, u * 5, 0.8, v * 5) }
      if (mine) { this.sound?.play('land', landed); this.haptics.play(FEEL.land); this.view.shake(Math.min(0.7, (landed - 4) * 0.045)) }
    }
    if (hit < 1.5) return
    if (hit > 3) this.puffs.burst(c.x, y + 0.9, c.z, [0xffe3a6, 0xffbe3d, ...bits], Math.min(12, hit), 0.16, 6)
    if (!mine) return
    this.sound?.play('bump', hit); this.haptics.play(hit > 9 ? FEEL.crash : FEEL.knock); if (hit > 3) this.view.shake(hit * 0.05)
  }
  /** Whatever comes off the wheels: smoke on tarmac, dust and clods everywhere else. */
  private smoke(c: Car, dt: number) {
    const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), { cloud, bits } = DIRT[c.surface], y = c.y, any = Math.random, speed = Math.abs(c.v), loose = c.surface === 'tarmac' ? 0 : 1
    if (!c.flying && !c.over) for (const side of [-1.3, 1.3]) {
      const x = c.x - fx * 1.6 - fz * side, z = c.z - fz * 1.6 + fx * side
      if (loose && speed > 4 && any() < dt * speed * (0.8 + c.slide)) this.puffs.add(x, y + 0.3, z, cloud, 0.34 + any() * 0.5 + c.slide * 0.4, 0.6 + any() * 0.5, fx * speed * 0.2, 1.1, fz * speed * 0.2)
      if (!loose && c.slide > 0.25 && any() < dt * 34 * c.slide) this.puffs.add(x, y + 0.3, z, cloud, 0.45 + any() * 0.6, 0.8, 0, 0.8, 0)
      if (loose && any() < dt * (speed * 0.5 + 34 * c.slide)) this.puffs.add(x, y + 0.2, z, bits[Math.floor(any() * bits.length)], 0.1 + any() * 0.14, 0.7, (any() - 0.5) * 6 - fx * 4, 3 + any() * 4, (any() - 0.5) * 6 - fz * 4, 13)
    }
    if (c.over && any() < dt * 14) this.puffs.add(c.x + (any() - 0.5) * 2, y + 1, c.z + (any() - 0.5) * 2, 0x8f8f96, 0.4 + any() * 0.5, 1, 0, 2.2, 0)
    if (c.boosting && any() < dt * 40) this.puffs.add(c.x - fx * 3.6, y + 1.5, c.z - fz * 3.6, any() < 0.5 ? 0xffb35a : 0xfff0d0, 0.34, 0.35, 0, 0.5, 0)
  }
  private draw() { this.light.follow(this.view.focus, this.view.reach, this.view.ahead, this.show.car); this.renderer.render(this.scene, this.view.camera); this.skids.drawn() }
  /** Lowers the resolution, a step at a time, if the device can't keep up. */
  private adapt(raw: number) {
    this.slow = raw > 0.2 ? this.slow : this.slow * 0.98 + raw * 0.02
    if (this.slow > 1 / 45 && this.ratio > 1) { this.ratio = Math.max(1, this.ratio - 0.25); this.slow = 1 / 60; this.renderer.setPixelRatio(this.ratio); this.draw() }
  }
  /** For development and the artwork: draws this moment, and stops. */
  hold() { this.renderer.setAnimationLoop(null); this.last = performance.now() }
  dispose() { this.controller.abort(); this.renderer.setAnimationLoop(null); this.input.dispose(); this.sound?.dispose(); this.world?.dispose(); this.renderer.dispose(); this.ui.root.remove() }
}
