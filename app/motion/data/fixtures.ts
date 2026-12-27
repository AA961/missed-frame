import { FRAME_MS } from "@/engine/timing/constants";
import { perform, type Performance, type PerformanceSpec } from "./performance";

/** Back stays held, down and forward are tapped against it, once every 17 frames. */
const backdashes = (count: number): string =>
  [
    "+b@8 -b@12 +b@15",
    ...Array.from({ length: count }, (_, index) => 26 + index * 17).map(
      (at) => `+d@${at} -d@${at + 2} +f@${at + 4} -f@${at + 6}`,
    ),
  ].join(" ");
export const BACKDASH_CYCLE = 17;

/**
 * Sample attempts of the film. They are written by hand, always the same, and judged by the app itself.
 * None of them comes from the practice history of a player.
 */
export const SPECS = {
  /** f on 8, neutral on 9, d on 10, d/f and 2 together on 12. */
  electric: {
    script: "+f@8 -f@9 +d@10 +f+2@12 -2@17 -d-f@18",
    frames: 74,
    technique: "ewgf",
  },
  /** The same motion with the punch on frame 14. */
  late: {
    script: "+f@8 -f@9 +d@10 +f@12 +2@14 -2@19 -d-f@20",
    frames: 74,
    technique: "ewgf",
  },
  /** One frame late. The whole film turns on this one. */
  oneLate: {
    script: "+f@8 -f@9 +d@10 +f@12 +2@13 -2@18 -d-f@19",
    frames: 74,
    technique: "ewgf",
  },
  early: {
    script: "+f@8 -f@9 +d@10 +2@10 +f@12 -2@17 -d-f@18",
    frames: 74,
    technique: "ewgf",
  },
  /** Every direction for a single frame. */
  perfect: {
    script: "+f@8 -f@9 +d@10 +f+2@11 -2@16 -d-f@17",
    frames: 74,
    technique: "pewgf",
    route: "full",
  },
  backdash: {
    script: backdashes(4),
    frames: 110,
    technique: "kbd",
    route: "socd",
  },
  backdashLong: {
    script: backdashes(24),
    frames: 440,
    technique: "kbd",
    route: "socd",
  },
  /** One backdash that is left to end by itself. */
  plainBackdash: { script: "+b@8 -b@12 +b@15 -b@20", frames: 80 },
  /** Back is let go in the second repetition. */
  backdashLost: {
    script:
      "+b@8 -b@12 +b@15 +d@26 -d@28 +f@30 -f@32 +d@43 -b@44 -d@45 +f@47 -f@49",
    frames: 80,
    technique: "kbd",
    route: "socd",
  },
  /** Forward comes while down is still held. */
  backdashOverlap: {
    script: "+b@8 -b@12 +b@15 +d@26 -d@28 +f@30 -f@32 +d@43 +f@46 -d@49 -f@51",
    frames: 80,
    technique: "kbd",
    route: "socd",
  },
  /** The second cancel comes after the backdash has slowed down. */
  backdashSlow: {
    script: "+b@8 -b@12 +b@15 +d@26 -d@28 +f@30 -f@32 +d@52 -d@54 +f@56 -f@58",
    frames: 80,
    technique: "kbd",
    route: "socd",
  },
  wavedash: {
    script:
      "+f@8 -f@11 +d@13 +f@15 -d@20 -f@23 +f@26 -f@29 +d@31 +f@33 -d@38 -f@41 +f@44 -f@47 +d@49 +f@51 -d@56 -f@59",
    frames: 100,
    technique: "wavedash",
  },
  /** Down is let go before forward arrives, so the diagonal never happens. */
  noDiagonal: {
    script: "+f@8 -f@11 +d@13 -d@16 +f@17 -f@22",
    frames: 60,
    technique: "wavedash",
  },
  crouchDash: { script: "+f@8 -f@11 +d@13 +f@15 -d-f@20", frames: 60 },
  dash: { script: "+f@8 -f@11 +f@14 -f@18", frames: 60 },
  /** Left punch, left kick, right kick, right punch. */
  attacks: {
    script: "+1@10 -1@14 +3@60 -3@64 +4@110 -4@114 +2@160 -2@164",
    frames: 210,
  },
  idle: { script: "", frames: 120 },
  sidestep: { script: "+u@8 -u@11", frames: 60 },
} as const satisfies Record<string, PerformanceSpec>;
export type FixtureId = keyof typeof SPECS;

const made = new Map<FixtureId, Performance>();
/** Runs an attempt through the app once and keeps it. */
export const take = (id: FixtureId): Performance => {
  const known = made.get(id);
  if (known) return known;
  const next = perform(SPECS[id]);
  made.set(id, next);
  return next;
};

/** Frames of the comparison, read from the two attempts and never typed twice. */
export const TARGET_PUNCH = 12;
export const ACTUAL_PUNCH = 14;
export const LATE_FRAMES = ACTUAL_PUNCH - TARGET_PUNCH;
export const LATE_MS = LATE_FRAMES * FRAME_MS;
