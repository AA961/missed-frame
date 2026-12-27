import type {
  ControlDef,
  DeviceDef,
  FingerMap,
  GripDef,
  HandGrip,
  LeverDef,
} from "@/types/device";
import type { Execution, Press } from "@/engine/execution/execution";
import type { Controls } from "./fingerAssignment";
import {
  RAD,
  add,
  along,
  clamp,
  dist,
  mix,
  scale,
  smooth,
  spin,
  sub,
  unit,
  type Frame,
  type Vec3,
} from "./math3";
import {
  bendFinger,
  reachWith,
  relaxThumb,
  scaled,
  type FingerPose,
} from "./fingerSolver";
import {
  fitPalm,
  idleTip,
  palmForThumb,
  type PalmHome,
  type PalmPose,
} from "./palmSolver";
import { PathTrack, diagonalOf } from "./pathTrack";
import {
  BONES,
  FINGERS,
  FINGER_NAMES,
  HAND_SIDES,
  RIG,
  fingerId,
  firstBone,
  nameOf,
  palmFrame,
  sideOf,
  type FingerId,
  type FingerName,
  type HandSide,
} from "./rig";

export type FingerAct =
  "rest" | "move" | "approach" | "press" | "hold" | "release";

export interface FingerView {
  act: FingerAct;
  control: string | null;
  tip: Vec3;
  radius: number;
  /** Extra room between tip and target. Above about 0.4 the control is out of reach. */
  miss: number;
}

export interface HandPose {
  side: HandSide;
  palm: Frame;
  size: number;
  /** World frames of all skin bones. */
  bones: Frame[];
  joints: Record<FingerName, FingerPose["joints"]>;
  angles: Record<FingerName, FingerPose["angles"]>;
  elbow: Vec3;
}

export interface LabPose {
  hands: Partial<Record<HandSide, HandPose>>;
  /** How far each control is pushed in, from 0 to 1. It counts as pressed from one half. */
  depth: Record<string, number>;
  /** Position of the d-pad, stick or lever. */
  lean: [number, number];
  fingers: Partial<Record<FingerId, FingerView>>;
}

/** Frames of the visible part of a press. All of them shrink when there is less room. */
const PRESS = { lead: 0.9, settle: 0.7, release: 0.6, leave: 0.9 };
const REACH_FRAMES = 7;
const IDLE_GAP = 20;
const REACH_SHARE = 0.3;
const MAX_SHIFT = 2.6;
/** Reaching this close still looks like a touch. */
const EASY_MISS = 0.16;
/** How far a palm may settle away from its usual place: right, up, back, and its three angles. */
const SETTLE_ROOM = [1.6, 1.5, 2.2, 14, 9, 12];

interface Span {
  press: Press;
  control: ControlDef;
  /** First touch, counted press, bottom, start of release, counted release, no more touch. */
  marks: [number, number, number, number, number, number];
}

const makeSpans = (
  presses: readonly Press[],
  controls: ReadonlyMap<string, ControlDef>,
): Span[] => {
  const list = presses
    .flatMap((press) => {
      const control = controls.get(press.control);
      return control ? [{ press, control }] : [];
    })
    .sort((a, b) => a.press.start - b.press.start);
  return list.map(({ press, control }, index) => {
    const before = press.start - (list[index - 1]?.press.end ?? -Infinity);
    const after = (list[index + 1]?.press.start ?? Infinity) - press.end;
    const length = Math.max(0.02, press.end - press.start);
    return {
      press,
      control,
      marks: [
        press.start - Math.min(PRESS.lead, Math.max(0, before) * 0.45),
        press.start,
        press.start + Math.min(PRESS.settle, length / 2),
        press.end - Math.min(PRESS.release, length / 2),
        press.end,
        press.end + Math.min(PRESS.leave, Math.max(0, after) * 0.45),
      ],
    };
  });
};

