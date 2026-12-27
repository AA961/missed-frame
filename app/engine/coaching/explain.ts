import {
  ATTACK_BITS,
  DIRECTION_BITS,
  inputsIn,
  isAttack,
  type InputMask,
  type RelInput,
  type Side,
} from "@/types/input";
import type { Mover } from "@/types/device";
import type { Technique } from "@/types/technique";
import type { Mistake, MistakeCode, RepResult, Segment } from "@/types/result";
import { arrowOf, DIR_NAMES, dirOfMask } from "@/engine/input/direction";
import { keyFor, type Bindings } from "@/engine/input/bindings";
import { FRAME_MS, TIMING } from "@/engine/timing/constants";

export interface CoachContext {
  bindings: Bindings;
  side: Side;
  technique?: Technique;
  /** Set on a d-pad, a stick or a lever, where one thumb or hand gives every direction. */
  mover?: Mover | null;
}

export interface Advice {
  /** Two to four words for the arena. */
  title: string;
  what: string;
  fix: string;
}

export const MISTAKE_NAMES: Record<MistakeCode, string> = {
  wrongStart: "Wrong first key",
  releasedAnchor: "Let go of back",
  releasedEarly: "Released too early",
  overlap: "Keys overlapped",
  extraKey: "Wrong key",
  wrongAttack: "Wrong attack button",
  attackEarly: "Punch too early",
  attackLate: "Punch too late",
  attackHeld: "Punch already held",
  holdTooShort: "Held too short",
  missingDiagonal: "No diagonal",
  missingNeutral: "No neutral",
  snapTap: "Snap tap released back",
  tooSlow: "Too slow for the game",
  timingEarly: "Moved on too early",
  timingLate: "Held too long",
  slowMotion: "Extra frames in the motion",
  wrongAnswer: "Wrong answer",
  noAnswer: "No answer in time",
  guardLate: "Guard too late",
  noDash: "No dash before the block",
};

export const plural = (count: number, noun: string): string =>
  `${count} ${noun}${count === 1 ? "" : "s"}`;
export const listOf = (items: string[]): string =>
  items.length < 2
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
const arrowFor = (mask: InputMask, { side }: CoachContext): string =>
  arrowOf(dirOfMask(mask), side === "p2");
export const keysOf = (mask: InputMask, context: CoachContext): string => {
  const hasArrow = context.mover && mask & DIRECTION_BITS;
  const names = inputsIn(hasArrow ? mask & ATTACK_BITS : mask).map((input) =>
    keyFor(context.bindings, input, context.side),
  );
  return listOf(hasArrow ? [arrowFor(mask, context), ...names] : names);
};

const attackName: Partial<Record<RelInput, string>> = {
  "1": "Left Punch",
  "2": "Right Punch",
  "3": "Left Kick",
  "4": "Right Kick",
};

const ROLLS: Record<
  Mover,
  { roll: string; press: string; release: (from: string) => string }
> = {
  thumb: {
    roll: "Roll to",
    press: "Press",
    release: (from) => `Let go of ${from}`,
  },
  lever: {
    roll: "Move to",
    press: "Push to",
    release: () => "Let the lever go to the middle",
  },
};
/** The same for one thumb or one hand. It never keeps one direction while it gives another, it only travels. */
const describeRoll = (
  from: InputMask,
  to: InputMask,
  context: CoachContext,
  mover: Mover,
): string => {
  const words = ROLLS[mover];
  const [before, after] = [from & DIRECTION_BITS, to & DIRECTION_BITS];
  const pressed = keysOf(to & ~from & ATTACK_BITS, context);
  const released = keysOf(from & ~to & ATTACK_BITS, context);
  const parts = [released && `Let go of ${released}`];
  if (before !== after)
    parts.push(
      !after
        ? words.release(arrowFor(before, context))
        : `${before ? words.roll : words.press} ${arrowFor(after, context)}`,
    );
  if (pressed)
    parts.push(
      before !== after && after
        ? `press ${pressed} together`
        : `Press ${pressed}`,
    );
  const all = parts.filter(Boolean) as string[];
  if (!all.length)
    return to ? `Hold ${keysOf(to, context)}` : "Let go of everything";
  return all
    .map((part, index) =>
      index ? part.charAt(0).toLowerCase() + part.slice(1) : part,
    )
    .join(pressed && before !== after && after ? " and " : ", then ");
};

