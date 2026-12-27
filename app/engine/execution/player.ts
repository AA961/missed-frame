import { FRAME_MS } from "@/engine/timing/constants";
import type { Execution } from "./execution";

/** A frame is shown at its last instant, so every press inside it has happened. */
export const SHOWN_AT = 0.95;

export const LAB_RATES = [0.01, 0.05, 0.1, 0.25, 0.5, 0.75, 1] as const;

/** Playback position over a reference. The hands are a function of it, so slow motion is exact. */
export class LabPlayer {
  execution: Execution;
  t = 0;
  rate = 0.25;
  isPlaying = true;
  isLooping = true;
  /** Frame to stop before, once in every round. */
  freezeAt: number | null = null;
  isFrozen = false;
  /** Rests this long at the start of every step, so each transition can be read. */
  dwellMs = 0;
  private rested = 0;
  range: [number, number] = [0, 0];
  private readonly loopFrom: number;

  constructor(execution: Execution) {
    this.execution = execution;
    const { loopStart, cycle, frames } = execution;
    const isChain = execution.steps.some((step) => step.rep > 1);
    // A chain runs its opening once and then repeats one clean round in the middle, so the hands never jump.
    this.range = isChain ? [0, loopStart + cycle * 2] : [0, frames];
    this.loopFrom = isChain ? loopStart + cycle : 0;
  }

  get frame(): number {
    return Math.floor(this.t + 1e-6);
  }

  advance(realMs: number): void {
    if (!this.isPlaying) return;
    const before = this.t;
    if (this.dwellMs > 0) {
      const at = Math.floor(before + 1e-6);
      const isAtStep =
        before - at < 0.92 &&
        before - at >= 0.9 &&
        this.execution.steps.some((step) => step.frame === at);
      if (isAtStep && this.rested < this.dwellMs) {
        this.rested += realMs;
        return;
      }
      this.rested = 0;
    }
    this.t += (realMs * this.rate) / FRAME_MS;
    if (this.dwellMs > 0) {
      // Never run past the moment to rest at, however long the last picture took.
      const next = this.execution.steps.find(
        (step) =>
          step.frame + 0.9 > before + 0.021 && step.frame + 0.9 <= this.t,
      );
      if (next) this.t = next.frame + 0.905;
    }
    if (
      this.freezeAt !== null &&
      !this.isFrozen &&
      before < this.freezeAt - 0.05 &&
      this.t >= this.freezeAt - 0.05
    ) {
      this.t = this.freezeAt - 0.05;
      this.isPlaying = false;
      this.isFrozen = true;
      return;
    }
    const [, end] = this.range;
    if (this.t < end) return;
    this.isFrozen = false;
    if (!this.isLooping) {
      this.t = end - 0.01;
      this.isPlaying = false;
      return;
    }
    this.t =
      this.loopFrom + ((this.t - end) % Math.max(1, end - this.loopFrom));
  }

  toggle(): void {
    if (!this.isPlaying && !this.isLooping && this.t >= this.range[1] - 0.02)
      this.t = this.range[0];
    this.isPlaying = !this.isPlaying;
  }

  seek(t: number): void {
    this.isPlaying = false;
    this.t = Math.max(0, Math.min(this.execution.frames - 0.01, t));
  }

  stepFrame(direction: 1 | -1): void {
    this.seek(this.frame + direction + SHOWN_AT);
  }

  /** To the next or last moment at which anything is pressed or released. */
  stepInput(direction: 1 | -1): void {
    const starts = this.execution.steps.map((step) => step.frame + SHOWN_AT);
    const target =
      direction === 1
        ? starts.find((at) => at > this.t + 0.06)
        : starts.findLast((at) => at < this.t - 0.06);
    this.seek(target ?? (direction === 1 ? this.range[1] - 0.01 : 0));
  }

  restart(): void {
    this.t = 0;
    this.isFrozen = false;
    this.isPlaying = true;
  }
}

/** Frame at which the attack goes in, or the first press when there is none. */
export const finalFrame = (execution: Execution): number | null => {
  const attack = execution.presses.find((press) =>
    press.inputs.some((input) => "1234".includes(input)),
  );
  return attack ? Math.floor(attack.start + 1e-6) : null;
};