/** Half way at the exact press and release, all the way down in between. */
const depthOf = (
  { marks: [touch, start, bottom, lift, end, free] }: Span,
  frame: number,
): number => {
  if (frame <= touch || frame >= free)
    return frame === touch || frame === free ? 0 : 0;
  if (frame < start) return 0.5 * ((frame - touch) / (start - touch)) ** 1.6;
  if (frame < bottom)
    return 0.5 + 0.5 * smooth((frame - start) / (bottom - start));
  if (frame <= lift) return 1;
  if (frame < end) return 1 - 0.5 * smooth((frame - lift) / (end - lift));
  return 0.5 * (1 - (frame - end) / (free - end)) ** 1.6;
};

export interface LeverSettings {
  threshold: number;
  throw: number;
  returnFrames: number;
  tension: number;
}

export interface PlanInput {
  device: DeviceDef;
  execution: Pick<Execution, "presses" | "path">;
  controls: Controls;
  fingers: FingerMap;
  grip: GripDef;
  handSize?: number;
  lever?: LeverSettings;
  /** Takes the resting places from another plan, so live hands sit exactly where the demonstration has them. */
  like?: HandPlan;
}

export interface FingerGoal {
  tip: Vec3;
  normal: Vec3;
  act: FingerAct;
  control: string | null;
}
export interface HandGoals {
  fingers: Partial<Record<FingerId, FingerGoal>>;
  depth: Record<string, number>;
  lean: [number, number];
}

interface Home {
  tip: Vec3;
  normal: Vec3;
  control: string | null;
}

const MOVE_ORDER = ["left", "down", "right", "1", "2", "3", "4", "up"] as const;
export const DEFAULT_LEVER: LeverSettings = {
  threshold: 0.5,
  throw: 1,
  returnFrames: 2.2,
  tension: 0.5,
};

/** Surface point that a fingertip touches, moved up by the radius of the tip. */
const tipOn = (
  control: ControlDef,
  finger: FingerName,
  size: number,
  press = 0,
): Vec3 =>
  along(
    control.at,
    control.normal,
    RIG[finger].radius * size * 0.96 - control.travel * press,
  );

/**
 * The whole performance of two hands on one device.
 * `poseAt` depends on the frame alone, so pausing, stepping back and very slow playback are exact.
 */
export class HandPlan {
  readonly device: DeviceDef;
  readonly homes: Partial<Record<FingerId, Home>> = {};
  readonly palms: Partial<Record<HandSide, PalmPose>> = {};
  readonly spans: Partial<Record<FingerId, Span[]>> = {};
  readonly path: PathTrack;
  readonly mover: ControlDef | null;
  private readonly loose: Span[];
  private readonly grips: Partial<Record<HandSide, HandGrip>>;
  readonly handSize: number;
  private readonly lever: LeverSettings;
  private readonly byId: Map<string, ControlDef>;
  private readonly moverFinger: FingerId | null;

  constructor(input: PlanInput) {
    const { device, execution, controls, fingers, grip } = input;
    this.device = device;
    this.handSize = input.handSize ?? 1;
    this.lever = input.lever ?? DEFAULT_LEVER;
    this.grips = grip.hands;
    this.byId = new Map(device.controls.map((item) => [item.id, item]));
    this.mover = device.mover ? (this.byId.get(device.mover) ?? null) : null;
    this.moverFinger =
      this.mover && this.mover.kind !== "lever"
        ? (fingers[this.mover.id] ?? "left-thumb")
        : null;
    this.path = new PathTrack(execution.path, this.pathShape());
    for (const finger of FINGERS) {
      const own = execution.presses.filter((press) => press.finger === finger);
      if (own.length) this.spans[finger] = makeSpans(own, this.byId);
    }
    this.loose = makeSpans(
      execution.presses.filter((press) => press.finger === null),
      this.byId,
    );
    if (input.like) {
      Object.assign(this.homes, input.like.homes);
      Object.assign(this.palms, input.like.palms);
    } else {
      this.findHomes(controls, fingers, execution.presses);
      this.placePalms();
      for (const side of HAND_SIDES) this.settlePalm(side, controls, fingers);
    }
  }