/** "Keep A held. Let go of S." for the way from one held state to the next. */
export const describeMove = (
  from: InputMask,
  to: InputMask,
  context: CoachContext,
): string => {
  if (context.mover) return describeRoll(from, to, context, context.mover);
  const release = keysOf(from & ~to, context);
  const press = keysOf(to & ~from, context);
  const keep = keysOf(from & to, context);
  const isTogether = inputsIn(to & ~from).length > 1;
  const parts = [
    release && `Let go of ${release}`,
    press && (isTogether ? `Press ${press} together` : `Press ${press}`),
  ].filter(Boolean);
  const action = parts.join(", then ").replace(", then Press", ", then press");
  if (!action) return keep ? `Hold ${keep}` : "Let go of every key";
  return keep ? `${action}. Keep ${keep} held` : action;
};

const stateName = (mask: InputMask, context: CoachContext): string =>
  mask === 0
    ? "neutral"
    : `${DIR_NAMES[dirOfMask(mask)]} (${keysOf(mask, context)})`;

const frames = (count: number, ms?: number): string => {
  const size = Math.abs(count);
  return `${plural(size, "frame")} (about ${Math.round(Math.abs(ms ?? size * FRAME_MS))} ms)`;
};

type Explain = (mistake: Mistake, context: CoachContext) => Advice;

