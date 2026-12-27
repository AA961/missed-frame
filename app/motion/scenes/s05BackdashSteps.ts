import type { RelInput } from "@/types/input";
import { C } from "../data/colours";
import { BACKDASH_CYCLE, take } from "../data/fixtures";
import { paragraph, text } from "../kit/draw";
import { inputCues, rateTag } from "../kit/lane";
import {
  controlTag,
  statement,
  full,
  fighterPicture,
  person,
  sideOn,
} from "../kit/panels";
import { bandTitle, practicePicture } from "../kit/practice";
import { counters, keyCards, pressLane, type KeyCard } from "../kit/press";
import type { MotionScene, Stage } from "../engine/scene";
import type { Cue } from "../engine/sound";
import { TimeMap, easeOut, span, window } from "../engine/time";
import { backdashTiles } from "./s03BackdashWhy";

const LOOP_AT = 400;
const LAST_AT = 756;
const LENGTH = 840;

/** First one round, step by step. Then the same chain goes on, faster and faster. */
const map = new TimeMap([
  [0, 7],
  [96, 15.4],
  [156, 25.2],
  [276, 33],
  [LOOP_AT, 43],
  [LOOP_AT + 104, 95],
  [LOOP_AT + 200, 167],
  [LAST_AT, 323],
  [LENGTH, 407],
]);
const STEPS: readonly {
  from: number;
  to: number;
  text: string;
  note: string;
  input: RelInput;
  label: string;
}[] = [
  {
    from: 8,
    to: 12,
    text: "Tap A.",
    note: "A short tap back.",
    input: "back",
    label: "Tap",
  },
  {
    from: 12,
    to: 15,
    text: "Let go.",
    note: "The app calls this N, for neutral.",
    input: "back",
    label: "Lift",
  },
  {
    from: 15,
    to: 26,
    text: "Hold A.",
    note: "Zaid dashes back. A stays down from here on.",
    input: "back",
    label: "Keep",
  },
  {
    from: 26,
    to: 28,
    text: "Tap S.",
    note: "Down-back cancels the backdash.",
    input: "down",
    label: "Tap",
  },
  {
    from: 28,
    to: 30,
    text: "Let go of S.",
    note: "Only A is held again.",
    input: "down",
    label: "Lift",
  },
  {
    from: 30,
    to: 32,
    text: "Tap D.",
    note: "A and D together read as neutral.",
    input: "fwd",
    label: "Tap",
  },
  {
    from: 32,
    to: 44,
    text: "Let go of D.",
    note: "A is still held, so the next backdash starts.",
    input: "fwd",
    label: "Lift",
  },
];
const SPEEDS = [
  { at: LOOP_AT, name: "Now without a stop." },
  { at: LOOP_AT + 104, name: "A little faster." },
  { at: LOOP_AT + 200, name: "Full speed." },
] as const;

/** What the three keys say at a moment of the chain. */
export const cardsAt = (
  t: number,
  mask: { isBack: boolean; isDown: boolean; isForward: boolean },
): KeyCard[] => [
  {
    key: "A",
    corner: "b",
    word: mask.isBack ? (t >= 15 ? "Keep" : "Tap") : "Back",
    state: mask.isBack ? "on" : "idle",
  },
  {
    key: "S",
    corner: "d",
    word: mask.isDown ? "Tap" : "Down",
    state: mask.isDown ? "on" : "idle",
  },
  {
    key: "D",
    corner: "f",
    word: mask.isForward ? "Tap" : "Forward",
    state: mask.isForward ? "on" : "idle",
  },
];
/** Clean rounds so far. Each one ends when back is held alone again. */
export const roundsAt = (t: number): number =>
  t < 32 ? 0 : Math.floor((t - 32) / BACKDASH_CYCLE) + 1;