  private pathShape(): {
    threshold: number;
    diagonal: number;
    before: number;
    after: number;
  } {
    const { lever } = this;
    const kind = this.mover?.kind;
    const diagonal =
      kind === "lever"
        ? diagonalOf(this.device.lever?.gate ?? "square")
        : kind === "dpad"
          ? 0.78
          : 0.72;
    return {
      threshold: Math.min(lever.threshold, diagonal - 0.08),
      diagonal,
      before: kind === "lever" ? 1.8 : 1.4,
      after: kind === "lever" ? lever.returnFrames : 1.4,
    };
  }

  // Resting place of every finger

  private findHomes(
    controls: Controls,
    fingers: FingerMap,
    presses: readonly Press[],
  ): void {
    const uses = new Map<string, number>();
    for (const press of presses)
      uses.set(press.control, (uses.get(press.control) ?? 0) + 1);
    for (const finger of FINGERS) {
      const own = MOVE_ORDER.flatMap((action) => {
        const control = controls[action];
        return control && fingers[control.id] === finger ? [control] : [];
      });
      if (!own.length) {
        // On a pad the shoulder fingers wait on their buttons, even when the technique never uses them.
        const waiting =
          this.device.body.kind === "pad"
            ? this.device.controls.find(
                (item) =>
                  (item.kind === "shoulder" || item.kind === "trigger") &&
                  fingers[item.id] === finger,
              )
            : undefined;
        if (waiting)
          this.homes[finger] = {
            tip: tipOn(waiting, nameOf(finger), this.handSize),
            normal: waiting.normal,
            control: waiting.id,
          };
        continue;
      }
      const used = own
        .filter((item) => uses.has(item.id))
        .sort((a, b) => (uses.get(b.id) ?? 0) - (uses.get(a.id) ?? 0));
      const home = used[0] ?? own[0];
      this.homes[finger] = {
        tip: tipOn(home, nameOf(finger), this.handSize),
        normal: home.normal,
        control: home.id,
      };
    }
  }

  private placePalms(): void {
    for (const side of HAND_SIDES) {
      const grip = this.grips[side];
      if (grip) {
        this.palms[side] = { wrist: grip.wrist, angles: grip.angles };
        continue;
      }
      const homes: PalmHome[] = FINGER_NAMES.flatMap((name) => {
        const home = this.homes[fingerId(side, name)];
        return name !== "thumb" && home ? [{ finger: name, at: home.tip }] : [];
      });
      const { mover, moverFinger } = this;
      const isMover =
        mover !== null && moverFinger !== null && sideOf(moverFinger) === side;
      if (isMover && nameOf(moverFinger) !== "thumb")
        homes.push({
          finger: nameOf(moverFinger) as PalmHome["finger"],
          at: tipOn(mover, nameOf(moverFinger), this.handSize),
        });
      if (homes.length) this.palms[side] = fitPalm(side, homes, this.handSize);
      else if (isMover)
        this.palms[side] = palmForThumb(
          side,
          tipOn(mover, "thumb", this.handSize),
          this.handSize,
        );
    }
    // Idle fingers rest on whatever is under them. On a pad there is nothing flat beside the buttons, so they stay relaxed.
    if (this.device.body.kind === "pad") return;
    for (const side of HAND_SIDES) {
      const pose = this.palms[side];
      if (!pose || this.grips[side]) continue;
      const palm = palmFrame(side, pose.wrist, pose.angles);
      for (const name of FINGER_NAMES) {
        const id = fingerId(side, name);
        if (this.homes[id]) continue;
        const tip =
          name === "thumb"
            ? relaxThumb(palm, this.handSize).joints[3]
            : idleTip(name, palm, this.handSize);
        this.homes[id] = {
          tip: this.restOn(tip, name),
          normal: [0, 1, 0],
          control: null,
        };
      }
    }
  }