const EXPLANATIONS: Record<MistakeCode, Explain> = {
  wrongStart: (m, c) => ({
    title: "Wrong first key",
    what: `You pressed ${m.input ? keyFor(c.bindings, m.input, c.side) : "another key"}, but this starts with ${keysOf(m.expectedMask, c)}.`,
    fix: `Let go of everything, then press ${keysOf(m.expectedMask, c)}. A chain that has ended needs its opening again.`,
  }),
  releasedAnchor: (_, c) => ({
    title: `You let go of ${keyFor(c.bindings, "back", c.side)}`,
    what: `You released ${keyFor(c.bindings, "back", c.side)}, so the chain ended.`,
    fix: `Double tap ${keyFor(c.bindings, "back", c.side)} to start again, and keep the second press held while you alternate ${keyFor(c.bindings, "down", c.side)} and ${keyFor(c.bindings, "fwd", c.side)}.`,
  }),
  releasedEarly: (m, c) => ({
    title: `${m.input ? keyFor(c.bindings, m.input, c.side) : "Key"} released early`,
    what: `You let go of ${m.input ? keyFor(c.bindings, m.input, c.side) : "a key"} too soon. The input became ${stateName(m.heldAfter, c)} instead of ${stateName(m.expectedMask, c)}.`,
    fix: `${describeMove(m.heldBefore, m.expectedMask, c)}.`,
  }),
  overlap: (m, c) => ({
    title: "Keys overlapped",
    what: `You pressed ${m.input ? keyFor(c.bindings, m.input, c.side) : "the next key"} before releasing ${listOf(m.expectedRelease.map((input) => keyFor(c.bindings, input, c.side)))}. That made ${DIR_NAMES[m.actualDir]} when it should have been ${DIR_NAMES[m.expectedDir]}.`,
    fix: `Release ${listOf(m.expectedRelease.map((input) => keyFor(c.bindings, input, c.side)))} completely first${m.expectedMask ? `, with ${keysOf(m.expectedMask, c)} still held` : ""}. Then press ${m.input ? keyFor(c.bindings, m.input, c.side) : "the next key"}.`,
  }),
  extraKey: (m, c) => ({
    title: "Wrong key",
    what: `You pressed ${m.input ? keyFor(c.bindings, m.input, c.side) : "a key"}. The next input is ${stateName(m.expectedMask, c)}.`,
    fix: `${describeMove(m.heldBefore, m.expectedMask, c)}.`,
  }),
  wrongAttack: (m, c) => ({
    title: "Wrong button",
    what: `You pressed ${m.input ? `${keyFor(c.bindings, m.input, c.side)} (${attackName[m.input] ?? m.input})` : "another button"}.`,
    fix: `Here you need ${stateName(m.expectedMask, c)}.`,
  }),
  attackEarly: (m, c) => {
    const button = m.input ? keyFor(c.bindings, m.input, c.side) : "the punch";
    const name = m.input ? (attackName[m.input] ?? "The attack") : "The attack";
    if (m.deltaFrames === undefined) {
      return {
        title: "Punch too early",
        what: `${name} (${button}) came before the diagonal was there.`,
        fix: `Finish the motion first. ${button} goes in together with ${keyFor(c.bindings, "fwd", c.side)}.`,
      };
    }
    return {
      title: `${plural(-m.deltaFrames, "frame")} early`,
      what: `${name} was ${plural(-m.deltaFrames, "frame")} before down-forward.`,
      fix: `Delay ${button} by about ${Math.max(1, Math.round(Math.abs(m.deltaMs ?? 0)))} ms, or bring ${keyFor(c.bindings, "fwd", c.side)} forward to meet it.`,
    };
  },
  attackLate: (m, c) => {
    const button = m.input ? keyFor(c.bindings, m.input, c.side) : "the punch";
    const delta = m.deltaFrames ?? 0;
    const isTooLate = delta >= TIMING.crouchDashFrames;
    return {
      title: `${plural(delta, "frame")} late`,
      what: isTooLate
        ? `The punch came ${plural(delta, "frame")} after down-forward. The crouch dash was already over.`
        : `${m.input ? attackName[m.input] : "The attack"} was ${plural(delta, "frame")} after down-forward, so the normal version came out.`,
      fix: `Press ${button} about ${Math.round(m.deltaMs ?? delta * FRAME_MS)} ms earlier, together with ${keyFor(c.bindings, "fwd", c.side)}.`,
    };
  },
  attackHeld: (_, c) => ({
    title: "Punch already held",
    what: "The punch was held from before, so it does not count as a new press.",
    fix: `Let go of ${keyFor(c.bindings, "2", c.side)} between attempts.`,
  }),
  holdTooShort: (m, c) => ({
    title: "Hold it longer",
    what: `You let go of ${keysOf(m.segmentMask ?? m.heldBefore, c)}${m.deltaFrames ? ` ${plural(Math.abs(m.deltaFrames), "frame")} too soon` : " too soon"}.`,
    fix: `Keep ${keysOf(m.segmentMask ?? m.heldBefore, c)} held until the move is done.`,
  }),
  missingDiagonal: (_, c) => ({
    title: "No diagonal",
    what: `You released ${keyFor(c.bindings, "down", c.side)} before pressing ${keyFor(c.bindings, "fwd", c.side)}, so there was no down-forward.`,
    fix: `Hold ${keyFor(c.bindings, "down", c.side)} and add ${keyFor(c.bindings, "fwd", c.side)} while it is still down.`,
  }),
  missingNeutral: (_, c) => ({
    title: "No neutral",
    what: "There was no neutral between the two directions.",
    fix: `Let go of ${keyFor(c.bindings, "fwd", c.side)} fully before the next key.`,
  }),
  snapTap: (_, c) => ({
    title: "Snap tap let go of back",
    what: `Your keyboard released ${keyFor(c.bindings, "back", c.side)} by itself when you pressed ${keyFor(c.bindings, "fwd", c.side)}. That is a snap tap or rappy snappy setting.`,
    fix: 'Turn that setting off for this method, or choose the method "Release back".',
  }),
  tooSlow: (m, c) => ({
    title: "Too slow for the game",
    what: `You stayed on ${stateName(m.segmentMask ?? m.heldBefore, c)} for ${frames(m.deltaFrames ?? 0)} more than the motion allows.`,
    fix: "Move on sooner, or lower the speed until the motion flows.",
  }),
  timingEarly: (m, c) => ({
    title: `${plural(Math.abs(m.deltaFrames ?? 0), "frame")} too early`,
    what: `You left ${stateName(m.segmentMask ?? 0, c)} ${frames(m.deltaFrames ?? 0, m.deltaMs)} too early.`,
    fix: isTravel(m)
      ? "Let the backdash travel farther before you cancel it."
      : `Stay on ${stateName(m.segmentMask ?? 0, c)} a touch longer.`,
  }),
  timingLate: (m, c) => ({
    title: `${plural(Math.abs(m.deltaFrames ?? 0), "frame")} too late`,
    what: `You held ${stateName(m.segmentMask ?? 0, c)} ${frames(m.deltaFrames ?? 0, m.deltaMs)} too long.`,
    fix: isTravel(m)
      ? "The backdash is slowing down by then. Cancel it sooner."
      : `Make ${stateName(m.segmentMask ?? 0, c)} a quicker tap.`,
  }),
  slowMotion: (m, c) => ({
    title: "Electric, not perfect",
    what: `The punch was on time, but the motion had ${plural(m.deltaFrames ?? 0, "extra frame")}. The longest part was ${stateName(m.segmentMask ?? 0, c)}.`,
    fix: `Shorten ${stateName(m.segmentMask ?? 0, c)} to a single frame.`,
  }),
  wrongAnswer: (_, c) => ({
    title: "Wrong answer",
    what: "That was not the right response.",
    fix: c.technique?.tips[0] ?? "Watch the wind-up first.",
  }),
  noAnswer: () => ({
    title: "Too late",
    what: "There was no answer inside the window.",
    fix: "Raise the time you get in the drill settings, then bring it down again.",
  }),
  guardLate: (_, c) => ({
    title: "Guard too late",
    what: "You were not holding back when the attack connected.",
    fix: `Get back to ${keyFor(c.bindings, "back", c.side)} as soon as the dash has started.`,
  }),
  noDash: (_, c) => ({
    title: "No dash",
    what: "You blocked, but you did not dash in first.",
    fix: `Double tap ${keyFor(c.bindings, "fwd", c.side)}, then hold ${keyFor(c.bindings, "back", c.side)}.`,
  }),
};

