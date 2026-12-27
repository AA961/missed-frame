import {
  DIRECTION_BITS,
  inputsIn,
  isAttack,
  type InputMask,
} from "@/types/input";
import { arrowOf, dirOfMask } from "@/engine/input/direction";
import { FINGER_SHORT } from "@/engine/hands/fingerAssignment";
import { nameOf, type FingerId } from "@/engine/hands/rig";
import { FingerWords } from "@/engine/coaching/fingerCoach";
import type { LabSetup } from "@/controllers/setup";
import type { Execution } from "./execution";

export interface SequenceCell {
  /** Frames of this column in the execution. */
  start: number;
  end: number;
  /** Keys that go down here, or what is lifted. */
  keys: { text: string; finger: FingerId | null; isHeld: boolean }[];
  lifted: string[];
  arrow: string;
  attacks: string;
  mask: InputMask;
  before: InputMask;
  sentence: string;
  isLoop: boolean;
}

const LONG_HOLD = 8;

/** One round of a technique as three rows that belong together: keys, fingers and what the game reads. */
export const sequenceOf = (
  execution: Execution,
  setup: LabSetup,
): SequenceCell[] => {
  const words = new FingerWords(setup);
  const { steps, loopStart, cycle } = execution;
  const isChain = steps.some((step) => step.rep > 0);
  const shown = steps.filter((step) =>
    isChain ? step.frame < loopStart + cycle - 0.5 : true,
  );
  return shown.map((step, index) => {
    const before = shown[index - 1]?.mask ?? 0;
    const pressed = inputsIn(step.mask & ~before);
    const hasMoved =
      setup.device.mover !== null &&
      (step.mask & DIRECTION_BITS) !== (before & DIRECTION_BITS);
    const keys = pressed
      .filter((input) => !words.isRolled(input))
      .map((input) => {
        // Held as long as the next steps still contain it.
        let end = step.end;
        for (
          let next = index + 1;
          next < shown.length && shown[next].mask & maskOf(input);
          next++
        )
          end = shown[next].end;
        const isHeld =
          end - step.frame > LONG_HOLD ||
          (isChain && end >= loopStart + cycle - 0.5 && end - step.frame > 3);
        return {
          text: words.button(input),
          finger: words.fingerOf(input),
          isHeld,
        };
      });
    const mover = setup.device.mover;
    if (hasMoved && mover)
      keys.unshift({
        text:
          words.arrow(step.mask) === "the middle"
            ? "N"
            : words.arrow(step.mask),
        finger: setup.device.lever ? null : (setup.fingers[mover] ?? null),
        isHeld: false,
      });
    return {
      start: step.frame,
      end: step.end,
      keys,
      mask: step.mask,
      before,
      isLoop: isChain && step.frame >= loopStart - 0.5,
      lifted: inputsIn(before & ~step.mask)
        .filter((input) => !words.isRolled(input))
        .map((input) => words.button(input)),
      arrow:
        step.mask & DIRECTION_BITS
          ? arrowOf(
              dirOfMask(step.mask & DIRECTION_BITS),
              execution.side === "p2",
            )
          : "N",
      attacks: inputsIn(step.mask).filter(isAttack).join("+"),
      sentence: words.move(before, step.mask),
    };
  });
};
const maskOf = (input: string): number =>
  ({ up: 1, down: 2, back: 4, fwd: 8, "1": 16, "2": 32, "3": 64, "4": 128 })[
    input
  ] ?? 0;

export const shortFinger = (
  finger: FingerId | null,
  isLever: boolean,
): string => (finger ? FINGER_SHORT[nameOf(finger)] : isLever ? "Hand" : "");

/** The column a moment belongs to. Later rounds of a chain map onto the first one. */
export const cellAt = (
  cells: readonly SequenceCell[],
  execution: Execution,
  t: number,
): number => {
  const { loopStart, cycle } = execution;
  const isChain = execution.steps.some((step) => step.rep > 0);
  const place =
    isChain && t >= loopStart
      ? loopStart + ((t - loopStart) % Math.max(1, cycle))
      : t;
  return cells.findIndex(
    (cell) => place >= cell.start - 1e-6 && place < cell.end - 1e-6,
  );
};