  /**
   * Moves the palm a little when a finger could not reach all of its buttons from the first place,
   * as a player does before starting. A hand that already reaches everything stays where it is.
   */
  private settlePalm(
    side: HandSide,
    controls: Controls,
    fingers: FingerMap,
  ): void {
    const first = this.palms[side];
    if (!first || this.grips[side]) return;
    const jobs: {
      name: FingerName;
      tip: Vec3;
      normal: Vec3;
      home: Vec3;
      weight: number;
    }[] = [];
    for (const name of FINGER_NAMES) {
      const id = fingerId(side, name);
      const home = this.homes[id];
      if (!home) continue;
      const used = new Set((this.spans[id] ?? []).map((span) => span.control));
      const own = new Set([
        ...used,
        ...Object.values(controls).filter(
          (item) => item && fingers[item.id] === id,
        ),
      ] as ControlDef[]);
      for (const item of own)
        jobs.push({
          name,
          tip: tipOn(item, name, this.handSize, 0.5),
          normal: item.normal,
          home: home.tip,
          weight: used.has(item) ? 1 : 0.12,
        });
    }
    const missAt = (
      pose: PalmPose,
      { name, tip, normal, home }: (typeof jobs)[number],
    ): number => {
      const wrist = along(pose.wrist, sub(tip, home), REACH_SHARE);
      return reachWith(
        name,
        palmFrame(side, [wrist[0], pose.wrist[1], wrist[2]], pose.angles),
        tip,
        this.handSize,
        normal,
      ).miss;
    };
    if (!jobs.some((job) => job.weight === 1 && missAt(first, job) > EASY_MISS))
      return;
    const start = [
      ...first.wrist,
      first.angles.yaw,
      first.angles.pitch,
      first.angles.roll,
    ];
    const poseOf = (v: number[]): PalmPose => ({
      wrist: [v[0], v[1], v[2]],
      angles: { yaw: v[3], pitch: v[4], roll: v[5] },
    });
    const costOf = (v: number[]): number => {
      const pose = poseOf(v);
      const away = v.reduce(
        (sum, value, index) =>
          sum + ((value - start[index]) / SETTLE_ROOM[index]) ** 2,
        0,
      );
      return jobs.reduce(
        (sum, job) =>
          sum +
          job.weight * Math.max(0, missAt(pose, job) - EASY_MISS / 2) ** 2 * 30,
        away * 0.5,
      );
    };
    let best = start;
    let cost = costOf(best);
    for (let step = 0.5; step > 0.03; step *= 0.6) {
      for (let axis = 0; axis < best.length; axis++) {
        for (const way of [step, -step]) {
          const next = best.map((value, index) =>
            index === axis ? value + way * SETTLE_ROOM[axis] : value,
          );
          const value = costOf(next);
          if (value < cost) [best, cost] = [next, value];
        }
      }
    }
    this.palms[side] = poseOf(best);
  }

  private restOn(tip: Vec3, name: FingerName): Vec3 {
    const under = this.device.controls.find(
      (item) =>
        item.normal[1] > 0.9 &&
        Math.abs(item.at[0] - tip[0]) < item.w / 2 + 0.2 &&
        Math.abs(item.at[2] - tip[2]) < item.d / 2 + 0.2,
    );
    const slab =
      this.device.body.kind === "slabs"
        ? this.device.body.slabs.filter(
            (item) =>
              Math.abs(item.x - tip[0]) < item.w / 2 &&
              Math.abs(item.z - tip[2]) < item.d / 2,
          )
        : [];
    const height = under?.at[1] ?? Math.max(0, ...slab.map((item) => item.to));
    return [
      tip[0],
      height + RIG[name].radius * this.handSize * 0.96 + 0.02,
      tip[2],
    ];
  }

  // Movement

