import {
  BIT,
  DIRECTION_BITS,
  isAttack,
  type InputMask,
  type RelInput,
} from "../types/input";
import type { Step } from "../types/technique";

/**
 * Notation: tokens split by commas or spaces, `|` marks where the repeated part begins.
 *   f  n  df+2     directions and attacks       bf   back and forward held together (neutral by SOCD)
 *   df:2           attack on the same frame     ?    optional step
 *   @3             ideal frames                 (1-6) allowed frames
 *   <10            motion is lost after this    !12  must be held this long
 */
export interface ParsedSequence {
  opening: Step[];
  loop: Step[];
}

export class SequenceError extends Error {}

const DIRECTIONS: Record<string, RelInput[]> = {
  n: [],
  f: ["fwd"],
  b: ["back"],
  d: ["down"],
  u: ["up"],
  df: ["down", "fwd"],
  db: ["down", "back"],
  uf: ["up", "fwd"],
  ub: ["up", "back"],
  bf: ["back", "fwd"],
};
const TOKEN =
  /^(df|db|uf|ub|bf|[nfbdu])?(?:([+:#])?([1-4](?:\+[1-4])*))?((?:@\d+|\(\d+-\d+\)|<\d+|!\d+|\?)*)$/;

const maskFor = (inputs: RelInput[]): InputMask =>
  inputs.reduce((mask, input) => mask | BIT[input], 0);

const parseToken = (raw: string): Step => {
  const token = raw
    .toLowerCase()
    .replace("d/f", "df")
    .replace("d/b", "db")
    .replace("u/f", "uf")
    .replace("u/b", "ub");
  const match = TOKEN.exec(token);
  if (!match || token === "")
    throw new SequenceError(
      `"${raw}" is not a direction or button I know. Try f, n, df+2 or b.`,
    );
  const [, dir = "n", joiner, attacks = "", extras = ""] = match;
  if (attacks && match[1] && !joiner)
    throw new SequenceError(
      `Put a + between the direction and the button in "${raw}".`,
    );
  const buttons = attacks
    .split("+")
    .filter((item): item is "1" | "2" | "3" | "4" =>
      isAttack(item as RelInput),
    );
  const mask = maskFor([...DIRECTIONS[dir], ...buttons]);

  const range = /\((\d+)-(\d+)\)/.exec(extras);
  const ideal = /@(\d+)/.exec(extras);
  const limit = /<(\d+)/.exec(extras);
  const hold = /!(\d+)/.exec(extras);
  const minHold = hold ? Number(hold[1]) : undefined;
  const idealFrames = ideal
    ? Number(ideal[1])
    : minHold
      ? minHold + 2
      : range
        ? Math.round((Number(range[1]) + Number(range[2])) / 2)
        : 3;
  const min = range ? Number(range[1]) : (minHold ?? 1);
  const max = range
    ? Number(range[2])
    : minHold
      ? minHold + 30
      : Math.max(6, idealFrames * 2);
  if (min > max)
    throw new SequenceError(
      `In "${raw}" the shortest time is longer than the longest.`,
    );
  return {
    mask,
    ideal: Math.min(max, Math.max(min, idealFrames)),
    min,
    max,
    ...(limit ? { limit: Number(limit[1]) } : {}),
    ...(minHold ? { minHold } : {}),
    ...(extras.includes("?") ? { isOptional: true } : {}),
    ...(joiner === ":" || joiner === "#" ? { isJust: true } : {}),
  };
};

const neutral = (): Step => ({ mask: 0, ideal: 3, min: 1, max: 6 });

/** Two identical taps need a release between them, so "f,f" becomes "f,n,f". */
const withReleases = (steps: Step[]): Step[] =>
  steps.flatMap((step, index) => {
    const previous = steps[index - 1];
    if (!previous || previous.mask !== step.mask) return [step];
    if (step.mask === 0)
      throw new SequenceError(
        "Two neutral steps in a row do nothing. Remove one.",
      );
    return [neutral(), step];
  });

const parsePart = (text: string): Step[] =>
  text
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(parseToken);

export const parseSequence = (text: string): ParsedSequence => {
  const parts = text.split("|");
  if (parts.length > 2)
    throw new SequenceError("Use | only once, where the repeated part begins.");
  const opening = withReleases(parsePart(parts[0]));
  const loop = parts.length === 2 ? withReleases(parsePart(parts[1])) : [];
  const all = [...opening, ...loop];
  if (all.length === 0) throw new SequenceError("Write at least one input.");
  if (all.length > 64)
    throw new SequenceError("Keep a sequence to 64 steps or fewer.");
  if (all[0].mask === 0)
    throw new SequenceError(
      "Start with a press. A sequence cannot begin with neutral.",
    );
  if (parts.length === 2 && loop.length < 2)
    throw new SequenceError("The repeated part needs at least two steps.");
  if (loop.length && loop[0].mask === loop[loop.length - 1].mask) {
    throw new SequenceError(
      "The repeated part ends with the input it starts with. Add a neutral or drop one of them.",
    );
  }
  if (
    opening.length &&
    loop.length &&
    opening[opening.length - 1].mask === loop[0].mask
  ) {
    throw new SequenceError(
      "The repeated part starts with the input just before it. Add a neutral between them.",
    );
  }
  if (all.length === 1 && !all[0].minHold && !(all[0].mask & ~DIRECTION_BITS)) {
    throw new SequenceError("A single direction needs a hold time, like d!20.");
  }
  return { opening, loop };
};

/** Every combination with the optional steps kept or dropped, longest first. */
export const expandOptional = (steps: Step[]): Step[][] => {
  const optionalCount = steps.filter((step) => step.isOptional).length;
  if (optionalCount > 4)
    throw new SequenceError("Use up to four optional steps.");
  const variants = steps.reduce<Step[][]>(
    (lists, step) =>
      step.isOptional
        ? [...lists.map((list) => [...list, step]), ...lists]
        : lists.map((list) => [...list, step]),
    [[]],
  );
  return variants
    .filter(
      (list) =>
        list.length > 0 &&
        list.every(
          (step, index) => index === 0 || step.mask !== list[index - 1].mask,
        ),
    )
    .sort((a, b) => b.length - a.length);
};