const heldAt = (
  take_: ReturnType<typeof take>,
  t: number,
): { isBack: boolean; isDown: boolean; isForward: boolean } => {
  const has = (input: RelInput): boolean =>
    take_.bars.some(
      (bar) => bar.input === input && t >= bar.from && t < bar.to,
    );
  return { isBack: has("back"), isDown: has("down"), isForward: has("fwd") };
};
const lesson = (stage: Stage, frame: number): void => {
  const { c, format } = stage;
  const sample = take("backdashLong");
  const t = map.at(frame);
  const isLoop = frame >= LOOP_AT;
  const index = STEPS.findLastIndex((step) => t >= step.from);
  const step = STEPS[Math.max(0, index)];
  const isShort = step.to - step.from < 5;
  const tags = isLoop
    ? controlTag(sample, "back", "Keep", C.turquoise)
    : index < 0
      ? []
      : [
          ...(t >= 26 ? controlTag(sample, "back", "Keep", C.turquoise) : []),
          ...controlTag(
            sample,
            step.input,
            step.label,
            step.label === "Lift" ? C.release : C.turquoise,
          ),
        ];
  const { fighter, lane, words, keys, tile } = practicePicture(stage, {
    take: sample,
    t,
    tags,
    zoom: format === "square" ? 1.02 : 0.95,
  });
  backdashTiles(
    stage,
    fighter.x + fighter.w / 2,
    fighter.y + fighter.h - tile * 1.42 - 14,
    tile,
    t,
  );
  // The lane opens up when the speed goes up, so the rhythm can be seen.
  const frames = 36 + 40 * easeOut(span(frame, LOOP_AT - 10, LOOP_AT + 60));
  pressLane(
    c,
    { ...lane, y: lane.y + 14, h: lane.h - 28 },
    [{ name: "Press", take: sample }],
    { now: t, frames: format === "wide" ? frames : frames * 0.66 },
  );
  counters(
    c,
    fighter.x + fighter.w - 20,
    format === "tall" ? 160 : 20,
    format === "wide" ? 52 : 46,
    [
      { value: String(roundsAt(t)), name: "In a row", isOn: roundsAt(t) > 0 },
      {
        value: `${Math.max(0, -sample.view(t).x).toFixed(1)} m`,
        name: "Distance",
      },
    ],
    easeOut(span(frame, LOOP_AT, LOOP_AT + 14)),
  );
  rateTag(
    c,
    stage.W - 24,
    format === "tall" ? 770 : 42,
    map.rateAt(frame),
    format === "square" ? 24 : 30,
    "right",
  );
  const cards = cardsAt(t, heldAt(sample, t));
  keyCards(
    c,
    keys.x,
    format === "wide" ? keys.y : keys.y,
    keys.size,
    cards,
    format === "wide" ? 1 : 0,
  );
  const small = words.size * 0.52;
  if (!isLoop && index >= 0) {
    const from = map.outputOf(step.from)!;
    const to = index + 1 < STEPS.length ? map.outputOf(step.to)! : LOOP_AT;
    bandTitle(stage, [`${index + 1}. ${step.text}`], frame, from, to + 10);
    paragraph(c, step.note, words.x, words.y + small * 1.5, words.w, {
      size: small,
      color: C.muted,
      alpha: window(frame, from + (isShort ? 2 : 6), to + 4, 8, 6),
    });
  }
  if (isLoop) {
    const at = SPEEDS.findLastIndex((item) => frame >= item.at);
    const speed = SPEEDS[at];
    bandTitle(
      stage,
      [speed.name],
      frame,
      speed.at + 2,
      (SPEEDS[at + 1]?.at ?? LAST_AT) + 10,
    );
    text(c, "Keep A held. Alternate S and D.", words.x, words.y + small * 1.5, {
      size: small * 1.05,
      weight: 600,
      color: C.turquoise,
      alpha: easeOut(span(frame, LOOP_AT + 8, LOOP_AT + 22)),
    });
  }
};

export const backdashSteps: MotionScene = {
  id: "backdash-steps",
  title: "Korean backdash, step by step",
  length: LENGTH,
  draw: (frame, stage) => {
    if (frame < LAST_AT + 12) lesson(stage, frame);
    if (frame < LAST_AT) return;
    const { c, W, H, format } = stage;
    const isWide = format === "wide";
    const t = map.at(frame);
    const sample = take("backdashLong");
    c.save();
    c.globalAlpha = easeOut(span(frame, LAST_AT, LAST_AT + 12));
    fighterPicture(stage, full(stage), {
      camera: sideOn(
        sample.view(t).x,
        isWide ? 2.95 : format === "tall" ? 4.6 : 3.2,
        { middle: isWide ? 1.16 : format === "tall" ? 1.4 : 1.12 },
      ),
      people: [person("zaid", sample, t)],
      shade: 1,
    });
    backdashTiles(
      stage,
      W / 2,
      isWide ? H - 172 : format === "tall" ? H - 470 : H - 176,
      isWide ? 104 : 112,
      t,
    );
    c.restore();
    statement(
      stage,
      format === "tall"
        ? ["Hold.", "Tap.", { t: "Repeat.", color: C.turquoise }]
        : ["Hold. Tap. Repeat."],
      frame,
      LAST_AT + 6,
      LENGTH + 20,
      isWide ? 172 : format === "tall" ? 330 : 150,
      isWide ? 170 : format === "tall" ? 170 : 130,
    );
  },
  cues: (): Cue[] => [
    ...inputCues(take("backdashLong"), map, { to: LOOP_AT }),
    ...inputCues(take("backdashLong"), map, {
      from: LOOP_AT,
      to: LENGTH,
      gain: 0.75,
    }),
    { at: LOOP_AT, sound: "air", gain: 0.5 },
    { at: LAST_AT, sound: "bell", gain: 0.6 },
  ],
};