  /** Movement of a d-pad, stick or lever at its top. */
  leanOf(lean: [number, number]): {
    offset: Vec3;
    axis: Vec3;
    angle: number;
    pivot: Vec3;
  } {
    const { mover, lever, device } = this;
    if (!mover)
      return { offset: [0, 0, 0], axis: [1, 0, 0], angle: 0, pivot: [0, 0, 0] };
    const [x, y] = lean;
    const size = Math.hypot(x, y);
    const axis: Vec3 = size > 1e-6 ? [-y / size, 0, -x / size] : [1, 0, 0];
    if (mover.kind === "lever" && device.lever) {
      const { height, pivot } = device.lever;
      const arm = height + pivot;
      const angle = Math.asin(
        clamp((size * device.lever.throw * lever.throw) / arm, -0.6, 0.6),
      );
      const center = add(mover.at, [0, -arm, 0]);
      return {
        offset: sub(add(center, spin([0, arm, 0], axis, angle)), mover.at),
        axis,
        angle,
        pivot: center,
      };
    }
    const arm = mover.kind === "stick" ? 1.9 : 0;
    const angle =
      size * (mover.kind === "stick" ? 19 : mover.travel < 0.05 ? 0 : 5) * RAD;
    const center = add(mover.at, [0, -arm, 0]);
    return {
      offset: sub(add(center, spin([0, arm, 0], axis, angle)), mover.at),
      axis,
      angle,
      pivot: center,
    };
  }

  /** Thumb on a d-pad or stick. It rolls toward the pressed side instead of jumping. */
  private moverTip(lean: [number, number]): { tip: Vec3; normal: Vec3 } {
    const mover = this.mover!;
    const { offset, axis, angle } = this.leanOf(lean);
    const normal = spin(mover.normal, axis, angle);
    const { radius } = RIG.thumb;
    const reach = mover.kind === "dpad" ? mover.w * 0.3 : 0.12;
    const size = Math.hypot(lean[0], lean[1]);
    const point: Vec3 = [
      mover.at[0] + offset[0] + lean[0] * reach,
      mover.at[1] +
        offset[1] -
        (mover.kind === "dpad" ? Math.sin(angle) * reach + size * 0.06 : 0),
      mover.at[2] + offset[2] - lean[1] * reach,
    ];
    return { tip: along(point, normal, radius * this.handSize * 0.93), normal };
  }

  private fingerAt(
    finger: FingerId,
    frame: number,
    lean: [number, number],
  ): FingerGoal {
    const name = nameOf(finger);
    const home = this.homes[finger];
    const spans = this.spans[finger];
    if (finger === this.moverFinger && !spans?.length) {
      const { tip, normal } = this.moverTip(lean);
      const size = Math.hypot(lean[0], lean[1]);
      return {
        tip,
        normal,
        act:
          size > 0.9 * this.pathShape().diagonal
            ? "hold"
            : size > 0.05
              ? "press"
              : "rest",
        control: this.mover!.id,
      };
    }
    const rest = home ?? {
      tip: [0, 0, 0] as Vec3,
      normal: [0, 1, 0] as Vec3,
      control: null,
    };
    if (!spans?.length)
      return {
        tip: rest.tip,
        normal: rest.normal,
        act: "rest",
        control: rest.control,
      };

    const next = spans.findIndex((span) => span.marks[5] > frame);
    const coming = next === -1 ? null : spans[next];
    if (coming && coming.marks[0] <= frame) {
      const [touch, start, bottom, lift, end] = coming.marks;
      const depth = depthOf(coming, frame);
      const act: FingerAct =
        frame < start
          ? "approach"
          : frame < bottom
            ? "press"
            : frame <= lift
              ? "hold"
              : frame < end
                ? "release"
                : "release";
      return {
        tip: tipOn(coming.control, name, this.handSize, depth),
        normal: coming.control.normal,
        act: touch === frame ? "approach" : act,
        control: coming.control.id,
      };
    }
    const past =
      next === -1 ? spans[spans.length - 1] : (spans[next - 1] ?? null);
    return this.travel(name, rest, past, coming, frame);
  }

