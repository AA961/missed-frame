import type { DeviceDef } from "@/types/device";
import type {
  GraphicsSettings,
  HandSettings,
  OverlaySettings,
} from "@/types/lab";
import type { HandPlan, LabPose } from "@/engine/hands/motionPlan";
import type { Vec3 } from "@/engine/hands/math3";
import { nameOf, type FingerId } from "@/engine/hands/rig";
import type { ControlMark, InsideView } from "./deviceModel";
import { drawFlat } from "./flatPainter";
import { frameStats } from "../frameStats";
import { FINGER_COLORS } from "@/engine/hands/fingerAssignment";
import { colourByMeaning, MEANING } from "./meaning";
import { lookOf, qualityOf, readPalette, shownHands } from "./looks";
import { drawOverlay, type ControlTag } from "./overlay";
import { makeProjector, type Orbit } from "./orbit";
import type { ControllerScene, Quality } from "./scene";
import type { SoftRenderer } from "./softRenderer";

/** Everything one picture needs. */
export interface StageFrame {
  /** Position in the execution, in frames. */
  t: number;
  device: DeviceDef;
  plan: HandPlan;
  pose: LabPose;
  used: ReadonlySet<string>;
  busy: ReadonlySet<FingerId>;
  marks: ReadonlyMap<string, ControlMark>;
  lights: ReadonlyMap<string, ControlMark>;
  tags: readonly ControlTag[];
  /** Buttons for 1 to 4, and which finger owns which control. */
  attacks: ReadonlySet<string>;
  fingers: Readonly<Record<string, FingerId>>;
}

export interface StageLook {
  hand: HandSettings;
  overlay: OverlaySettings;
  graphics: GraphicsSettings;
  autoLevel: "high" | "medium" | "low";
  /** The lever values while the case is open. */
  inside: InsideView | null;
  theme: string;
}

type SceneModule = typeof import("./scene");
let sceneModule: Promise<SceneModule> | null = null;
/** The 3D part is only loaded when a view needs it. A download that failed is asked for again the next time. */
const loadScene = (): Promise<SceneModule> =>
  (sceneModule ??= import("./scene").catch((error: unknown) => {
    sceneModule = null;
    throw error;
  }));

const TRAIL_LENGTH = 26;
/** Pauses before 3D is tried again. A busy browser can refuse it once and allow it a moment later. */
const RETRY_MS = [400, 2000, 6000, 20000] as const;
/** After this long without the graphics card the hands are drawn without it, until the card is back. A new start is tried before that, and again and again. */
const LOST_MS = 3000;
const REVIVE_MS = 1000;

/** Draws one view of a controller and two hands onto one canvas: with the graphics card, without one, or flat for those who want that. */
export class StagePainter {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private scene: ControllerScene | null = null;
  /** The same scene for browsers without 3D graphics. It looks the same and needs more of the processor. */
  private soft: { scene: ControllerScene; renderer: SoftRenderer } | null =
    null;
  private softState: "none" | "loading" | "ready" | "broken" = "none";
  private quality: Quality | null = null;
  private look: StageLook;
  private palette: ReturnType<typeof readPalette>;
  private lookKey = "";
  private readonly trails = new Map<FingerId, Vec3[]>();
  private trailT = 0;
  private isGone = false;
  private isLoading = false;
  private failures = 0;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private lostAt: number | null = null;
  private revivedAt = 0;
  /** Filled when the browser has no 3D graphics. The hands are worked out without them until it does. */
  problem: "none" | "webgl" = "none";

