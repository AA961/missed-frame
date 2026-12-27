import type { Mistake } from "@/types/result";
import { inputsIn, type InputMask, type RelInput } from "@/types/input";
import type { FingerId } from "@/engine/hands/rig";
import type { LabSetup } from "@/controllers/setup";
import { frameOfTime, type Attempt } from "./attempt";
import { controlOfInput } from "./execution";

export type FingerJob = "press" | "release" | "keep";
export interface NeededFinger {
  finger: FingerId | null;
  control: string;
  input: RelInput;
  job: FingerJob;
}

/** Everything the "Show Correction" view needs about one mistake. */
export interface Correction {
  mistake: Mistake;
  /** Frame of the mistake in my recording. */
  at: number;
  wrong: { finger: FingerId | null; control: string } | null;
  needed: NeededFinger[];
  /** The held state that was needed. */
  target: InputMask;
  /** Parts of both executions worth looping, in frames. */
  mine: [number, number];
  correct: [number, number];
  /** Frame in the correct execution where the right thing happens. */
  correctAt: number;
  /** Held states to repeat in order: where it starts, what was needed, and what follows. */
  drill: DrillState[];
}

export interface DrillState {
  mask: InputMask;
  /** Where this state is shown in the correct execution. */
  frame: number;
}

const LEAD_FRAMES = 7;
const TAIL_FRAMES = 8;

export const buildCorrection = (
  attempt: Attempt,
  index: number,
  setup: LabSetup,
): Correction | null => {
  const { replay, correct, toCorrect } = attempt;
  const entry = replay.mistakes[index];
  if (!entry) return null;
  const { mistake } = entry;
  const input = replay.inputs[entry.inputIndex];
  const at = frameOfTime(replay, entry.t);
  const near = toCorrect(at);
  const wanted =
    mistake.category === "timing" && mistake.segmentMask !== undefined
      ? mistake.segmentMask
      : mistake.expectedMask;
  const byDistance = [...correct.steps].sort(
    (a, b) => Math.abs(a.frame - near) - Math.abs(b.frame - near),
  );
  const step =
    byDistance.find(
      (item) => item.index === mistake.stepIndex && item.mask === wanted,
    ) ??
    byDistance.find((item) => item.mask === wanted) ??
    byDistance[0];
  if (!step) return null;
  const position = correct.steps.indexOf(step);
  const before = correct.steps[position - 1];
  const after = correct.steps[position + 1];
  const isSameRep = (item: typeof before): boolean =>
    item !== undefined &&
    item.rep >= step.rep - 1 &&
    Math.abs(item.frame - step.frame) < 40;
  const from = isSameRep(before) ? before.frame : step.frame;
  const to = after && isSameRep(after) ? after.end : step.end;

  const heldBefore = isSameRep(before) ? before.mask : 0;
  const needed: NeededFinger[] = [];
  const add = (mask: InputMask, job: FingerJob): void => {
    for (const item of inputsIn(mask)) {
      const control = controlOfInput(setup, item);
      if (control)
        needed.push({
          finger: setup.fingers[control] ?? null,
          control,
          input: item,
          job,
        });
    }
  };
  add(step.mask & ~heldBefore, "press");
  add(heldBefore & ~step.mask, "release");
  add(step.mask & heldBefore, "keep");

  const wrongInput = mistake.input ?? input?.input;
  const wrongControl = wrongInput ? controlOfInput(setup, wrongInput) : null;
  return {
    mistake,
    at,
    correctAt: step.frame,
    needed,
    target: step.mask,
    wrong: wrongControl
      ? { control: wrongControl, finger: setup.fingers[wrongControl] ?? null }
      : null,
    mine: [
      Math.max(0, at - LEAD_FRAMES),
      Math.min(replay.frames.length, at + TAIL_FRAMES),
    ],
    correct: [Math.max(0, from - 2), to + 2],
    drill: [
      {
        mask: heldBefore,
        frame: isSameRep(before) ? before.frame : Math.max(0, step.frame - 2),
      },
      { mask: step.mask, frame: step.frame },
      ...(after && isSameRep(after)
        ? [{ mask: after.mask, frame: after.frame }]
        : []),
    ].filter(
      (item, place, all) => place === 0 || item.mask !== all[place - 1].mask,
    ),
  };
};

/** Lets the player repeat a corrected movement. Order counts, time does not. */
export class DrillCheck {
  position = 0;
  slips = 0;
  private hasStarted = false;
  readonly states: readonly InputMask[];

  constructor(states: readonly InputMask[]) {
    this.states = states;
  }

  get isDone(): boolean {
    return this.position >= this.states.length;
  }

  get next(): InputMask | null {
    return this.states[this.position] ?? null;
  }

  /** Call with every new held state. Returns true when it moved on or slipped. */
  update(mask: InputMask): boolean {
    if (this.isDone) return false;
    if (!this.hasStarted && mask === 0 && this.states[0] !== 0) return false;
    const next = this.states[this.position];
    if (mask === next) {
      this.hasStarted = true;
      this.position++;
      return true;
    }
    const last = this.states[this.position - 1] ?? 0;
    // On the way there, one finger after the other, is fine.
    const isOnTheWay = ((mask ^ last) & ~(last ^ next)) === 0;
    if (isOnTheWay) return false;
    if (this.position > 0) this.slips++;
    this.position = 0;
    this.hasStarted = false;
    return true;
  }
}
