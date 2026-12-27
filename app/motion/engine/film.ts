import { C } from "../data/colours";
import { FighterLayer } from "../layers/fighters";
import { HandLayer } from "../layers/hands";
import { FORMATS, type Format, type MotionScene, type Stage } from "./scene";

export interface FilmOptions {
  format: Format;
  /** Drawn pixels for one design pixel. 1 is 1080p, 2 is 4K. */
  scale: number;
  quality: "high" | "low";
}

/** Holds what the scenes share: the canvas, the fighters and the controllers. */
export class Film {
  readonly fighters = new FighterLayer();
  readonly hands = new HandLayer();
  readonly context: CanvasRenderingContext2D;
  scale = 1;
  format: Format = "wide";
  private readonly scratches = new Map<string, CanvasRenderingContext2D>();
  private readonly ready = new Map<string, Promise<void>>();
  private readonly pictures = new Map<string, HTMLImageElement>();

  constructor(
    readonly canvas: HTMLCanvasElement,
    options: FilmOptions,
  ) {
    this.context = canvas.getContext("2d", {
      alpha: false,
      willReadFrequently: true,
    })!;
    this.setOptions(options);
  }

  setOptions({ format, scale, quality }: FilmOptions): void {
    this.format = format;
    this.scale = scale;
    this.hands.quality = quality;
    const { W, H } = FORMATS[format];
    const [w, h] = [Math.round(W * scale), Math.round(H * scale)];
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
  }

  /** A canvas to work on. It only grows, so nothing is made anew for each frame. */
  scratch(
    name: string,
    width: number,
    height: number,
  ): CanvasRenderingContext2D {
    let context = this.scratches.get(name);
    if (!context) {
      context = document
        .createElement("canvas")
        .getContext("2d", { willReadFrequently: true })!;
      this.scratches.set(name, context);
    }
    const { canvas } = context;
    if (canvas.width < width || canvas.height < height) {
      canvas.width = Math.max(canvas.width, width);
      canvas.height = Math.max(canvas.height, height);
    }
    return context;
  }

  async loadPicture(name: string, source: string): Promise<void> {
    if (this.pictures.has(name)) return;
    const image = new Image();
    image.src = source;
    await image.decode();
    this.pictures.set(name, image);
  }
  picture(name: string): HTMLImageElement | undefined {
    return this.pictures.get(name);
  }

  /** Loads what a scene needs, once. */
  prepare(scene: MotionScene): Promise<void> {
    const known = this.ready.get(scene.id);
    if (known) return known;
    const next = Promise.resolve(scene.prepare?.(this));
    this.ready.set(scene.id, next);
    next.catch(() => this.ready.delete(scene.id));
    return next;
  }

  draw(scene: MotionScene, frame: number): void {
    const { context: c, format, scale } = this;
    const { W, H } = FORMATS[format];
    c.setTransform(scale, 0, 0, scale, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
    const stage: Stage = { c, W, H, format, film: this };
    // No frame may see anything of the one before it.
    c.fillStyle = C.page;
    c.fillRect(0, 0, W, H);
    c.save();
    scene.draw(frame, stage);
    c.restore();
  }

  dispose(): void {
    this.hands.dispose();
  }
}
