import {
  DIRECTION_BITS,
  inputsIn,
  isAttack,
  type InputMask,
  type RelInput,
} from "@/types/input";
import type { Mistake, RepResult, Segment } from "@/types/result";
import type { Route } from "@/types/technique";
import type { LabSetup } from "@/controllers/setup";
import { controlName } from "@/controllers/setup";
import { arrowOf, dirOfMask } from "@/engine/input/direction";
import { controlOfInput } from "@/engine/execution/execution";
import { fingerName } from "@/engine/hands/fingerAssignment";
import type { FingerId } from "@/engine/hands/rig";

export interface FingerAdvice {
  what: string;
  fix: string;
}

const WORDS = [
  "no",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
];
export const countOf = (count: number, noun: string): string => {
  const size = Math.abs(Math.round(count));
  return `${WORDS[size] ?? size} ${noun}${size === 1 ? "" : "s"}`;
};
const listOf = (items: string[]): string =>
  items.length < 2
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
const start = (text: string): string =>
  text.charAt(0).toUpperCase() + text.slice(1);

/** Words for one player: which finger, which button, on the controller that is really in use. */
export class FingerWords {
  readonly setup: LabSetup;

  constructor(setup: LabSetup) {
    this.setup = setup;
  }

  /** Directions that all come from one thumb or one hand, as on a pad or a stick. */
  get hasMover(): boolean {
    return this.setup.device.mover !== null;
  }
  private get isLever(): boolean {
    return this.setup.device.lever !== undefined;
  }
  isRolled(input: RelInput): boolean {
    return this.hasMover && !isAttack(input);
  }

  arrow(mask: InputMask): string {
    const dir = dirOfMask(mask & DIRECTION_BITS);
    return dir === "n" ? "the middle" : arrowOf(dir, this.setup.side === "p2");
  }

  button(input: RelInput): string {
    if (this.isRolled(input))
      return this.arrow({ up: 1, down: 2, back: 4, fwd: 8 }[input as "up"]);
    const id = controlOfInput(this.setup, input);
    return id
      ? controlName(this.setup.device.controls.find((item) => item.id === id))
      : input;
  }

  fingerOf(input: RelInput): FingerId | null {
    const id = controlOfInput(this.setup, input);
    return id ? (this.setup.fingers[id] ?? null) : null;
  }

  /** "your index finger". The hand is only named when both hands have a part in it. */
  finger(input: RelInput, hasSide = isAttack(input)): string {
    if (this.isRolled(input))
      return this.isLever ? "your lever hand" : "your thumb";
    const finger = this.fingerOf(input);
    return finger ? `your ${fingerName(finger, hasSide)}` : "your finger";
  }

  /** What to do to get from one held state to the next, finger by finger. */
  move(from: InputMask, to: InputMask): string {
    const parts: string[] = [];
    if (this.hasMover && (from & DIRECTION_BITS) !== (to & DIRECTION_BITS)) {
      const target = this.arrow(to);
      if (target === "the middle")
        parts.push(
          this.isLever
            ? "let the lever come back to the middle"
            : "lift your thumb so nothing is pressed",
        );
      else if (!(from & DIRECTION_BITS))
        parts.push(
          this.isLever
            ? `push the lever to ${target}`
            : `press ${target} with your thumb`,
        );
      else
        parts.push(
          this.isLever
            ? `move the lever to ${target}`
            : `roll your thumb to ${target}`,
        );
    }
    const released = inputsIn(from & ~to).filter(
      (input) => !this.isRolled(input),
    );
    const pressed = inputsIn(to & ~from).filter(
      (input) => !this.isRolled(input),
    );
    const kept = inputsIn(from & to).filter((input) => !this.isRolled(input));
    const isSide = pressed.some(isAttack);
    if (released.length)
      parts.push(
        `lift ${listOf(released.map((input) => `${this.finger(input)} off ${this.button(input)}`))}`,
      );
    if (pressed.length)
      parts.push(
        `press ${listOf(pressed.map((input) => `${this.button(input)} with ${this.finger(input, isSide)}`))}${pressed.length + (this.hasMover && to & DIRECTION_BITS && from !== to ? 1 : 0) > 1 ? " on the same frame" : ""}`,
      );
    if (!parts.length)
      return kept.length
        ? `Hold ${listOf(kept.map((input) => this.button(input)))}.`
        : "Rest. No finger presses anything.";
    const keep = kept.length
      ? ` Keep ${listOf(kept.map((input) => `${this.finger(input)} on ${this.button(input)}`))}.`
      : "";
    return `${start(parts.join(", then "))}.${keep}`;
  }
}

