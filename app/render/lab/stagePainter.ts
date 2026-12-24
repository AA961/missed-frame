import type { DeviceDef } from '@/types/device'
import type { GraphicsSettings, HandSettings, OverlaySettings } from '@/types/lab'
import type { HandPlan, LabPose } from '@/engine/hands/motionPlan'
import type { Vec3 } from '@/engine/hands/math3'
import type { FingerId } from '@/engine/hands/rig'
import type { ControlMark, InsideView } from './deviceModel'
import { drawFlat } from './flatPainter'
import { lookOf, qualityOf, readPalette, shownHands } from './looks'
import { drawOverlay, type ControlTag } from './overlay'
import { makeProjector, type Orbit } from './orbit'
import type { ControllerScene, Quality } from './scene'

/** Everything one picture needs. */
export interface StageFrame {
  /** Position in the execution, in frames. */
  t: number
  device: DeviceDef
  plan: HandPlan
  pose: LabPose
  used: ReadonlySet<string>
  busy: ReadonlySet<FingerId>
  marks: ReadonlyMap<string, ControlMark>
  lights: ReadonlyMap<string, ControlMark>
  tags: readonly ControlTag[]
}

export interface StageLook {
  hand: HandSettings
  overlay: OverlaySettings
  graphics: GraphicsSettings
  autoLevel: 'high' | 'medium' | 'low'
  /** The lever values while the case is open. */
  inside: InsideView | null
  theme: string
}

type SceneModule = typeof import('./scene')
let sceneModule: Promise<SceneModule> | null = null
/** The 3D part is only loaded when a view needs it. */
const loadScene = (): Promise<SceneModule> => (sceneModule ??= import('./scene'))

const TRAIL_LENGTH = 26

/** Draws one view of a controller and two hands onto one canvas, in 3D or flat. */
export class StagePainter {
  private readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private scene: ControllerScene | null = null
  private quality: Quality | null = null
  private look: StageLook
  private palette = readPalette()
  private lookKey = ''
  private readonly trails = new Map<FingerId, Vec3[]>()
  private trailT = 0
  private isGone = false
  private isLoading = false
  /** Filled when 3D cannot run here. The flat drawing is used instead. */
  problem: 'none' | 'webgl' = 'none'

  constructor(canvas: HTMLCanvasElement, look: StageLook) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')!
    this.look = look
    this.setLook(look)
  }

  get is3d(): boolean {
    return this.scene !== null && this.look.graphics.quality !== 'flat'
  }

  /** Returns true when the picture has to be drawn again. */
  setLook(look: StageLook): boolean {
    const key = JSON.stringify(look)
    if (key === this.lookKey) return false
    this.lookKey = key
    this.look = look
    this.palette = readPalette()
    this.quality = qualityOf(look.graphics, look.autoLevel)
    this.scene?.applyOptions(this.sceneOptions())
    if (look.graphics.quality !== 'flat' && !this.scene) void this.start3d()
    return true
  }

  private sceneOptions(): ConstructorParameters<typeof ControllerScene>[0] {
    return { quality: this.quality!, palette: this.palette, hand: lookOf(this.look.hand, '#2b3138'), shownHands: shownHands(this.look.hand), inside: this.look.inside }
  }

  private async start3d(): Promise<void> {
    if (this.isLoading || this.problem === 'webgl') return
    this.isLoading = true
    try {
      const { ControllerScene: Scene, canUseWebGl } = await loadScene()
      if (this.isGone || this.scene) return
      if (!canUseWebGl()) throw new Error('No WebGL')
      this.scene = new Scene(this.sceneOptions())
    } catch {
      this.problem = 'webgl'
    } finally {
      this.isLoading = false
      this.isStale = true
    }
  }
  /** Set when the view changed without the look or the time changing. */
  isStale = true

  resize(width: number, height: number, deviceRatio: number): boolean {
    const ratio = Math.min(deviceRatio, this.quality?.pixelRatio ?? 1)
    const [w, h] = [Math.max(2, Math.round(width * ratio)), Math.max(2, Math.round(height * ratio))]
    if (this.canvas.width === w && this.canvas.height === h) return false
    this.canvas.width = w
    this.canvas.height = h
    return true
  }

  draw(frame: StageFrame, orbits: readonly Orbit[]): void {
    const { ctx, canvas } = this
    this.isStale = false
    this.follow(frame)
    const columns = orbits.length
    orbits.forEach((orbit, index) => {
      const width = Math.floor(canvas.width / columns)
      const left = index * width
      ctx.save()
      ctx.beginPath()
      ctx.rect(left, 0, width, canvas.height)
      ctx.clip()
      ctx.translate(left, 0)
      this.drawView(frame, orbit, width, canvas.height)
      ctx.restore()
      if (index === 0) return
      ctx.fillStyle = this.palette.chip
      ctx.fillRect(left - 1, 0, 2, canvas.height)
    })
  }

  private drawView(frame: StageFrame, orbit: Orbit, width: number, height: number): void {
    const { ctx, look, palette } = this
    const shown = shownHands(look.hand)
    let hasDrawn = false
    if (this.scene && look.graphics.quality !== 'flat') {
      this.scene.setDevice(frame.device, frame.used)
      hasDrawn = this.scene.draw({ pose: frame.pose, plan: frame.plan, orbit, marks: frame.marks, lights: look.hand.hasLights ? frame.lights : NO_LIGHTS }, width, height, ctx)
    }
    if (!hasDrawn) {
      drawFlat(ctx, width, height, {
        device: frame.device, used: frame.used, pose: frame.pose, plan: frame.plan, orbit, marks: frame.marks, lights: look.hand.hasLights ? frame.lights : NO_LIGHTS, palette, hand: lookOf(look.hand, '#2b3138'), shownHands: shown,
      })
    }
    drawOverlay(ctx, {
      view: makeProjector(orbit, width, height), plan: frame.plan, pose: frame.pose, device: frame.device, used: frame.used, marks: frame.marks, overlay: look.overlay, shown: look.hand.shown, handOpacity: look.hand.opacity,
      busy: frame.busy, tags: frame.tags, frame: frame.t, trails: this.trails, ink: palette, unit: Math.max(0.8, Math.min(2, Math.min(width / 760, height / 380))),
    })
  }

  private follow(frame: StageFrame): void {
    const jump = Math.abs(frame.t - this.trailT)
    if (jump > 6) this.trails.clear()
    this.trailT = frame.t
    if (jump === 0) return
    for (const finger of frame.busy) {
      const tip = frame.pose.fingers[finger]?.tip
      if (tip) this.trails.set(finger, [...(this.trails.get(finger) ?? []).slice(1 - TRAIL_LENGTH), tip])
    }
  }

  dispose(): void {
    this.isGone = true
    this.scene?.dispose()
    this.scene = null
  }
}
const NO_LIGHTS: ReadonlyMap<string, ControlMark> = new Map()
