import type { LabSetup } from "@/controllers/setup";
import type { Execution } from "@/engine/execution/execution";
import { frameAt } from "@/engine/execution/stageFrame";
import { HandPlan } from "@/engine/hands/motionPlan";
import type { FingerId } from "@/engine/hands/rig";
import { presetOrbit, type CameraId } from "@/render/lab/cameras";
import { colourByMeaning, MEANING } from "@/render/lab/meaning";
import { lookOf } from "@/render/lab/looks";
import { blendOrbit, makeProjector, type Orbit } from "@/render/lab/orbit";
import { drawOverlay, type ControlTag } from "@/render/lab/overlay";
import { ControllerScene } from "@/render/lab/scene";
import { defaultLab } from "@/types/lab";
import { C } from "../data/colours";
import { placeSharp, round } from "../kit/draw";
import type { Rect, Stage } from "../engine/scene";

export interface HandTake {
  setup: LabSetup;
  execution: Execution;
}
export type HandCamera = CameraId;

export interface HandLook {
  camera: Orbit;
  hasNames?: boolean;
  tags?: readonly ControlTag[];
  /** Controls that are wrong here, with their finger. */
  wrong?: readonly string[];
  handOpacity?: number;
  radius?: number;
  /** Size of the letters on the keys. */
  unit?: number;
}

const WIDE_VIEWS: ReadonlySet<string> = new Set(["top", "player", "angle"]);
/** The neutral plastics and the grey desk of the website. */
const PALETTE = {
  background: C.desk,
  desk: C.desk,
  case: "#30363d",
  plate: "#3a4149",
  dark: "#15191d",
  cap: "#454d56",
  capUsed: "#66727e",
  legend: "#f2f6f8",
};
const INK = { line: C.deskText, text: C.deskText, chip: C.deskChip };
const COLOURS: Record<string, string> = {
  [MEANING.direction]: C.direction,
  [MEANING.attack]: C.attack,
  [MEANING.next]: C.expected,
};

/** The Controller Lab of the app: the same devices, finger plan and solved joints. */
export class HandLayer {
  private readonly scenes = new Map<string, ControllerScene>();
  private readonly plans = new WeakMap<Execution, HandPlan>();
  /** Turns on for export. */
  quality: "high" | "low" = "high";

  planOf({ setup, execution }: HandTake): HandPlan {
    const known = this.plans.get(execution);
    if (known) return known;
    const plan = new HandPlan({
      device: setup.device,
      execution,
      controls: setup.controls,
      fingers: setup.fingers,
      grip: setup.grip,
      handSize: 1,
      lever: defaultLab().lever,
    });
    this.plans.set(execution, plan);
    return plan;
  }

  /** One of the app's own camera places. */
  orbit(
    take: HandTake,
    id: HandCamera,
    t: number,
    {
      aspect = 1.4,
      zoom = 1,
      push = 0,
      side = 0,
    }: { aspect?: number; zoom?: number; push?: number; side?: number } = {},
  ): Orbit {
    const plan = this.planOf(take);
    const used = new Set(
      Object.values(take.setup.controls).flatMap((item) =>
        item ? [item.id] : [],
      ),
    );
    const orbit: Orbit = presetOrbit(id, {
      device: take.setup.device,
      execution: take.execution,
      pose: plan.poseAt(t),
      frame: t,
      used,
      aspect,
    });
    // The wide views stand in front of the keys that are played, not in front of the middle of the device.
    if (WIDE_VIEWS.has(id)) {
      const spots = take.setup.device.controls
        .filter((item) => used.has(item.id))
        .map((item) => item.at[0]);
      if (spots.length)
        orbit.target = [
          (Math.min(...spots) + Math.max(...spots)) / 2,
          orbit.target[1],
          orbit.target[2],
        ];
    }
    return {
      ...orbit,
      target: [orbit.target[0] + side, orbit.target[1], orbit.target[2] + push],
      distance: orbit.distance * zoom,
    };
  }

