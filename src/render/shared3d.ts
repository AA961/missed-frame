import { NeutralToneMapping, PCFShadowMap, PMREMGenerator, SRGBColorSpace, WebGLRenderer, type Camera, type Scene, type Texture, type WebGLRenderTarget } from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

/** One WebGL context for the whole app. Every view draws through it and keeps a copy of the picture. */
export class SharedRenderer {
  readonly renderer: WebGLRenderer
  private environment: WebGLRenderTarget | null = null
  private readonly canvas = document.createElement('canvas')
  isLost = false

  constructor() {
    this.renderer = new WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false })
    this.renderer.outputColorSpace = SRGBColorSpace
    this.renderer.toneMapping = NeutralToneMapping
    this.renderer.toneMappingExposure = 0.92
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = PCFShadowMap
    this.canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault()
      this.isLost = true
    })
    this.canvas.addEventListener('webglcontextrestored', () => (this.isLost = false))
  }

  /** Soft room light for reflections, made once. */
  get room(): Texture {
    if (!this.environment) {
      const generator = new PMREMGenerator(this.renderer)
      this.environment = generator.fromScene(new RoomEnvironment(), 0.04)
      generator.dispose()
    }
    return this.environment.texture
  }

  draw(scene: Scene, camera: Camera, width: number, height: number, onto: CanvasRenderingContext2D): void {
    this.render(scene, camera, width, height, false)
    this.copy(width, height, onto)
  }

  /** `isClear` leaves everything around the objects see-through. */
  render(scene: Scene, camera: Camera, width: number, height: number, isClear: boolean): void {
    if (this.canvas.width < width || this.canvas.height < height) this.renderer.setSize(Math.max(width, this.canvas.width), Math.max(height, this.canvas.height), false)
    this.renderer.setViewport(0, 0, width, height)
    this.renderer.setScissor(0, 0, width, height)
    this.renderer.setScissorTest(true)
    this.renderer.setClearAlpha(isClear ? 0 : 1)
    this.renderer.render(scene, camera)
  }

  /** The picture that was rendered last. */
  copy(width: number, height: number, onto: CanvasRenderingContext2D): void {
    onto.drawImage(this.canvas, 0, this.canvas.height - height, width, height, 0, 0, width, height)
  }

  dispose(): void {
    this.environment?.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }
}

let shared: SharedRenderer | null = null
let users = 0
export const acquire = (): SharedRenderer => {
  shared ??= new SharedRenderer()
  users++
  return shared
}
export const release = (): void => {
  if (--users > 0) return
  shared?.dispose()
  shared = null
}

/** True when this browser can draw in 3D at all. */
export const canUseWebGl = (): boolean => {
  if (shared) return !shared.isLost
  try {
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('webgl2')
    context?.getExtension('WEBGL_lose_context')?.loseContext()
    return context !== null
  } catch {
    return false
  }
}
