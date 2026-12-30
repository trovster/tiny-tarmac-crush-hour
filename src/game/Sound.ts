import { CAR } from './Car'
import type { Car } from './Car'

const MASTER = 0.7, IDLE = 34 // engine note at rest (Hz)
type Wave = OscillatorType

/** Everything is synthesised: a very large engine, tyres, the boost, everybody watching, and one-shot effects. Never changes the game. */
export class Sound {
  private ctx: AudioContext
  private master: GainNode
  private drive: GainNode
  private noise: AudioBuffer
  private voices: { osc: OscillatorNode; scale: number }[]
  private rattle: OscillatorNode
  private engineGain: GainNode
  private engineFilter: BiquadFilterNode
  private road: GainNode
  private loose: GainNode
  private squeal: GainNode
  private screech: GainNode
  private crowd: GainNode
  private whoosh: GainNode
  private sources: AudioScheduledSourceNode[] = []
  private wait: Record<string, number> = {}

  /** Construct inside a tap or key press, which iOS needs before it will play sound. */
  constructor(muted: boolean) {
    const ctx = this.ctx = new AudioContext()
    this.master = ctx.createGain(); this.master.gain.value = muted ? 0 : MASTER; this.master.connect(ctx.destination)
    this.drive = this.gain(0, this.master)
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1

    // Engine: a harmonic-rich note, clipped, with a fast flutter on its volume.
    this.engineGain = this.gain(0.1, this.drive)
    this.engineFilter = this.filter('lowpass', 300, 0.8, this.engineGain)
    const clip = ctx.createWaveShaper(), curve = new Float32Array(512)
    for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh((i / 255.5 - 1) * 2)
    clip.curve = curve
    const clatter = this.gain(0.75, clip); clip.connect(this.engineFilter)
    const voice = (scale: number, level: number, type: Wave) => ({ osc: this.oscillator(type, IDLE * scale, this.gain(level, clatter)), scale })
    this.voices = [voice(1, 0.5, 'sawtooth'), voice(1.5, 0.28, 'sawtooth'), voice(0.5, 0.5, 'triangle')]
    this.rattle = this.oscillator('square', IDLE / 2, this.gain(0.1, clatter.gain))

    this.road = this.hiss('lowpass', 420, 0.8)
    this.loose = this.hiss('bandpass', 1150, 0.5)
    this.squeal = this.hiss('bandpass', 1900, 1.4)
    this.screech = this.gain(0, this.drive)
    const scream = this.oscillator('sawtooth', 880, this.filter('bandpass', 1500, 2, this.screech))
    this.oscillator('sine', 8, this.gain(38, scream.frequency))
    this.crowd = this.hiss('bandpass', 620, 0.35)
    this.whoosh = this.hiss('bandpass', 900, 0.6)
    void ctx.resume()
  }
  private gain(value: number, to: AudioNode | AudioParam) { const g = this.ctx.createGain(); g.gain.value = value; g.connect(to as AudioNode); return g }
  private filter(type: BiquadFilterType, frequency: number, q: number, to: AudioNode) { const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = frequency; f.Q.value = q; f.connect(to); return f }
  private oscillator(type: Wave, frequency: number, to: AudioNode) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = frequency; o.connect(to); o.start(); this.sources.push(o); return o }
  private hiss(type: BiquadFilterType, frequency: number, q: number) {
    const g = this.gain(0, this.drive), s = this.ctx.createBufferSource()
    s.buffer = this.noise; s.loop = true; s.connect(this.filter(type, frequency, q, g)); s.start(); this.sources.push(s)
    return g
  }

  setMuted(muted: boolean) { this.master.gain.setTargetAtTime(muted ? 0 : MASTER, this.ctx.currentTime, 0.03) }
  setActive(active: boolean) { this.drive.gain.setTargetAtTime(active ? 1 : 0, this.ctx.currentTime, 0.12); if (active) void this.ctx.resume() }
  update(c: Car, thrill: number) {
    const t = this.ctx.currentTime, set = (p: AudioParam, value: number, ease = 0.06) => p.setTargetAtTime(value, t, ease)
    const speed = Math.min(1.2, Math.abs(c.v) / CAR.top), push = c.over ? 0 : c.boosting ? 1 : c.throttle, gears = Math.min(2.9, speed * 3)
    const note = IDLE + Math.floor(gears) * 8 + (gears % 1) * 34 + push * 9 + (c.boosting ? 12 : 0) + (c.flying && push ? 30 : 0) + Math.random() * 1.6 // it doesn't tick over so much as object
    const down = c.flying || c.over ? 0 : 1, hard = c.surface === 'tarmac' ? 1 : 0 // only tarmac squeals
    for (const o of this.voices) set(o.osc.frequency, note * o.scale, 0.05)
    set(this.rattle.frequency, note / 2); set(this.engineFilter.frequency, 300 + note * 6 + push * 620, 0.08); set(this.engineGain.gain, 0.09 + push * 0.08 + speed * 0.02, 0.07)
    set(this.road.gain, down * speed * 0.06); set(this.squeal.gain, hard * c.slide * 0.1, 0.04); set(this.screech.gain, hard * c.slide * 0.045, 0.04)
    set(this.loose.gain, (1 - hard) * down * speed * (0.03 + c.slide * 0.1)); set(this.whoosh.gain, c.boosting ? 0.2 : 0, 0.05); set(this.crowd.gain, 0.012 + thrill * 0.1, 0.25)
  }
  private tone(type: Wave, from: number, to: number, length: number, level: number, delay = 0) {
    const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.ctx.createGain()
    o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + length)
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level, t + 0.008); g.gain.setValueAtTime(level, t + Math.max(0.01, length * 0.35)); g.gain.exponentialRampToValueAtTime(0.0005, t + length)
    o.connect(g).connect(this.master); o.start(t); o.stop(t + length + 0.02)
  }
  private crunch(frequency: number, length: number, level: number, delay = 0, type: BiquadFilterType = 'lowpass') {
    const t = this.ctx.currentTime + delay, s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain()
    s.buffer = this.noise; f.type = type; f.frequency.value = frequency
    g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(0.0005, t + length)
    s.connect(f).connect(g).connect(this.master); s.start(t, Math.random()); s.stop(t + length)
  }
  play(name: 'light' | 'go' | 'bump' | 'land' | 'crush' | 'smash' | 'trick' | 'bank' | 'cheer' | 'wreck' | 'hooter' | 'star' | 'tap', power = 1) {
    const t = this.ctx.currentTime
    if (t < (this.wait[name] ?? 0)) return
    this.wait[name] = t + (name === 'bump' || name === 'land' ? 0.18 : 0.04)
    switch (name) {
      case 'light': this.tone('square', 440, 440, 0.22, 0.09); break
      case 'go': this.tone('square', 880, 880, 0.6, 0.1); this.tone('triangle', 880, 880, 0.6, 0.14); break
      case 'bump': { const l = Math.min(0.5, 0.08 + power * 0.03); this.crunch(320, 0.2, l); this.tone('sine', 120, 45, 0.2, l); if (power > 9) this.crunch(1600, 0.16, 0.22) } break
      case 'land': { const l = Math.min(0.4, 0.1 + power * 0.03); this.crunch(240, 0.16, l); this.tone('sine', 95, 40, 0.18, l) } break
      case 'wreck': this.crunch(900, 0.7, 0.35); [330, 277, 233, 175].forEach((f, i) => this.tone('sawtooth', f, f * 0.97, 0.24, 0.07, i * 0.2)); break
      case 'crush': this.crunch(2600, 0.3, 0.3, 0, 'bandpass'); this.crunch(420, 0.34, 0.5); this.tone('sine', 110, 36, 0.3, 0.4); this.crunch(5200, 0.5, 0.12, 0.06, 'highpass'); if (power > 1) { this.crunch(900, 0.7, 0.4, 0.1); this.tone('sawtooth', 160, 60, 0.6, 0.07, 0.08) } break
      case 'smash': [0, 0.05, 0.12, 0.2].forEach((d, i) => this.crunch(1400 - i * 260, 0.16, 0.3, d, 'bandpass')); this.crunch(300, 0.2, 0.3); break
      case 'trick': { const up = 2 ** (Math.min(8, power) / 6); this.tone('triangle', 587 * up, 880 * up, 0.16, 0.14); this.tone('square', 1174 * up, 1174 * up, 0.08, 0.025, 0.05) } break
      case 'bank': [523, 659, 784, 1047].slice(0, 2 + Math.min(2, power)).forEach((f, i) => this.tone('triangle', f, f, 0.18, 0.16, i * 0.07)); break
      case 'cheer': this.crunch(760, 1.5, 0.16, 0, 'bandpass'); this.crunch(1300, 1.2, 0.08, 0.12, 'bandpass'); break
      case 'hooter': for (const f of [233, 294, 349]) this.tone('sawtooth', f, f, 1.1, 0.07); break
      case 'star': this.tone('triangle', 784 * 2 ** (power / 5), 1175 * 2 ** (power / 5), 0.3, 0.18); break
      case 'tap': this.tone('triangle', 520, 640, 0.07, 0.09); break
    }
  }
  dispose() { for (const s of this.sources) s.stop(); void this.ctx.close() }
}
