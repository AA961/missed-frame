import { Color, DirectionalLight, HemisphereLight, Matrix4, Mesh, PerspectiveCamera, PlaneGeometry, Scene, ShadowMaterial } from 'three'
import type { Body, Pose } from '@/engine/simulation/skeleton'
import type { StageId } from '@/render/stages'
import { acquire, canUseWebGl, release } from '@/render/shared3d'
import { BeltCloth } from './beltCloth'
import { FighterModel, type LimbGlow } from './fighterModel'
import { CAMERA_AWAY, CAMERA_HEIGHT, type Lens } from './lens'
import { HERO, PARTNER, type Outfit } from './outfits'

export { canUseWebGl }

export type Role = 'hero' | 'partner' | 'ghost' | 'trail'

export interface StagePerson {
  role: Role
  pose: Pose
  body: Body
  /** Metres along the stage and toward the background, seen from the camera. */
  x: number
  depth: number
  face: 1 | -1
  glow: LimbGlow
}

interface Light {
  key: string
  power: number
  sky: string
  ground: string
  rim: string
  rimPower: number
  counter: string
}
const LIGHTS: Record<StageId, Light> = {
  dojo: { key: '#ffe6c8', power: 2.7, sky: '#ffe9d6', ground: '#6b4a38', rim: '#ffb070', rimPower: 2.2, counter: '#8fb4ff' },
  chamber: { key: '#fff1de', power: 2.6, sky: '#e4ecf6', ground: '#4b4540', rim: '#a9cbff', rimPower: 2, counter: '#ffcf9e' },
  rooftop: { key: '#dfe9ff', power: 2.3, sky: '#b9ccee', ground: '#2c3442', rim: '#7fb0ff', rimPower: 2.6, counter: '#ff8fb0' },
  snow: { key: '#f6f8ff', power: 2.7, sky: '#e6f0ff', ground: '#7a8696', rim: '#cfe4ff', rimPower: 1.8, counter: '#ffdcb8' },
  industrial: { key: '#ffe0b6', power: 2.4, sky: '#a9b6c8', ground: '#35302c', rim: '#ff9a4a', rimPower: 2.5, counter: '#6fa8ff' },
  grid: { key: '#f2f7ff', power: 2.5, sky: '#d2e6f6', ground: '#2a343e', rim: '#5fd8ff', rimPower: 2.4, counter: '#b79bff' },
}

const SHADOW = { medium: 1024, high: 2048 } as const

/** Draws the fighters in 3D onto the painted stage. */
export class FighterStage {
  private readonly shared = acquire()
  private readonly scene = new Scene()
  private readonly camera = new PerspectiveCamera()
  private readonly sun = new DirectionalLight()
  private readonly rim = new DirectionalLight()
  private readonly counter = new DirectionalLight()
  private readonly sky = new HemisphereLight()
  private readonly floor: Mesh<PlaneGeometry, ShadowMaterial>
  private readonly models: Partial<Record<Role, { model: FighterModel; cloth: BeltCloth }>> = {}
  private lightKey = ''

  constructor() {
    this.floor = new Mesh(new PlaneGeometry(24, 9).rotateX(-Math.PI / 2), new ShadowMaterial({ opacity: 0.5 }))
    this.floor.receiveShadow = true
    this.sun.castShadow = true
    Object.assign(this.sun.shadow.camera, { left: -3.4, right: 3.4, top: 3, bottom: -1.6, near: 0.5, far: 14 })
    Object.assign(this.sun.shadow, { bias: -0.0006, normalBias: 0.014, radius: 4 })
    this.scene.add(this.floor, this.sun, this.sun.target, this.rim, this.rim.target, this.counter, this.counter.target, this.sky)
    this.scene.environment = this.shared.room
    this.scene.environmentIntensity = 0.34
  }

  get isLost(): boolean {
    return this.shared.isLost
  }

  private modelFor(role: Role): { model: FighterModel; cloth: BeltCloth } {
    const outfits: Record<Role, Outfit> = { hero: HERO, partner: PARTNER, ghost: HERO, trail: HERO }
    return (this.models[role] ??= { model: new FighterModel(outfits[role]), cloth: new BeltCloth() })
  }

