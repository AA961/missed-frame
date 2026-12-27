import {
  ATTACK_BITS,
  has,
  inputsIn,
  isAttack,
  type InputMask,
  type RelInput,
} from "@/types/input";
import type { ElectricMetrics } from "@/types/result";
import {
  buildReplay,
  type Replay,
  type ReplayFrame,
} from "@/engine/replay/replay";
import type { Recording } from "@/engine/replay/recording";
import { SHOWN_FRAMES, TARGET_FRAME } from "./fixtures";

export type TakeKind = "target" | "sample" | "yours";

/** What one input did in one frame. A held key and a new press are never the same thing. */
export type Change = "press" | "held" | "release" | "off";

/** One recording on the shared frame line. The recording itself is only read. */
export interface Take {
  kind: TakeKind;
  replay: Replay;
  /** Added to a frame of the recording to get the shared frame. */
  offset: number;
  electric: ElectricMetrics | null;
}

const isDiagonal = (mask: InputMask): boolean =>
  has(mask, "down") && has(mask, "fwd");

/** Lines a recording up, so that its first down-forward stands on the target frame. */
export const makeTake = (kind: TakeKind, recording: Recording): Take => {
  const replay = buildReplay(recording);
  const diagonal = replay.frames.findIndex((frame) => isDiagonal(frame.mask));
  const first = replay.inputs[0]?.frame ?? 0;
  const offset =
    kind === "yours"
      ? diagonal >= 0
        ? TARGET_FRAME - diagonal
        : TARGET_FRAME - 4 - first
      : 0;
  const last = [
    ...replay.successes.map((item) => item.result),
    ...recording.marks.map((mark) => mark.result),
  ].findLast((result) => result.electric);
  return { kind, replay, offset, electric: last?.electric ?? null };
};

/** The recorded moment at a shared frame. Before the first and after the last input the nearest one stands still. */
export const momentAt = (
  { replay, offset }: Take,
  frame: number,
): ReplayFrame =>
  replay.frames[
    Math.max(0, Math.min(replay.frames.length - 1, frame - offset))
  ];

const NOTHING: ReplayFrame["pressed"] = [];

export interface FrameCell {
  frame: number;
  mask: InputMask;
  pressed: readonly RelInput[];
  released: readonly RelInput[];
}

/** Inputs of one take, frame by frame, for the shared line. */
export const cellsOf = (take: Take, count = SHOWN_FRAMES): FrameCell[] =>
  Array.from({ length: count }, (_, frame) => {
    const own = frame - take.offset;
    if (own < 0 || own >= take.replay.frames.length)
      return { frame, mask: 0, pressed: NOTHING, released: NOTHING };
    const { mask, pressed, released } = take.replay.frames[own];
    return { frame, mask, pressed, released };
  });

export const changeOf = (cell: FrameCell, input: RelInput): Change =>
  cell.pressed.includes(input)
    ? "press"
    : cell.released.includes(input)
      ? "release"
      : has(cell.mask, input)
        ? "held"
        : "off";

/** First frame with a fresh press of this attack, or null. */
export const punchFrame = (
  cells: readonly FrameCell[],
  input: RelInput = "2",
): number | null =>
  cells.find((cell) => cell.pressed.includes(input))?.frame ?? null;
export const diagonalFrame = (cells: readonly FrameCell[]): number | null =>
  cells.find((cell) => isDiagonal(cell.mask))?.frame ?? null;

export type FrameState = "match" | "missing" | "extra" | "same";

/** How a frame of a try compares with the target: only fresh attack presses are judged here. */
export const compareAt = (target: FrameCell, own: FrameCell): FrameState => {
  const isWanted = target.pressed.some(isAttack);
  const isDone = own.pressed.some(isAttack);
  return isWanted && isDone
    ? "match"
    : isWanted
      ? "missing"
      : isDone
        ? "extra"
        : "same";
};
export const attacksOf = (mask: InputMask): RelInput[] =>
  inputsIn(mask & ATTACK_BITS);
