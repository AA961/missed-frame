import { FRAME_MS } from "./constants";

/**
 * Turns timestamps into game-style frames. Two presses share a frame only when they
 * fall in the same cell, however many milliseconds apart they are.
 */
export class FrameGrid {
  readonly origin: number;
  readonly frameMs: number;

  constructor(origin: number, speed = 1) {
    this.origin = origin;
    this.frameMs = FRAME_MS / speed;
  }

  frameOf(t: number): number {
    // The small nudge keeps exact multiples of the frame length out of the previous cell.
    return Math.floor((t - this.origin) / this.frameMs + 1e-6);
  }

  timeOf(frame: number): number {
    return this.origin + frame * this.frameMs;
  }
}