  /** One picture with everyone in `people`. See-through fighters are drawn on their own, with a lower alpha on the canvas. */
  draw(people: readonly StagePerson[], lens: Lens, onto: CanvasRenderingContext2D, stage: StageId, quality: 'medium' | 'high', brightness: number, now: number): void {
    if (!people.length || this.shared.isLost) return
    this.setLight(stage, quality, brightness)
    this.aim(lens)
    const isSolid = people.some(({ role }) => role === 'hero' || role === 'partner')
    this.floor.visible = isSolid
    const middle = people.reduce((sum, { x }) => sum + x, 0) / people.length
    this.floor.position.set(middle, 0, 0)
    this.sun.position.set(middle + 1.7, 4.6, 3.1)
    this.sun.target.position.set(middle, 0.6, 0)
    this.rim.position.set(middle - 2.8, 2.9, -3.4)
    this.rim.target.position.set(middle, 1, 0)
    this.counter.position.set(middle + 3.4, 2, -2.6)
    this.counter.target.position.set(middle, 1, 0)
    const shown = people.map((person) => {
      const { model, cloth } = this.modelFor(person.role)
      model.setPose(person.pose, person.body)
      if (person.role !== 'trail') cloth.hang(model, person.body, person.x, person.face, now)
      model.place(person.x, -person.depth, person.face)
      const light = LIGHTS[stage]
      model.setLook(person.glow, light.rim, person.role === 'ghost' || person.role === 'trail' ? 0.9 : 0.24, person.role === 'ghost' || person.role === 'trail')
      this.scene.add(model.mesh)
      return model.mesh
    })
    const width = Math.round(lens.width * lens.ratio)
    const height = Math.round(lens.height * lens.ratio)
    onto.save()
    onto.setTransform(1, 0, 0, 1, 0, 0)
    this.shared.render(this.scene, this.camera, width, height, true)
    if (isSolid && quality === 'high') {
      // A faint mirror picture on the polished floor.
      onto.save()
      onto.globalAlpha = 0.1
      onto.translate(0, (lens.groundY * 2 + 4) * lens.ratio)
      onto.scale(1, -1)
      this.shared.copy(width, height, onto)
      onto.restore()
    }
    this.shared.copy(width, height, onto)
    onto.restore()
    for (const mesh of shown) this.scene.remove(mesh)
  }

  /** The camera looks straight at the fighters. The lens is shifted, so metre 0 and the floor land on the wanted pixels. */
  private aim({ width, height, scale, originX, groundY }: Lens): void {
    const near = 0.5
    const far = 40
    const centre = (width / 2 - originX) / scale
    const part = near / CAMERA_AWAY
    this.camera.position.set(centre, CAMERA_HEIGHT, CAMERA_AWAY)
    this.camera.updateMatrixWorld()
    const half = width / 2 / scale
    const top = groundY / scale - CAMERA_HEIGHT
    this.camera.projectionMatrix = new Matrix4().makePerspective(-half * part, half * part, top * part, (top - height / scale) * part, near, far)
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert()
  }

  private setLight(stage: StageId, quality: 'medium' | 'high', brightness: number): void {
    const key = `${stage}/${quality}/${brightness}`
    if (key === this.lightKey) return
    this.lightKey = key
    const light = LIGHTS[stage]
    const level = 0.75 + brightness * 0.25
    this.sun.color = new Color(light.key)
    this.sun.intensity = light.power * level
    this.rim.color = new Color(light.rim)
    this.rim.intensity = light.rimPower
    this.counter.color = new Color(light.counter)
    this.counter.intensity = 1.1
    this.sky.color = new Color(light.sky)
    this.sky.groundColor = new Color(light.ground)
    this.sky.intensity = 0.8 * level
    const size = SHADOW[quality]
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size)
      this.sun.shadow.map?.dispose()
      this.sun.shadow.map = null
    }
  }

  dispose(): void {
    for (const item of Object.values(this.models)) item.model.dispose()
    this.floor.geometry.dispose()
    this.floor.material.dispose()
    this.sun.shadow.map?.dispose()
    release()
  }
}
