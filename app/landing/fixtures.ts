import type { RelInput, Side } from "@/types/input";
import type { Bindings } from "@/engine/input/bindings";
import type { Recording } from "@/engine/replay/recording";
import { FRAME_MS } from "@/engine/timing/constants";
import { techniqueById } from "@/techniques/library";

/** Frame of the first down-forward and of the punch in the correct example. */
export const TARGET_FRAME = 12;
/** Frame of the punch in the example with the mistake. */
export const SAMPLE_PUNCH_FRAME = 14;
/** Frames that both sides of a comparison show. */
export const SHOWN_FRAMES = 25;
/** Every input falls a little after its frame begins, as a real press does. */
const INSIDE_FRAME_MS = 5;

type Move = readonly [frame: number, input: RelInput, isDown: boolean];

/** f, N, d, df and right punch, written frame by frame. */
const movesWith = (punch: number): Move[] => [
  [8, "fwd", true],
  [9, "fwd", false],
  [10, "down", true],
  [TARGET_FRAME, "fwd", true],
  [punch, "2", true],
  [punch + 5, "2", false],
  [punch + 6, "down", false],
  [punch + 6, "fwd", false],
];

const codeOf = (bindings: Bindings, input: RelInput, side: Side): string => {
  const turned =
    side === "p2"
      ? ({ fwd: "left", back: "right" } as const)
      : ({ fwd: "right", back: "left" } as const);
  const action = input === "fwd" || input === "back" ? turned[input] : input;
  return bindings[action][0] ?? "";
};

const exampleOf = (
  id: string,
  punch: number,
  bindings: Bindings,
  side: Side,
): Recording => {
  const technique = techniqueById("ewgf");
  if (!technique) throw new Error("The electric is missing from the library");
  const events = movesWith(punch).map(([frame, input, isDown], index) => ({
    id: index,
    t: frame * FRAME_MS + INSIDE_FRAME_MS,
    input,
    isDown,
    code: codeOf(bindings, input, side),
  }));
  return {
    id,
    at: 0,
    techniqueId: technique.id,
    technique,
    routeId: "full",
    character: "kazuya",
    side,
    mode: "guided",
    isTimed: true,
    speed: 1,
    tolerance: 1,
    overlapMs: 0,
    shouldRetryStep: false,
    socd: "neutral",
    bindings,
    gridOffsetMs: 0,
    events,
    marks: [],
    durationMs: events[events.length - 1].t,
    startX: 0,
    limits: null,
    isFavourite: false,
  };
};

/** Down-forward and the punch land on the same frame. */
export const targetExample = (bindings: Bindings, side: Side): Recording =>
  exampleOf("example-target", TARGET_FRAME, bindings, side);
/** The same motion, but the punch comes two frames after down-forward. */
export const sampleExample = (bindings: Bindings, side: Side): Recording =>
  exampleOf("example-sample", SAMPLE_PUNCH_FRAME, bindings, side);