  /** Between two presses: rest on the key, lift a little before a tap, or move across in an arc. */
  private travel(
    name: FingerName,
    rest: Home,
    past: Span | null,
    coming: Span | null,
    frame: number,
  ): FingerGoal {
    const from = past
      ? {
          tip: tipOn(past.control, name, this.handSize),
          normal: past.control.normal,
          control: past.control.id,
        }
      : rest;
    const to = coming
      ? {
          tip: tipOn(coming.control, name, this.handSize),
          normal: coming.control.normal,
          control: coming.control.id,
        }
      : rest;
    const start = past?.marks[5] ?? -Infinity;
    const end = coming?.marks[0] ?? Infinity;
    const gap = end - start;
    if (gap > IDLE_GAP) {
      const back = clamp((frame - start) / REACH_FRAMES, 0, 1);
      const out = clamp(1 - (end - frame) / REACH_FRAMES, 0, 1);
      if (out > 0)
        return {
          ...arc(rest, to, out, this.liftFor(rest.tip, to.tip, REACH_FRAMES)),
          act: "approach",
          control: to.control,
        };
      if (back < 1)
        return {
          ...arc(
            from,
            rest,
            back,
            this.liftFor(from.tip, rest.tip, REACH_FRAMES, true),
          ),
          act: "move",
          control: rest.control,
        };
      return {
        tip: rest.tip,
        normal: rest.normal,
        act: "rest",
        control: rest.control,
      };
    }
    const t = gap > 1e-6 ? (frame - start) / gap : 1;
    const isSame = from.control === to.control;
    // On the same key the finger rests first and lifts late, so the next tap is easy to see coming.
    const local = isSame && gap > 6 ? clamp(1 - (end - frame) / 6, 0, 1) : t;
    return {
      ...arc(from, to, local, this.liftFor(from.tip, to.tip, Math.min(gap, 6))),
      act: local === 0 ? "rest" : t < 0.35 && !isSame ? "move" : "approach",
      control: to.control,
    };
  }

  private liftFor(
    from: Vec3,
    to: Vec3,
    frames: number,
    isReturn = false,
  ): number {
    const far = dist(from, to);
    if (far < 0.05) return isReturn ? 0 : Math.min(0.55, frames * 0.11);
    return Math.min(1.1, 0.35 + far * 0.16) * clamp(frames / 4, 0.25, 1);
  }

  depthsAt(
    frame: number,
    depth: Record<string, number> = {},
  ): Record<string, number> {
    for (const spans of [...Object.values(this.spans), this.loose]) {
      for (const span of spans) {
        if (span.marks[0] > frame) break;
        if (span.marks[5] >= frame)
          depth[span.control.id] = Math.max(
            depth[span.control.id] ?? 0,
            depthOf(span, frame),
          );
      }
    }
    return depth;
  }

  /** Where every fingertip wants to be, before any joint is solved. */
  goalsAt(frame: number): HandGoals {
    const lean = this.path.at(frame);
    const fingers: HandGoals["fingers"] = {};
    for (const finger of FINGERS)
      if (
        this.homes[finger] ||
        this.spans[finger] ||
        finger === this.moverFinger
      )
        fingers[finger] = this.fingerAt(finger, frame, lean);
    return { fingers, depth: this.depthsAt(frame), lean };
  }

  poseAt(frame: number): LabPose {
    return this.solve(this.goalsAt(frame));
  }

  /** Joints for given fingertip goals. Shared by the timeline and by live hands. */
  solve({ fingers: goals, depth, lean }: HandGoals): LabPose {
    const pose: LabPose = { hands: {}, depth, lean, fingers: {} };
    for (const side of HAND_SIDES) {
      const rest = this.palms[side];
      if (!rest) continue;
      const grip = this.grips[side];
      const wrist = add(rest.wrist, this.palmShift(side, goals, lean, grip));
      const palm = palmFrame(side, wrist, rest.angles);
      const wide = scaled(palm, this.handSize);
      const bones: Frame[] = Array.from({ length: BONES }, () => wide);
      const joints = {} as HandPose["joints"];
      const angles = {} as HandPose["angles"];
      for (const name of FINGER_NAMES) {
        const id = fingerId(side, name);
        const solved = this.solveFinger(
          name,
          id,
          palm,
          wide,
          goals[id],
          grip,
          lean,
        );
        const first = firstBone(name) + (name === "thumb" ? 0 : 1);
        solved.bones.forEach((bone, index) => (bones[first + index] = bone));
        joints[name] = solved.joints;
        angles[name] = solved.angles;
        const goal = goals[id];
        pose.fingers[id] = {
          act: goal?.act ?? "hold",
          control: goal?.control ?? null,
          tip: solved.joints[3],
          radius: RIG[name].radius * this.handSize,
          miss: goal || grip?.holds?.[name] ? solved.miss : 0,
        };
      }
      const m = side === "left" ? -1 : 1;
      const elbow = grip?.elbow
        ? add(wrist, grip.elbow)
        : add(wrist, [m * 7, 2.5, 25]);
      pose.hands[side] = {
        side,
        palm,
        size: this.handSize,
        bones,
        joints,
        angles,
        elbow,
      };
    }
    return pose;
  }

