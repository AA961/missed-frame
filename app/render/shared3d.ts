import {
  NeutralToneMapping,
  PCFShadowMap,
  PMREMGenerator,
  SRGBColorSpace,
  WebGLRenderer,
  type Camera,
  type PerspectiveCamera,
  type Scene,
  type Texture,
  type WebGLRenderTarget,
} from "three";
import { frameStats } from "./frameStats";
import { GpuTimer } from "./gpuTimer";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

/** One picture inside a larger one. Counted from the top left, in drawn pixels. */
export interface RenderView {
  scene: Scene;
  camera: Camera;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** What a scene needs from whoever draws it: the graphics card, or the slower way without one. */
export interface SceneRenderer {
  readonly isLost: boolean;
  readonly generation: number;
  readonly room: Texture | null;
  readonly renderer: { info: { render: { calls: number; triangles: number } } };
  draw: (
    scene: Scene,
    camera: PerspectiveCamera,
    width: number,
    height: number,
    onto: CanvasRenderingContext2D,
  ) => void;
  revive: () => void;
}

/** After this many pictures a buffer that stayed much too large gives its memory back. */
const TRIM_AFTER = 240;
const TRIM_FACTOR = 1.6;

/** One WebGL context for the whole app. Every view draws through it and keeps a copy of the picture. */
export class SharedRenderer implements SceneRenderer {
  renderer: WebGLRenderer;
  private timer: GpuTimer;
  private environment: WebGLRenderTarget | null = null;
  private canvas: HTMLCanvasElement;
  private wantedWidth = 0;
  private wantedHeight = 0;
  private pictures = 0;
  isLost = false;
  /** Goes up whenever everything has to be sent to the graphics card again. */
  generation = 0;

  constructor() {
    const { canvas, renderer, timer } = this.make();
    this.canvas = canvas;
    this.renderer = renderer;
    this.timer = timer;
  }

  private make(): {
    canvas: HTMLCanvasElement;
    renderer: WebGLRenderer;
    timer: GpuTimer;
  } {
    const canvas = document.createElement("canvas");
    const renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
      failIfMajorPerformanceCaveat: false,
    });
    const timer = new GpuTimer(renderer.getContext() as WebGL2RenderingContext);
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = NeutralToneMapping;
    renderer.toneMappingExposure = 0.92;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      if (canvas === this.canvas) this.isLost = true;
    });
    canvas.addEventListener("webglcontextrestored", () => {
      if (canvas === this.canvas)
        this.start(
          canvas,
          renderer,
          new GpuTimer(renderer.getContext() as WebGL2RenderingContext),
        );
    });
    return { canvas, renderer, timer };
  }

  private start(
    canvas: HTMLCanvasElement,
    renderer: WebGLRenderer,
    timer: GpuTimer,
  ): void {
    Object.assign(this, {
      canvas,
      renderer,
      timer,
      environment: null,
      isLost: false,
    });
    this.generation++;
  }

  /** Browsers do not always give a lost context back by themselves. Then a new one takes over, if there is one to have. */
  revive(): void {
    if (!this.isLost) return;
    const old = this.renderer;
    try {
      const { canvas, renderer, timer } = this.make();
      this.start(canvas, renderer, timer);
      old.dispose();
    } catch {
      // Still none. The next try may work.
    }
  }

  /** Drawn pixels that are kept ready. */
  get size(): [width: number, height: number] {
    return [this.canvas.width, this.canvas.height];
  }

  /** Soft room light for reflections, made once. */
  get room(): Texture {
    if (!this.environment) {
      const generator = new PMREMGenerator(this.renderer);
      this.environment = generator.fromScene(new RoomEnvironment(), 0.04);
      generator.dispose();
    }
    return this.environment.texture;
  }

  draw(
    scene: Scene,
    camera: Camera,
    width: number,
    height: number,
    onto: CanvasRenderingContext2D,
  ): void {
    this.render(scene, camera, width, height, false);
    this.copy(width, height, onto);
  }

  /** `isClear` leaves everything around the objects see-through. */
  render(
    scene: Scene,
    camera: Camera,
    width: number,
    height: number,
    isClear: boolean,
  ): void {
    this.fit(width, height);
    this.renderer.setViewport(0, 0, width, height);
    this.renderer.setScissor(0, 0, width, height);
    this.renderer.setScissorTest(true);
    this.renderer.setClearAlpha(isClear ? 0 : 1);
    this.renderer.render(scene, camera);
  }

  /** Several pictures side by side in one buffer, so they need only one copy. */
  renderViews(views: readonly RenderView[], height: number): void {
    const width = Math.max(...views.map((view) => view.x + view.width));
    this.fit(width, height);
    this.renderer.setClearAlpha(0);
    this.renderer.setScissorTest(true);
    if (views.length > 1) {
      // Between the pictures there would still be a piece of what was drawn here before.
      this.renderer.setViewport(0, 0, width, height);
      this.renderer.setScissor(0, 0, width, height);
      this.renderer.clear();
    }
    this.timer.begin();
    for (const { scene, camera, x, y, width, height: own } of views) {
      this.renderer.setViewport(x, height - y - own, width, own);
      this.renderer.setScissor(x, height - y - own, width, own);
      this.renderer.render(scene, camera);
    }
    this.timer.end();
  }

  /** The buffer grows at once and shrinks late, because making a new one is slow. */
  private fit(width: number, height: number): void {
    this.wantedWidth = Math.max(this.wantedWidth, width);
    this.wantedHeight = Math.max(this.wantedHeight, height);
    if (this.canvas.width < width || this.canvas.height < height)
      this.renderer.setSize(
        Math.max(width, this.canvas.width),
        Math.max(height, this.canvas.height),
        false,
      );
    const { memory } = this.renderer.info;
    Object.assign(frameStats, {
      bufferPixels: this.canvas.width * this.canvas.height,
      textures: memory.textures,
      geometries: memory.geometries,
    });
    if (++this.pictures < TRIM_AFTER) return;
    if (
      this.canvas.width * this.canvas.height >
      this.wantedWidth * this.wantedHeight * TRIM_FACTOR
    )
      this.renderer.setSize(this.wantedWidth, this.wantedHeight, false);
    this.pictures = 0;
    this.wantedWidth = width;
    this.wantedHeight = height;
  }

  /** The picture that was rendered last. */
  copy(
    width: number,
    height: number,
    onto: CanvasRenderingContext2D,
    wideOnto = width,
    highOnto = height,
  ): void {
    onto.drawImage(
      this.canvas,
      0,
      this.canvas.height - height,
      width,
      height,
      0,
      0,
      wideOnto,
      highOnto,
    );
  }

  dispose(): void {
    this.environment?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

let shared: SharedRenderer | null = null;
let users = 0;
export const acquire = (): SharedRenderer => {
  shared ??= new SharedRenderer();
  users++;
  return shared;
};
export const release = (): void => {
  if (--users > 0) return;
  shared?.dispose();
  shared = null;
};

/** True when this browser can draw in 3D at all. */
export const canUseWebGl = (): boolean => {
  if (shared) return !shared.isLost;
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("webgl2");
    context?.getExtension("WEBGL_lose_context")?.loseContext();
    return context !== null;
  } catch {
    return false;
  }
};