  constructor(canvas: HTMLCanvasElement, look: StageLook) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d")!;
    this.look = look;
    this.palette = readPalette(canvas);
    this.setLook(look);
  }

  get is3d(): boolean {
    return this.active !== null;
  }

  /** The flat drawing is only for players who picked it. */
  get isFlat(): boolean {
    return (
      this.look.graphics.quality === "flat" ||
      (this.hasNoCard && this.softState === "broken")
    );
  }

  private get hasNoCard(): boolean {
    return (
      this.problem === "webgl" ||
      (this.lostAt !== null && performance.now() - this.lostAt > LOST_MS)
    );
  }

  private get active(): ControllerScene | null {
    if (this.look.graphics.quality === "flat") return null;
    return this.hasNoCard ? (this.soft?.scene ?? null) : this.scene;
  }

  /** Returns true when the picture has to be drawn again. */
  setLook(look: StageLook): boolean {
    const key = JSON.stringify(look);
    if (key === this.lookKey) return false;
    this.lookKey = key;
    this.look = look;
    this.palette = readPalette(this.canvas);
    this.quality = qualityOf(look.graphics, look.autoLevel);
    this.scene?.applyOptions(this.sceneOptions());
    this.soft?.scene.applyOptions(this.softOptions());
    if (look.graphics.quality !== "flat" && !this.scene) void this.start3d();
    return true;
  }

  private sceneOptions(): ConstructorParameters<typeof ControllerScene>[0] {
    return {
      quality: this.quality!,
      palette: this.palette,
      hand: lookOf(this.look.hand, "#2b3138"),
      shownHands: shownHands(this.look.hand),
      inside: this.look.inside,
    };
  }

  /** Finer hands would only cost time here. */
  private softOptions(): ReturnType<StagePainter["sceneOptions"]> {
    const options = this.sceneOptions();
    return {
      ...options,
      quality: {
        ...options.quality,
        handDetail: options.quality.handDetail === 0 ? 0 : 1,
      },
    };
  }

  private async startSoft(): Promise<void> {
    if (this.softState !== "none") return;
    this.softState = "loading";
    try {
      const [{ ControllerScene: Scene }, { SoftRenderer: Renderer }] =
        await Promise.all([loadScene(), import("./softRenderer")]);
      if (this.isGone) return;
      const renderer = new Renderer();
      this.soft = { scene: new Scene(this.softOptions(), renderer), renderer };
      this.softState = "ready";
    } catch {
      this.softState = "broken";
    } finally {
      this.isStale = true;
    }
  }

  private dropSoft(): void {
    this.soft?.scene.dispose();
    this.soft = null;
    this.softState = "none";
  }

  private async start3d(): Promise<void> {
    if (this.isLoading || this.isGone || this.scene) return;
    clearTimeout(this.retry);
    this.isLoading = true;
    try {
      const { ControllerScene: Scene, canUseWebGl } = await loadScene();
      if (this.isGone || this.scene) return;
      if (!canUseWebGl()) throw new Error("No WebGL");
      this.scene = new Scene(this.sceneOptions());
      this.problem = "none";
      this.dropSoft();
    } catch {
      const pause = RETRY_MS[this.failures++];
      this.problem = "webgl";
      if (!this.isGone) void this.startSoft();
      if (pause && !this.isGone)
        this.retry = setTimeout(
          () => void (this.look.graphics.quality !== "flat" && this.start3d()),
          pause,
        );
    } finally {
      this.isLoading = false;
      this.isStale = true;
    }
  }
  /** Set when the view changed without the look or the time changing. */
  isStale = true;

  resize(width: number, height: number, deviceRatio: number): boolean {
    const ratio = Math.min(deviceRatio, this.quality?.pixelRatio ?? 1);
    const [w, h] = [
      Math.max(2, Math.round(width * ratio)),
      Math.max(2, Math.round(height * ratio)),
    ];
    if (this.canvas.width === w && this.canvas.height === h) return false;
    this.canvas.width = w;
    this.canvas.height = h;
    return true;
  }

  draw(frame: StageFrame, orbits: readonly Orbit[]): void {
    const { ctx, canvas } = this;
    this.isStale = false;
    this.follow(frame);
    if (this.waitsFor3d()) return;
    const columns = orbits.length;
    orbits.forEach((orbit, index) => {
      const width = Math.floor(canvas.width / columns);
      const left = index * width;
      ctx.save();
      ctx.beginPath();
      ctx.rect(left, 0, width, canvas.height);
      ctx.clip();
      ctx.translate(left, 0);
      this.drawView(frame, orbit, width, canvas.height);
      ctx.restore();
      if (index === 0) return;
      ctx.fillStyle = this.palette.chip;
      ctx.fillRect(left - 1, 0, 2, canvas.height);
    });
  }

  /** While the hands are on their way the desk stays empty, and while the graphics card is away the last picture stays. The flat hands never flash up. */
  private waitsFor3d(): boolean {
    if (this.look.graphics.quality === "flat") return false;
    if (this.scene?.isLost) this.bringBack(this.scene);
    if (!this.scene?.isLost && this.lostAt !== null) {
      this.lostAt = null;
      this.dropSoft();
    }
    if (this.hasNoCard) void this.startSoft();
    if (
      this.isFlat ||
      (this.active && (this.hasNoCard || this.lostAt === null))
    )
      return false;
    this.isStale = true;
    if (!this.scene) {
      this.ctx.fillStyle = this.palette.desk;
      this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }
    return true;
  }

  private bringBack(scene: ControllerScene): void {
    const now = performance.now();
    if (this.lostAt === null) this.lostAt = this.revivedAt = now;
    if (now - this.revivedAt < REVIVE_MS) return;
    this.revivedAt = now;
    scene.revive();
  }

  private drawView(
    frame: StageFrame,
    orbit: Orbit,
    width: number,
    height: number,
  ): void {
    const { ctx, look, palette } = this;
    const shown = shownHands(look.hand);
    let hasDrawn = false;
    const hasMeaning = look.hand.colors === "meaning";
    const painted = look.hand.hasLights
      ? colourByMeaning(frame, look.hand)
      : { marks: frame.marks, lights: NO_LIGHTS };
    const { active } = this;
    if (active) {
      active.setDevice(frame.device, frame.used);
      const from = performance.now();
      hasDrawn = active.draw(
        { pose: frame.pose, plan: frame.plan, orbit, ...painted },
        width,
        height,
        ctx,
      );
      frameStats.hands += performance.now() - from;
      // Its edges get smooth once the camera rests, also when nothing else moves.
      if (this.soft && active === this.soft.scene && !this.soft.renderer.isFine)
        this.isStale = true;
    }
    if (!hasDrawn) {
      drawFlat(ctx, width, height, {
        device: frame.device,
        used: frame.used,
        pose: frame.pose,
        plan: frame.plan,
        orbit,
        ...painted,
        palette,
        hand: lookOf(look.hand, "#2b3138"),
        shownHands: shown,
      });
    }
    drawOverlay(ctx, {
      view: makeProjector(orbit, width, height),
      plan: frame.plan,
      pose: frame.pose,
      device: frame.device,
      used: frame.used,
      marks: painted.marks,
      overlay: look.overlay,
      shown: look.hand.shown,
      handOpacity: look.hand.opacity,
      busy: frame.busy,
      tags: hasMeaning
        ? frame.tags.map((tag) =>
            tag.job === "press" ? { ...tag, color: MEANING.next } : tag,
          )
        : frame.tags,
      frame: frame.t,
      trails: this.trails,
      nextColor: hasMeaning ? MEANING.next : null,
      colorOf: (finger) =>
        !hasMeaning
          ? FINGER_COLORS[nameOf(finger)]
          : (painted.lights.get(finger)?.color ?? MEANING.idle),
      ink: palette,
      unit: Math.max(0.8, Math.min(2, Math.min(width / 760, height / 380))),
    });
  }

  private follow(frame: StageFrame): void {
    const jump = Math.abs(frame.t - this.trailT);
    // Going back in time must not leave a path that has not happened yet.
    if (jump > 6 || frame.t < this.trailT) this.trails.clear();
    this.trailT = frame.t;
    if (jump === 0) return;
    for (const finger of frame.busy) {
      const tip = frame.pose.fingers[finger]?.tip;
      if (tip)
        this.trails.set(finger, [
          ...(this.trails.get(finger) ?? []).slice(1 - TRAIL_LENGTH),
          tip,
        ]);
    }
  }

  dispose(): void {
    this.isGone = true;
    clearTimeout(this.retry);
    this.scene?.dispose();
    this.scene = null;
    this.dropSoft();
  }
}
const NO_LIGHTS: ReadonlyMap<string, ControlMark> = new Map();
