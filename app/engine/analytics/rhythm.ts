import type { MistakeCode, RepResult } from "@/types/result";
import { deviation } from "./analytics";

export interface RhythmCounts {
  clean: number;
  overlaps: number;
  releases: number;
  missed: number;
  longest: number;
  /** Milliseconds between two presses, or null without enough of them. */
  interval: number | null;
  /** 0 to 1. One means every clean round took exactly the same time. */
  steadiness: number | null;
}

const RELEASES: readonly MistakeCode[] = [
  "releasedAnchor",
  "releasedEarly",
  "snapTap",
];
const MISSED: readonly MistakeCode[] = [
  "missingDiagonal",
  "missingNeutral",
  "noAnswer",
  "holdTooShort",
  "noDash",
];
const ENOUGH = 4;
/** A longer break is a rest between separate rounds. */
const REST_MS = 2500;
const RECENT = 20;

/** Adds up a rhythm exercise as it goes. It only reads results that the recognition has already decided. */
export class RhythmTracker {
  private clean = 0;
  private overlaps = 0;
  private releases = 0;
  private missed = 0;
  private streak = 0;
  private longest = 0;
  private rounds: number[] = [];
  private gaps: number[] = [];
  private lastPress: number | null = null;
  private lastClean: number | null = null;

  add(result: RepResult): void {
    const code = result.mistake?.code;
    if (code === "overlap") this.overlaps++;
    if (code && RELEASES.includes(code)) this.releases++;
    if (code && MISSED.includes(code)) this.missed++;
    this.streak = result.isOk ? this.streak + 1 : 0;
    this.longest = Math.max(this.longest, this.streak);
    if (!result.isOk) {
      this.lastClean = null;
      return;
    }
    this.clean++;
    // From one clean round to the next, so the longer opening of a chain does not count as uneven.
    if (this.lastClean !== null && result.t - this.lastClean < REST_MS)
      this.rounds = [
        ...this.rounds.slice(1 - RECENT),
        result.t - this.lastClean,
      ];
    this.lastClean = result.t;
  }

  press(t: number): void {
    const gap = this.lastPress === null ? null : t - this.lastPress;
    this.lastPress = t;
    // A pause is not part of the rhythm, and two keys of one press are not two beats.
    if (gap === null || gap > 1500 || gap < 12) return;
    this.gaps = [...this.gaps.slice(-99), gap];
  }

  get counts(): RhythmCounts {
    const { clean, overlaps, releases, missed, longest, gaps, rounds } = this;
    const average =
      rounds.reduce((sum, value) => sum + value, 0) /
      Math.max(1, rounds.length);
    const spread = rounds.length >= ENOUGH ? deviation(rounds) : null;
    return {
      clean,
      overlaps,
      releases,
      missed,
      longest,
      interval:
        gaps.length >= ENOUGH
          ? gaps.reduce((sum, value) => sum + value, 0) / gaps.length
          : null,
      steadiness:
        spread === null || average <= 0
          ? null
          : Math.max(0, 1 - spread / average),
    };
  }
}