  static blend(a: Orbit, b: Orbit, share: number): Orbit {
    return blendOrbit(a, b, share);
  }

  private sceneFor(key: string, opacity: number): ControllerScene {
    const { hand } = defaultLab();
    const options: ConstructorParameters<typeof ControllerScene>[0] = {
      quality:
        this.quality === "high"
          ? {
              handDetail: 2,
              shadowSize: 1024,
              hasReflections: true,
              hasContactShadows: true,
              pixelRatio: 1,
              bodyDetail: 1,
            }
          : {
              handDetail: 1,
              shadowSize: 0,
              hasReflections: true,
              hasContactShadows: true,
              pixelRatio: 1,
              bodyDetail: 0.6,
            },
      palette: PALETTE,
      hand: lookOf({ ...hand, style: "mesh", opacity }, "#2b3138"),
      shownHands: ["left", "right"],
      inside: null,
    };
    const known = this.scenes.get(key);
    if (known) {
      known.applyOptions(options);
      return known;
    }
    const made = new ControllerScene(options);
    this.scenes.set(key, made);
    return made;
  }

  draw(
    { c, film }: Stage,
    rect: Rect,
    take: HandTake,
    t: number,
    look: HandLook,
  ): void {
    const {
      camera,
      hasNames = false,
      tags = [],
      wrong = [],
      handOpacity = 0.9,
      radius = 0,
      unit,
    } = look;
    const frame = frameAt({ ...take, plan: this.planOf(take) }, t, { tags });
    const { hand, overlay } = defaultLab();
    const painted = colourByMeaning(frame, {
      ...hand,
      colors: "meaning",
      emphasis: "active",
    });
    const recolour = <K>(
      marks: ReadonlyMap<K, { color: string; strength: number }>,
    ): Map<K, { color: string; strength: number }> =>
      new Map(
        [...marks].map(([id, item]) => [
          id,
          { ...item, color: COLOURS[item.color] ?? item.color },
        ]),
      );
    const [marks, lights] = [recolour(painted.marks), recolour(painted.lights)];
    for (const control of wrong) {
      marks.set(control, { color: C.wrong, strength: 1 });
      const finger = take.setup.fingers[control];
      if (finger) lights.set(finger, { color: C.wrong, strength: 1 });
    }
    const [w, h] = [
      Math.round(rect.w * film.scale),
      Math.round(rect.h * film.scale),
    ];
    const target = film.scratch("hands", w, h);
    target.setTransform(1, 0, 0, 1, 0, 0);
    const scene = this.sceneFor(take.setup.device.id, handOpacity);
    scene.setDevice(frame.device, frame.used);
    scene.draw(
      { pose: frame.pose, plan: frame.plan, orbit: camera, marks, lights },
      w,
      h,
      target,
    );
    drawOverlay(target, {
      view: makeProjector(camera, w, h),
      plan: frame.plan,
      pose: frame.pose,
      device: frame.device,
      used: frame.used,
      marks,
      overlay: {
        ...overlay,
        fingerNames: hasNames,
        upcoming: false,
        controls: true,
      },
      shown: handOpacity > 0.3 ? "both" : "none",
      handOpacity,
      busy: frame.busy,
      tags,
      frame: t,
      trails: NO_TRAILS,
      nextColor: null,
      colorOf: (finger) => lights.get(finger)?.color ?? "#a6bddb",
      ink: INK,
      unit:
        (unit ??
          Math.max(1, Math.min(2, Math.min(rect.w / 700, rect.h / 420)))) *
        film.scale,
    });
    c.save();
    if (radius) {
      round(c, rect, radius);
      c.clip();
    }
    placeSharp(c, target.canvas, w, h, rect, film.scale);
    c.restore();
  }

  dispose(): void {
    for (const scene of this.scenes.values()) scene.dispose();
    this.scenes.clear();
  }
}
const NO_TRAILS: ReadonlyMap<FingerId, never[]> = new Map();
