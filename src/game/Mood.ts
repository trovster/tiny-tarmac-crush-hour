import { Color, DirectionalLight, Fog, HemisphereLight, PCFShadowMap, SpotLight, Vector3 } from 'three'
import type { Scene, WebGLRenderer } from 'three'
import type { Car } from './Car'
import type { Light as Name } from './Arenas'

interface Mood { sun: number; power: number; from: [number, number, number]; sky: number; earth: number; fill: number; fog: number; far: [number, number]; glow: number; haze: string }
/** One kind of light for each arena. `from` is where the sun is, and `far` is where the fog starts and ends (m). */
const MOODS: Record<Name, Mood> = {
  noon: { sun: 0xfff0d2, power: 3.3, from: [0.5, 1.15, -0.5], sky: 0xc6daf0, earth: 0xa58a66, fill: 1.5, fog: 0xbfe0ee, far: [110, 330], glow: 0, haze: '#4a9ac0' },
  morning: { sun: 0xffe3b0, power: 3.1, from: [0.95, 0.85, -0.35], sky: 0xc2dbe6, earth: 0x7d8456, fill: 1.5, fog: 0xcfdcb6, far: [100, 300], glow: 0.1, haze: '#5f9a72' },
  dusk: { sun: 0xffb692, power: 2.5, from: [-0.95, 0.62, -0.35], sky: 0xaab2ec, earth: 0x757aae, fill: 1.55, fog: 0xc3bfe2, far: [70, 210], glow: 0.52, haze: '#5a5da6' },
  rain: { sun: 0xd6e2e6, power: 2.2, from: [-0.45, 1.1, -0.5], sky: 0xb4cad4, earth: 0x7a7a68, fill: 2.1, fog: 0xa3b6b8, far: [70, 260], glow: 0.45, haze: '#355f66' },
  sunset: { sun: 0xffb679, power: 3.5, from: [-0.95, 0.66, 0.4], sky: 0xc2abd4, earth: 0x9a6a5a, fill: 1.45, fog: 0xf0ab82, far: [90, 290], glow: 0.25, haze: '#d0603e' },
  night: { sun: 0xffe9c8, power: 2.5, from: [-0.4, 1.2, -0.45], sky: 0x9a9ae0, earth: 0x7a5a5a, fill: 1.5, fog: 0x1f1a38, far: [90, 300], glow: 1, haze: '#0c0820' },
}

export class Light {
  private sun = new DirectionalLight()
  private sky = new HemisphereLight()
  private lamps = new SpotLight(0xffe2b0, 0, 60, 0.52, 0.7, 1)
  private from = new Vector3()
  private scene: Scene
  current: Mood = MOODS.noon
  constructor(scene: Scene, renderer: WebGLRenderer) {
    this.scene = scene
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap
    this.sun.castShadow = true; this.sun.shadow.mapSize.setScalar(2048)
    this.sun.shadow.normalBias = 0.06; this.sun.shadow.bias = -0.0005; this.sun.shadow.radius = 1
    this.sun.shadow.camera.near = 1; this.sun.shadow.camera.far = 260
    scene.add(this.sun, this.sun.target, this.sky, this.lamps, this.lamps.target)
  }
  set(id: Name) {
    const m = this.current = MOODS[id]
    this.sun.color.set(m.sun); this.sun.intensity = m.power; this.from.set(...m.from).normalize()
    this.sky.color.set(m.sky); this.sky.groundColor.set(m.earth); this.sky.intensity = m.fill
    this.lamps.intensity = m.glow > 0.4 ? 90 * m.glow : 0
    this.scene.background = new Color(m.fog); this.scene.fog = new Fog(m.fog, ...m.far)
    document.documentElement.style.setProperty('--haze', m.haze); document.body.dataset.mood = id
    return m
  }
  /** Keeps the shadows sharp by covering only what can be seen, and the headlamps on the front of the car. Moves in whole texels so edges don't crawl. */
  follow(focus: Vector3, reach: number, ahead: Vector3, car: Car) {
    const c = this.sun.shadow.camera, size = Math.ceil(reach / 4) * 4, texel = size * 2 / 2048
    if (c.right !== size) { c.right = c.top = size; c.left = c.bottom = -size; c.updateProjectionMatrix() }
    this.sun.target.position.set(Math.round((focus.x + ahead.x * 14) / texel) * texel, Math.round(focus.y / 2) * 2, Math.round((focus.z + ahead.z * 14) / texel) * texel)
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.from, 130)
    const sin = Math.sin(car.yaw), cos = Math.cos(car.yaw)
    this.lamps.position.set(car.x + sin * 1.5, car.y + 2.2, car.z + cos * 1.5); this.lamps.target.position.set(car.x + sin * 20, car.y + Math.sin(car.tilt) * 14 - 0.6, car.z + cos * 20)
  }
}
