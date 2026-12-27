import type { Step } from "@/types/technique";
import type { Segment, Verdict } from "@/types/result";

/** Frames by which a length misses its range. Negative is short, positive is long. */
export const offTarget = (frames: number, min: number, max: number): number => {
  if (frames < min) return frames - min;
  if (frames > max) return frames - max;
  return 0;
};

export const toSegment = (step: Step, frames: number, ms: number): Segment => ({
  mask: step.mask,
  frames,
  ms,
  min: step.min,
  max: step.max,
  ideal: step.ideal,
  off: offTarget(frames, step.min, step.max),
});

export interface TimingVerdict {
  verdict: Extract<Verdict, "perfect" | "good" | "early" | "late">;
  isOk: boolean;
  /** The segment that missed by the most, when any did. */
  worst: Segment | null;
}

/** A rep is clean when every part is inside its range, give or take the tolerance. */
export const judgeTiming = (
  segments: readonly Segment[],
  tolerance: number,
): TimingVerdict => {
  const worst = segments.reduce<Segment | null>(
    (current, segment) =>
      segment.off !== 0 && Math.abs(segment.off) > Math.abs(current?.off ?? 0)
        ? segment
        : current,
    null,
  );
  if (!worst) return { verdict: "perfect", isOk: true, worst: null };
  // A state that lasted zero frames never reaches the game, so no tolerance applies to it.
  const isSkipped = segments.some((segment) => segment.frames === 0);
  if (Math.abs(worst.off) <= tolerance && !isSkipped)
    return { verdict: "good", isOk: true, worst };
  return { verdict: worst.off < 0 ? "early" : "late", isOk: false, worst };
};
