export const OUTPUT_FPS = 60;
export const DURATION_SECONDS = 120;
export const TOTAL_FRAMES = OUTPUT_FPS * DURATION_SECONDS;

export const clamp = (value: number, low = 0, high = 1): number =>
  Math.max(low, Math.min(high, value));
export const lerp = (a: number, b: number, share: number): number =>
  a + (b - a) * share;
/** 0 before `from`, 1 after `to`. */
export const span = (value: number, from: number, to: number): number =>
  clamp((value - from) / (to - from));
export const easeOut = (t: number): number => 1 - (1 - clamp(t)) ** 3;
export const easeIn = (t: number): number => clamp(t) ** 3;
export const easeInOut = (t: number): number => {
  const s = clamp(t);
  return s < 0.5 ? 4 * s * s * s : 1 - (-2 * s + 2) ** 3 / 2;
};
/** Comes in over `rise` frames, stays, and is gone at `to`. */
export const window = (
  frame: number,
  from: number,
  to: number,
  rise = 14,
  fall = 10,
): number =>
  Math.min(
    easeOut(span(frame, from, from + rise)),
    1 - easeIn(span(frame, to - fall, to)),
  );
/** The same number for the same seed, so a frame always looks the same. */
export const seeded = (seed: number): number => {
  const wave = Math.sin(seed * 127.1 + 11.7) * 43758.5453;
  return wave - Math.floor(wave);
};

/**
 * Output frames of the film to frames of a demonstration.
 * Slow motion only changes this map. The recorded inputs and their timing are never touched.
 */
export class TimeMap {
  constructor(
    private readonly keys: readonly (readonly [
      output: number,
      source: number,
    ])[],
  ) {}

  at(frame: number): number {
    const { keys } = this;
    if (frame <= keys[0][0]) return keys[0][1];
    for (let index = 1; index < keys.length; index++) {
      const [t1, s1] = keys[index];
      if (frame > t1) continue;
      const [t0, s0] = keys[index - 1];
      return lerp(s0, s1, (frame - t0) / (t1 - t0));
    }
    return keys[keys.length - 1][1];
  }

  /** Source frames for each output frame here. 0.25 is quarter speed, below 0 is a rewind. */
  rateAt(frame: number): number {
    return this.at(frame + 1) - this.at(frame);
  }

  /** First output frame that shows a source frame while time runs forward. */
  outputOf(source: number, after = -Infinity): number | null {
    const { keys } = this;
    for (let index = 1; index < keys.length; index++) {
      const [[t0, s0], [t1, s1]] = [keys[index - 1], keys[index]];
      if (s1 <= s0 || source < s0 || source > s1) continue;
      const frame = t0 + ((source - s0) / (s1 - s0)) * (t1 - t0);
      if (frame >= after) return frame;
    }
    return null;
  }

  /** Every time a source frame is passed while time runs forward. */
  passesOf(source: number): number[] {
    const found: number[] = [];
    for (let index = 1; index < this.keys.length; index++) {
      const [[t0, s0], [t1, s1]] = [this.keys[index - 1], this.keys[index]];
      if (s1 > s0 && source >= s0 && source < s1)
        found.push(t0 + ((source - s0) / (s1 - s0)) * (t1 - t0));
    }
    return found;
  }
}
