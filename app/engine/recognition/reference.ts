import { inputsIn, type InputMask, type RelInput } from "@/types/input";
import type { Route, Step } from "@/types/technique";

export interface ReferenceStep {
  index: number;
  mask: InputMask;
  start: number;
  end: number;
  step: Step;
  /** Which repetition this belongs to, starting at 0. */
  rep: number;
}

export interface ReferenceEvent {
  frame: number;
  input: RelInput;
  isDown: boolean;
  stepIndex: number;
}

/** The correct input as a timeline, built from the technique itself and never from what the player pressed. */
export class ReferenceTimeline {
  readonly steps: ReferenceStep[] = [];
  readonly events: ReferenceEvent[] = [];
  readonly length: number;
  /** Frames of one repetition of the loop, or of the whole sequence. */
  readonly cycle: number;
  readonly loopStart: number;

  constructor(route: Route, reps: number, rest = 24) {
    const { opening, loop } = route;
    this.loopStart = opening.length;
    let frame = 0;
    const add = (step: Step, index: number, rep: number): void => {
      this.steps.push({
        index,
        mask: step.mask,
        start: frame,
        end: frame + step.ideal,
        step,
        rep,
      });
      frame += step.ideal;
    };
    if (loop.length) {
      opening.forEach((step, index) => add(step, index, 0));
      for (let rep = 0; rep < reps; rep++)
        loop.forEach((step, index) => add(step, opening.length + index, rep));
    } else {
      for (let rep = 0; rep < reps; rep++) {
        opening.forEach((step, index) => add(step, index, rep));
        frame += rest;
      }
    }
    this.length = frame;
    this.cycle = loop.length
      ? loop.reduce((sum, step) => sum + step.ideal, 0)
      : opening.reduce((sum, step) => sum + step.ideal, 0) + rest;
    this.buildEvents(!loop.length);
  }

  private buildEvents(hasRests: boolean): void {
    let held: InputMask = 0;
    const change = (
      mask: InputMask,
      frame: number,
      stepIndex: number,
    ): void => {
      for (const input of inputsIn(held & ~mask))
        this.events.push({ frame, input, isDown: false, stepIndex });
      for (const input of inputsIn(mask & ~held))
        this.events.push({ frame, input, isDown: true, stepIndex });
      held = mask;
    };
    this.steps.forEach((step, position) => {
      change(step.mask, step.start, step.index);
      const next = this.steps[position + 1];
      const isEndOfRep = hasRests && (!next || next.rep !== step.rep);
      if (isEndOfRep || !next) change(0, step.end, step.index);
    });
  }

  maskAt(frame: number): InputMask {
    if (frame < 0) return 0;
    const step = this.stepAt(frame);
    return step && frame < step.end ? step.mask : 0;
  }

  stepAt(frame: number): ReferenceStep | undefined {
    return this.steps.findLast((step) => step.start <= frame);
  }

  /** Frame at which a given step of a given repetition begins. */
  startOf(index: number, rep = 0): number {
    return (
      this.steps.find((step) => step.index === index && step.rep === rep)
        ?.start ?? 0
    );
  }
}
