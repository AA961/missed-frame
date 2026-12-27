import { BIT, type RelInput } from "@/types/input";
import type { Route } from "@/types/technique";
import {
  ReferenceTimeline,
  type ReferenceStep,
} from "@/engine/recognition/reference";

export interface LaneBar {
  input: RelInput;
  from: number;
  to: number | null;
  isWrong: boolean;
}

const REPS = 240;
const STALL_FRAMES = 40;
const MAX_BARS = 80;

/**
 * Where the player is on the reference timeline, in frames.
 * With `isWaiting` it stops at the next cue until the player gets there.
 */
export class Lane {
  readonly timeline: ReferenceTimeline;
  readonly frameMs: number;
  isWaiting: boolean;
  /** Position in `timeline.steps`, or -1 before the first input. */
  position = -1;
  bars: LaneBar[] = [];
  shown = 0;
  isRunning = false;

  private anchorT = 0;
  private anchorFrame = 0;
  /** After a mistake in a loop the beat stands still until the next right input. */
  private isHeld = false;
  /** The longest part of a rep. The metronome accents it. */
  readonly accentLength: number;
  private readonly stepsPerRep: number;
  private readonly isLoop: boolean;
  private repStart = 0;

  constructor(route: Route, frameMs: number, isWaiting: boolean) {
    this.timeline = new ReferenceTimeline(route, REPS, 30);
    this.frameMs = frameMs;
    this.isWaiting = isWaiting;
    this.isLoop = route.loop.length > 0;
    this.stepsPerRep = this.isLoop ? route.loop.length : route.opening.length;
    this.accentLength = Math.max(
      ...(this.isLoop ? route.loop : route.opening).map((step) => step.ideal),
    );
    this.shown = this.waitFrame;
  }

  get next(): ReferenceStep | undefined {
    return this.timeline.steps[
      this.position < 0 ? this.repStart : this.position + 1
    ];
  }

  /** Frame that would be at the hit line if the beat simply ran on. */
  freeFrame(now: number): number {
    if (!this.isRunning) return this.waitFrame;
    if (this.isHeld) return this.anchorFrame;
    return this.anchorFrame + (now - this.anchorT) / this.frameMs;
  }

  timeOfFrame(frame: number): number {
    return this.anchorT + (frame - this.anchorFrame) * this.frameMs;
  }

  isStalled(now: number): boolean {
    const limit = this.next?.start ?? 0;
    return (
      !this.isRunning ||
      this.isHeld ||
      this.freeFrame(now) > limit + STALL_FRAMES
    );
  }

  update(now: number, elapsedMs: number): void {
    const limit = this.next?.start ?? this.timeline.length;
    const target = Math.min(
      this.freeFrame(now),
      this.isWaiting ? limit : limit + STALL_FRAMES,
    );
    const gap = target - this.shown;
    this.shown =
      Math.abs(gap) > 40
        ? target
        : this.shown + gap * Math.min(1, elapsedMs / 45);
  }

  start(t: number): void {
    const isTooFar =
      this.repStart > this.timeline.steps.length - this.stepsPerRep * 3;
    if (this.isLoop || isTooFar) {
      this.repStart = 0;
      this.bars = this.bars
        .filter((bar) => bar.to === null)
        .map((bar) => ({ ...bar, from: 0 }));
    }
    this.position = this.repStart;
    this.isRunning = true;
    this.anchor(t);
  }

  reach(stepIndex: number, t: number): void {
    const { steps } = this.timeline;
    let position = this.position;
    do position++;
    while (position < steps.length && steps[position].index !== stepIndex);
    if (position >= steps.length) return this.rewind(t, stepIndex);
    this.position = position;
    const isDrifting = Math.abs(this.freeFrame(t) - steps[position].start) > 24;
    if (this.isWaiting || this.isHeld || isDrifting) this.anchor(t);
    // While the lane waits there is no early or late, so a press starts right under its cue.
    const pressed = this.bars[this.bars.length - 1];
    if (
      this.isWaiting &&
      pressed?.to === null &&
      steps[position].mask & BIT[pressed.input] &&
      !(steps[position - 1]?.mask & BIT[pressed.input])
    )
      pressed.from = this.anchorFrame;
  }

  /** Keeps the beat in step with the player once per rep. */
  completeRep(t: number): void {
    this.anchor(t);
    if (this.isLoop) return;
    this.repStart += this.stepsPerRep;
    this.position = -1;
    this.isRunning = false;
  }

  /** Stops the beat and waits, at the start or at the resting step of a loop. */
  halt(canResume: boolean): void {
    this.isRunning = false;
    const wasInLoop = this.isLoop && this.position >= this.timeline.loopStart;
    if (canResume && wasInLoop) {
      const steps = this.timeline.steps;
      let position = this.position;
      while (
        position + 1 < steps.length &&
        steps[position + 1].rep === steps[position].rep
      )
        position++;
      this.position = position;
      this.isRunning = true;
      this.anchorFrame = steps[position].end - 1;
      this.isHeld = true;
      return;
    }
    this.position = -1;
    this.pullBack();
  }

  press(input: RelInput, isDown: boolean): void {
    if (isDown) {
      this.bars.push({ input, from: this.shown, to: null, isWrong: false });
      if (this.bars.length > MAX_BARS) this.bars.shift();
      return;
    }
    const bar = this.bars.findLast(
      (item) => item.input === input && item.to === null,
    );
    if (bar) bar.to = Math.max(bar.from + 0.5, this.shown);
  }

  markWrong(input: RelInput): void {
    const bar = this.bars.findLast((item) => item.input === input);
    if (bar) bar.isWrong = true;
  }

  /** Returns to the opening and keeps the player's own bars behind the line. */
  private pullBack(): void {
    const shift = this.waitFrame - this.shown;
    for (const bar of this.bars) {
      bar.from += shift;
      if (bar.to !== null) bar.to += shift;
    }
    this.shown = this.waitFrame;
  }

  private get waitFrame(): number {
    return this.timeline.steps[this.repStart]?.start ?? 0;
  }

  private anchor(t: number): void {
    this.isHeld = false;
    this.anchorT = t;
    this.anchorFrame = this.timeline.steps[this.position]?.start ?? 0;
  }

  private rewind(t: number, stepIndex: number): void {
    this.position = this.timeline.steps.findIndex(
      (step) => step.index === stepIndex,
    );
    this.bars = [];
    this.anchor(t);
    this.shown = this.anchorFrame;
  }
}
