import type { Dir, InputMask, RelInput, Side } from "./input";
import type { CharacterId } from "./technique";

export const MISTAKE_CODES = [
  "wrongStart",
  "releasedAnchor",
  "releasedEarly",
  "overlap",
  "extraKey",
  "wrongAttack",
  "attackEarly",
  "attackLate",
  "attackHeld",
  "holdTooShort",
  "missingDiagonal",
  "missingNeutral",
  "snapTap",
  "tooSlow",
  "timingEarly",
  "timingLate",
  "slowMotion",
  "wrongAnswer",
  "noAnswer",
  "guardLate",
  "noDash",
] as const;
export type MistakeCode = (typeof MISTAKE_CODES)[number];
export type MistakeCategory = "order" | "timing" | "sync" | "reaction";

export interface Mistake {
  code: MistakeCode;
  category: MistakeCategory;
  t: number;
  frame: number;
  stepIndex: number;
  input?: RelInput;
  isDown?: boolean;
  expectedPress: RelInput[];
  expectedRelease: RelInput[];
  expectedMask: InputMask;
  expectedDir: Dir;
  actualDir: Dir;
  heldBefore: InputMask;
  heldAfter: InputMask;
  previousInput?: { input: RelInput; isDown: boolean };
  /** Positive is late, negative is early. */
  deltaFrames?: number;
  deltaMs?: number;
  /** Which held state the timing error belongs to. */
  segmentMask?: InputMask;
}

export interface Segment {
  mask: InputMask;
  frames: number;
  ms: number;
  min: number;
  max: number;
  ideal: number;
  /** Frames outside the target range. Zero is on target. */
  off: number;
}

export type Verdict =
  | "perfect"
  | "good"
  | "early"
  | "late"
  | "correct"
  | "wgf"
  | "electric"
  | "perfectElectric"
  | "miss";

export interface ElectricMetrics {
  /** Punch frame minus down-forward frame. */
  sync: number;
  syncMs: number;
  diagonalFrame: number;
  punchFrame: number;
  /** Frames from the first forward frame to the diagonal. */
  motionFrames: number;
  bestMotionFrames: number;
  startup: number;
  bestStartup: number;
  route: string;
}

export interface RepResult {
  isOk: boolean;
  verdict: Verdict;
  segments: Segment[];
  t: number;
  startT: number;
  frames: number;
  mistake?: Mistake;
  /** Small slips that were let through, in milliseconds of overlap. */
  overlapMs?: number;
  /** A state that was too short for the game to see, at real speed. */
  skippedMask?: InputMask;
  electric?: ElectricMetrics;
  /** Frame of the cancel, counting the first backdash frame as 1. */
  cancelFrame?: number;
  distance?: number;
  reactionMs?: number;
  routeId: string;
}

export type SpeedClass = "untimed" | "slow" | "full";

/** What is stored for every counted attempt. */
export interface AttemptRecord {
  id?: number;
  at: number;
  techniqueId: string;
  routeId: string;
  character: CharacterId;
  side: Side;
  mode: string;
  speedClass: SpeedClass;
  speed: number;
  isOk: boolean;
  verdict: Verdict;
  frames: number;
  ms: number;
  code?: MistakeCode;
  input?: RelInput;
  sync?: number;
  cancelFrame?: number;
  distance?: number;
  reactionMs?: number;
}