type Tell = (mistake: Mistake, words: FingerWords) => FingerAdvice | null;

const rolled = (mistake: Mistake, words: FingerWords): FingerAdvice => {
  const subject = words.setup.device.lever ? "The lever" : "Your thumb";
  const wanted =
    mistake.expectedMask & DIRECTION_BITS
      ? `${words.arrow(mistake.expectedMask)} was needed`
      : "it had to let go first";
  return {
    what: `${subject} was at ${words.arrow(mistake.heldAfter)}, but ${wanted}.`,
    fix: words.move(mistake.heldBefore, mistake.expectedMask),
  };
};

const late = (mistake: Mistake, words: FingerWords): FingerAdvice | null => {
  const { input, deltaFrames } = mistake;
  if (!input || deltaFrames === undefined || deltaFrames === 0) return null;
  const isLate = deltaFrames > 0;
  const direction = words.button("fwd");
  return {
    what: `${start(words.finger(input))} pressed ${words.button(input)} ${countOf(deltaFrames, "frame")} ${isLate ? "late" : "early"}.`,
    fix: isLate
      ? `Start moving ${words.finger(input)} a little sooner, so ${words.button(input)} and ${direction} go down together.`
      : `Wait with ${words.finger(input)} until ${words.finger("fwd")} reaches ${direction}.`,
  };
};

const TELLS: Partial<Record<Mistake["code"], Tell>> = {
  overlap: (m, w) => {
    if (w.hasMover || !m.input || !m.expectedRelease.length) return null;
    const [stuck] = m.expectedRelease;
    return {
      what: `${start(w.finger(m.input))} pressed ${w.button(m.input)} before ${w.finger(stuck)} released ${w.button(stuck)}.`,
      fix: `Release ${w.finger(stuck)} first, then ${m.expectedMask & DIRECTION_BITS ? "press" : "tap"} ${w.button(m.input)} with ${w.finger(m.input)}.`,
    };
  },
  releasedAnchor: (_, w) =>
    w.hasMover
      ? null
      : {
          what: `${start(w.finger("back"))} let go of ${w.button("back")}, so the chain ended.`,
          fix: `Keep ${w.finger("back")} anchored on ${w.button("back")} until you finish the chain.`,
        },
  releasedEarly: (m, w) =>
    w.hasMover || !m.input
      ? null
      : {
          what: `${start(w.finger(m.input))} left ${w.button(m.input)} too soon.`,
          fix: w.move(m.heldBefore, m.expectedMask),
        },
  wrongStart: (m, w) =>
    w.hasMover || !m.input
      ? null
      : {
          what: `${start(w.finger(m.input))} pressed ${w.button(m.input)} first.`,
          fix: `Lift every finger, then ${w.move(0, m.expectedMask).charAt(0).toLowerCase()}${w.move(0, m.expectedMask).slice(1)}`,
        },
  extraKey: (m, w) =>
    w.hasMover || !m.input
      ? null
      : {
          what: `${start(w.finger(m.input))} pressed ${w.button(m.input)}, which is not part of this step.`,
          fix: w.move(m.heldBefore, m.expectedMask),
        },
  wrongAttack: (m, w) =>
    m.input
      ? {
          what: `${start(w.finger(m.input))} pressed ${w.button(m.input)}. That is another button.`,
          fix: w.move(m.heldBefore, m.expectedMask),
        }
      : null,
  attackLate: late,
  attackEarly: (m, w) =>
    late(m, w) ??
    (m.input
      ? {
          what: `${start(w.finger(m.input))} pressed ${w.button(m.input)} before the direction was there.`,
          fix: `Finish the direction first. ${w.button(m.input)} goes down together with ${w.button("fwd")}.`,
        }
      : null),
  attackHeld: (m, w) => ({
    what: `${start(w.finger(m.input ?? "2"))} was still holding ${w.button(m.input ?? "2")}.`,
    fix: `Lift ${w.finger(m.input ?? "2")} between two attempts.`,
  }),
  missingDiagonal: (_, w) => ({
    what: "You released down before creating down-forward.",
    fix: w.hasMover
      ? w.move(2, 10)
      : `Keep ${w.finger("down")} on ${w.button("down")} while ${w.finger("fwd")} presses ${w.button("fwd")}.`,
  }),
  missingNeutral: (_, w) => ({
    what: "There was no moment without a direction.",
    fix: w.hasMover
      ? w.move(8, 0)
      : `Lift ${w.finger("fwd")} off ${w.button("fwd")} completely before the next press.`,
  }),
  holdTooShort: (m, w) => {
    const mask = m.segmentMask ?? m.heldBefore;
    const [input] = inputsIn(mask);
    return input
      ? {
          what: `${start(w.finger(input))} did not stay on ${w.button(input)} long enough.`,
          fix: `Hold ${w.button(input)} until the move is done.`,
        }
      : null;
  },
  timingLate: (m, w) => timing(m, w, true),
  timingEarly: (m, w) => timing(m, w, false),
  tooSlow: (m, w) => timing(m, w, true),
};

