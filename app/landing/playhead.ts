import { FRAME_MS } from "@/engine/timing/constants";

export const RATES = [0.1, 0.25, 0.5, 1] as const;
export type Rate = (typeof RATES)[number];

/** Frames a playhead runs over. `to` is the last one that is shown. */
export interface Range {
  from: number;
  to: number;
  /** A loop goes back to here, so an opening is played only once. */
  loopFrom?: number;
}

/**
 * A place on a line of 60 Hz frames. Speed only changes how fast it moves,
 * so a step is always exactly one frame and nothing here can change a recording.
 */
export class Playhead {
  position: number;
  isPlaying = false;
  isLooping = true;
  rate: number;
  /** Finished rounds, for pictures that travel on from round to round. */
  laps = 0;

  constructor(
    public range: Range,
    rate: number = 0.25,
    start = range.from,
  ) {
    this.rate = rate;
    this.position = start;
  }

  /** The frame on show. A frame lasts until the next one begins. */
  get frame(): number {
    // Steps of a 60 Hz screen add up to almost a whole frame, also right before the end.
    return Math.min(this.range.to, Math.floor(this.position + 1e-6));
  }

  advance(realMs: number): void {
    if (!this.isPlaying) return;
    const { to, from, loopFrom = from } = this.range;
    const end = to + 1;
    this.position += (realMs * this.rate) / FRAME_MS;
    if (this.position < end) return;
    if (!this.isLooping) {
      this.position = to;
      this.isPlaying = false;
      return;
    }
    const round = end - loopFrom;
    this.laps += Math.floor((this.position - loopFrom) / round);
    this.position = loopFrom + ((this.position - loopFrom) % round);
  }

  toggle(): void {
    if (!this.isPlaying && this.frame >= this.range.to)
      this.position = this.range.from;
    this.isPlaying = !this.isPlaying;
  }
  /** Goes to a whole frame and stays there. */
  seek(frame: number): void {
    this.isPlaying = false;
    this.position = Math.max(
      this.range.from,
      Math.min(this.range.to, Math.round(frame)),
    );
  }
  step(by: 1 | -1): void {
    this.seek(this.frame + by);
  }
  restart(): void {
    this.position = this.range.from;
    this.laps = 0;
    this.isPlaying = true;
  }
}
