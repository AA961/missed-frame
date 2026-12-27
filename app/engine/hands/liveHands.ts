import type { RelInput } from "@/types/input";
import type { LabSetup } from "@/controllers/setup";
import { mapInputs, type LogicalEvent } from "@/engine/execution/execution";
import { FRAME_MS } from "@/engine/timing/constants";
import { mix } from "./math3";
import {
  HandPlan,
  type FingerGoal,
  type LabPose,
  type LeverSettings,
} from "./motionPlan";
import { FINGERS } from "./rig";

const MEMORY = 40;
/** How fast the drawn finger catches up with a key that is already down, in milliseconds. */
const CATCH_UP = { tip: 20, depth: 11, lean: 22 };
const OPEN_END = 1e9;

export interface LiveInput {
  t: number;
  input: RelInput;
  isDown: boolean;
  code: string;
}

/**
 * Hands that follow real presses as they happen.
 * They are a picture of the inputs. Nothing they do goes back into the recognition.
 */
export class LiveHands {
  readonly setup: LabSetup;
  readonly base: HandPlan;
  private events: LiveInput[] = [];
  private plan: HandPlan;
  private shown: LabPose | null = null;
  private goals: ReturnType<HandPlan["goalsAt"]>;
  private last = 0;
  /** Goes up whenever the picture changes. */
  version = 0;
  private signature = "";
  private readonly lever: LeverSettings;

  constructor(setup: LabSetup, base: HandPlan, lever: LeverSettings) {
    this.setup = setup;
    this.base = base;
    this.lever = lever;
    this.plan = base;
    this.goals = this.rest();
    this.rebuild();
  }

  input(event: LiveInput): void {
    this.events = [...this.events.slice(1 - MEMORY), event];
    this.rebuild();
  }

  clear(): void {
    this.events = [];
    this.rebuild();
  }

  private rebuild(): void {
    // Presses that began before the memory are still held as long as no release came.
    const events: LogicalEvent[] = this.events.map((item) => ({
      frame: item.t / FRAME_MS,
      input: item.input,
      isDown: item.isDown,
      code: item.code,
    }));
    const { presses, path } = mapInputs(events, this.setup, OPEN_END);
    this.plan = new HandPlan({
      device: this.setup.device,
      execution: { presses, path },
      controls: this.setup.controls,
      fingers: this.setup.fingers,
      grip: this.setup.grip,
      handSize: this.base.handSize,
      lever: this.lever,
      like: this.base,
    });
  }

  private rest(): ReturnType<HandPlan["goalsAt"]> {
    return { fingers: {}, depth: {}, lean: [0, 0] };
  }

  /** The hands at a real moment. Call once for each picture. */
  poseAt(now: number): LabPose {
    const elapsed = Math.min(100, Math.max(0, now - this.last));
    const wanted = this.plan.goalsAt(now / FRAME_MS);
    if (this.last === 0) this.goals = wanted;
    this.last = now;
    const share = (time: number): number => 1 - Math.exp(-elapsed / time);
    const fingers: Partial<Record<string, FingerGoal>> = {};
    for (const finger of FINGERS) {
      const goal = wanted.fingers[finger];
      const before = this.goals.fingers[finger];
      if (goal)
        fingers[finger] = before
          ? {
              ...goal,
              tip: mix(before.tip, goal.tip, share(CATCH_UP.tip)),
              normal: goal.normal,
            }
          : goal;
    }
    const depth: Record<string, number> = {};
    for (const id of new Set([
      ...Object.keys(wanted.depth),
      ...Object.keys(this.goals.depth),
    ])) {
      const value =
        (this.goals.depth[id] ?? 0) +
        ((wanted.depth[id] ?? 0) - (this.goals.depth[id] ?? 0)) *
          share(CATCH_UP.depth);
      if (value > 0.004) depth[id] = value;
    }
    const lean = this.goals.lean.map(
      (value, axis) =>
        value + (wanted.lean[axis] - value) * share(CATCH_UP.lean),
    ) as [number, number];
    this.goals = { fingers, depth, lean };
    const signature = [
      ...FINGERS.map(
        (finger) =>
          fingers[finger]?.tip.map((value) => value.toFixed(3)).join() ?? "",
      ),
      ...lean.map((value) => value.toFixed(3)),
      ...Object.entries(depth).map(([id, value]) => id + value.toFixed(2)),
    ].join("/");
    if (this.shown && signature === this.signature) return this.shown;
    this.signature = signature;
    this.version++;
    this.shown = this.plan.solve(this.goals);
    return this.shown;
  }

  /** The plan that belongs to the shown pose. */
  get current(): HandPlan {
    return this.plan;
  }
}