const timing = (
  m: Mistake,
  w: FingerWords,
  isLong: boolean,
): FingerAdvice | null => {
  if (m.segmentMask === undefined || !m.deltaFrames) return null;
  const inputs = inputsIn(m.segmentMask);
  const count = countOf(m.deltaFrames, "frame");
  if (!inputs.length)
    return {
      what: `Your hands were off for ${count} too ${isLong ? "long" : "little"}.`,
      fix: isLong
        ? "Start the next press sooner."
        : "Leave a clear gap before the next press.",
    };
  const input = inputs[inputs.length - 1];
  return {
    what: `${start(w.finger(input))} stayed on ${listOf(inputs.map((item) => w.button(item)))} ${count} too ${isLong ? "long" : "short"}.`,
    fix: isLong
      ? `Tap ${w.button(input)} faster and get off it.`
      : `Give ${w.button(input)} a little more time.`,
  };
};

/** The mistake in terms of fingers and buttons. The order of keys comes from the recognition, the fingers from the settings. */
export const explainWithFingers = (
  mistake: Mistake,
  setup: LabSetup,
): FingerAdvice => {
  const words = new FingerWords(setup);
  const told = TELLS[mistake.code]?.(mistake, words);
  if (told) return told;
  if (words.hasMover) return rolled(mistake, words);
  return {
    what: mistake.input
      ? `${start(words.finger(mistake.input))} was on ${words.button(mistake.input)} at the wrong moment.`
      : "The order was not right.",
    fix: words.move(mistake.heldBefore, mistake.expectedMask),
  };
};

export interface FrameNote {
  mask: InputMask;
  name: string;
  frames: number;
  best: number;
  extra: number;
}

/** Every part of an electric against the shortest verified route, frame by frame. */
export const extraFrames = (
  result: RepResult,
  route: Route,
  setup: LabSetup,
): FrameNote[] => {
  const words = new FingerWords(setup);
  const names: Record<string, string> = {
    f: "Forward",
    n: "Neutral",
    d: "Down",
    df: "Down-forward",
    b: "Back",
    u: "Up",
    db: "Down-back",
    uf: "Up-forward",
    ub: "Up-back",
  };
  return result.segments.slice(0, -1).map((segment: Segment, index) => {
    const best = route.opening[index]?.min ?? segment.min;
    return {
      mask: segment.mask,
      name: names[dirOfMask(segment.mask)] ?? words.arrow(segment.mask),
      frames: segment.frames,
      best,
      extra: Math.max(0, segment.frames - best),
    };
  });
};