const isTravel = (mistake: Mistake): boolean => mistake.segmentMask === 4;

const ROLLED: readonly MistakeCode[] = [
  "releasedEarly",
  "overlap",
  "extraKey",
  "missingDiagonal",
  "missingNeutral",
];
/** A wrong direction from one thumb or hand: where it was, and where it has to go. */
const explainRoll = (
  mistake: Mistake,
  context: CoachContext,
): Advice | null => {
  const { mover } = context;
  if (
    !mover ||
    !ROLLED.includes(mistake.code) ||
    !mistake.input ||
    isAttack(mistake.input)
  )
    return null;
  const { heldBefore, heldAfter, expectedMask } = mistake;
  const subject = mover === "lever" ? "The lever" : "Your thumb";
  const [was, wanted] = [
    heldAfter & DIRECTION_BITS,
    expectedMask & DIRECTION_BITS,
  ];
  if (!wanted)
    return {
      title: "Let go first",
      what: `${subject} went to ${arrowFor(was, context)} without letting go in between.`,
      fix: `${describeRoll(heldBefore, expectedMask, context, mover)} for a moment. Then press again.`,
    };
  if (!was)
    return {
      title: "Let go too soon",
      what: `${subject} was off before it reached ${arrowFor(wanted, context)}.`,
      fix: `${describeRoll(heldBefore, expectedMask, context, mover)}.`,
    };
  return {
    title: `${arrowFor(wanted, context)} was next`,
    what: `${subject} went to ${arrowFor(was, context)}. The next one is ${stateName(expectedMask, context)}.`,
    fix: `${describeRoll(heldBefore, expectedMask, context, mover)}.`,
  };
};

export const explain = (mistake: Mistake, context: CoachContext): Advice =>
  explainRoll(mistake, context) ?? EXPLANATIONS[mistake.code](mistake, context);

/** A short remark on a rep that counted. */
export const praise = (result: RepResult, context: CoachContext): Advice => {
  const small = result.segments.reduce<Segment | null>(
    (worst, item) =>
      item.off !== 0 && Math.abs(item.off) > Math.abs(worst?.off ?? 0)
        ? item
        : worst,
    null,
  );
  const { electric } = result;
  if (result.verdict === "perfectElectric" && electric)
    return {
      title: "Perfect Electric",
      what: `i${electric.startup}, with no wasted frame.`,
      fix: `Route: ${electric.route}.`,
    };
  if (result.verdict === "electric" && electric) {
    const extra = electric.motionFrames - electric.bestMotionFrames;
    return {
      title: context.technique?.electric?.electricName ?? "Electric",
      what: "Electric timing achieved: both inputs on the same frame.",
      fix:
        extra > 0
          ? `The motion took ${plural(extra, "frame")} more than the fastest one.`
          : "The motion was as fast as it gets.",
    };
  }
  if (result.verdict === "wgf" && electric)
    return {
      title: "Wind God Fist",
      what: `Punch ${plural(electric.sync, "frame")} after down-forward.`,
      fix: "On the same frame it would have been an electric.",
    };
  if (result.verdict === "correct" && electric && electric.sync !== 0) {
    return {
      title: "Correct motion",
      what: `Measured in private: the punch was ${plural(Math.abs(electric.sync), "frame")} ${electric.sync > 0 ? "late" : "early"}.`,
      fix: "Turn timing checks on when the motion feels easy.",
    };
  }
  if (result.skippedMask !== undefined && result.verdict === "correct") {
    return {
      title: "Correct order",
      what: `${stateName(result.skippedMask, context)} was shorter than one game frame. The game may miss it.`,
      fix: "Give that part a tiny bit more time.",
    };
  }
  if (result.overlapMs)
    return {
      title: "Correct",
      what: `Two keys overlapped for ${Math.round(result.overlapMs)} ms. It was let through.`,
      fix: "Separate them a little more.",
    };
  if (result.verdict === "good" && small)
    return {
      title: "Good",
      what: `${stateName(small.mask, context)} was ${plural(Math.abs(small.off), "frame")} ${small.off < 0 ? "short" : "long"}.`,
      fix: "Close enough to count.",
    };
  if (result.verdict === "perfect")
    return {
      title: "Perfect",
      what: "Every part was inside its target.",
      fix: "Keep that rhythm.",
    };
  return { title: "Correct", what: "Right keys in the right order.", fix: "" };
};
