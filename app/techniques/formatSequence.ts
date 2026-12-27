import { ATTACK_BITS, inputsIn, type InputMask } from "@/types/input";
import { dirOfMask } from "@/engine/input/direction";
import type { Step } from "@/types/technique";

/** One step of the visual builder. */
export interface DraftStep {
  mask: InputMask;
  ideal: number;
  min: number;
  max: number;
  /** Must be held at least this long. Zero turns it off. */
  hold: number;
  isOptional: boolean;
  isJust: boolean;
}

export interface Draft {
  steps: DraftStep[];
  /** Index of the first repeated step, or null when nothing repeats. */
  loopFrom: number | null;
}

export const newStep = (mask: InputMask = 0): DraftStep => ({
  mask,
  ideal: 4,
  min: 1,
  max: 10,
  hold: 0,
  isOptional: false,
  isJust: false,
});

const LEFT_AND_RIGHT = 12;

const tokenOf = (step: DraftStep): string => {
  const hasBoth = (step.mask & LEFT_AND_RIGHT) === LEFT_AND_RIGHT;
  const dir = hasBoth ? "bf" : dirOfMask(step.mask);
  const attacks = inputsIn(step.mask & ATTACK_BITS).join("+");
  const input = attacks
    ? dir === "n"
      ? attacks
      : `${dir}${step.isJust ? ":" : "+"}${attacks}`
    : dir;
  const time =
    step.hold > 0 ? `!${step.hold}` : `@${step.ideal}(${step.min}-${step.max})`;
  return `${input}${time}${step.isOptional ? "?" : ""}`;
};

export const formatSequence = ({ steps, loopFrom }: Draft): string =>
  steps
    .map((step, index) => `${index === loopFrom ? "| " : ""}${tokenOf(step)}`)
    .join(" ");

export const toDraft = (
  opening: readonly Step[],
  loop: readonly Step[],
): Draft => ({
  steps: [...opening, ...loop].map((step) => ({
    mask: step.mask,
    ideal: step.ideal,
    min: step.min,
    max: step.max,
    hold: step.minHold ?? 0,
    isOptional: step.isOptional ?? false,
    isJust: step.isJust ?? false,
  })),
  loopFrom: loop.length ? opening.length : null,
});