  private solveFinger(
    name: FingerName,
    id: FingerId,
    palm: Frame,
    wide: Frame,
    goal: { tip: Vec3; normal: Vec3 } | undefined,
    grip: HandGrip | undefined,
    lean: [number, number],
  ): FingerPose {
    if (goal && !(grip?.holds?.[name] && !this.spans[id]?.length))
      return reachWith(name, palm, goal.tip, this.handSize, goal.normal);
    const hold = grip?.holds?.[name];
    if (hold) {
      const { axis, angle, pivot } = this.leanOf(lean);
      const at =
        this.mover?.kind === "lever"
          ? add(
              pivot,
              spin(sub(add(this.mover.at, hold.at), pivot), axis, angle),
            )
          : hold.at;
      const normal =
        this.mover?.kind === "lever"
          ? spin(hold.normal, axis, angle)
          : hold.normal;
      return reachWith(
        name,
        palm,
        along(at, normal, RIG[name].radius * this.handSize * 0.92),
        this.handSize,
        normal,
      );
    }
    if (name === "thumb") return relaxThumb(palm, this.handSize);
    const [spread, knuckle, middle] = grip?.curled?.[name] ?? [
      0,
      ...RIG[name].relaxed,
    ];
    return bendFinger(name, wide, spread * RAD, knuckle * RAD, middle * RAD);
  }

  /** The palm gives a little toward a far key, and follows a lever as much as the grip does. */
  private palmShift(
    side: HandSide,
    goals: Partial<Record<FingerId, { tip: Vec3 }>>,
    lean: [number, number],
    grip: HandGrip | undefined,
  ): Vec3 {
    if (grip?.follow !== undefined && this.mover?.kind === "lever")
      return scale(this.leanOf(lean).offset, grip.follow);
    if (grip) {
      const thumb = goals[fingerId(side, "thumb")];
      if (!grip.thumbHome || !thumb) return [0, 0, 0];
      return [
        (thumb.tip[0] - grip.thumbHome[0]) * REACH_SHARE,
        0,
        (thumb.tip[2] - grip.thumbHome[2]) * REACH_SHARE,
      ];
    }
    let shift: Vec3 = [0, 0, 0];
    for (const name of FINGER_NAMES) {
      const id = fingerId(side, name);
      const goal = goals[id];
      const home = this.homes[id];
      if (goal && home)
        shift = along(shift, sub(goal.tip, home.tip), REACH_SHARE);
    }
    const size = Math.hypot(shift[0], shift[2]);
    const share = size > MAX_SHIFT ? MAX_SHIFT / size : 1;
    return [shift[0] * share, Math.max(0, shift[1]) * 0.25, shift[2] * share];
  }

  /** Next thing a finger will do, for the preview markers. */
  nextPress(finger: FingerId, frame: number): Press | null {
    return (
      this.spans[finger]?.find((span) => span.press.start > frame)?.press ??
      null
    );
  }

  get firstFinger(): FingerId | null {
    return this.moverFinger;
  }
}

const arc = (
  from: { tip: Vec3; normal: Vec3 },
  to: { tip: Vec3; normal: Vec3 },
  t: number,
  height: number,
): { tip: Vec3; normal: Vec3 } => {
  const s = smooth(t);
  const normal = unit(mix(from.normal, to.normal, s));
  // Highest a little after the middle: slow lift, quick strike.
  return {
    tip: along(
      mix(from.tip, to.tip, s),
      normal,
      height * Math.sin(Math.PI * t ** 1.25),
    ),
    normal,
  };
};

export const leverOf = (device: DeviceDef): LeverDef | null =>
  device.lever ?? null;
