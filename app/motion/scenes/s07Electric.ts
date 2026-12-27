import { controlOfInput } from "@/engine/execution/execution";
import type { RelInput } from "@/types/input";
import { C } from "../data/colours";
import {
  ACTUAL_PUNCH,
  LATE_FRAMES,
  LATE_MS,
  TARGET_PUNCH,
  take,
  type FixtureId,
} from "../data/fixtures";
import type { Performance } from "../data/performance";
import { ground, headline, line, round, text } from "../kit/draw";
import { inputCues, lane, laneX, rateTag, smallPrint } from "../kit/lane";
import {
  controlTag,
  fighterPicture,
  heroPicture,
  person,
  sideOn,
} from "../kit/panels";
import { bandTitle, practiceAreas, practicePicture } from "../kit/practice";
import { keyCards, stepTiles, verdict, type StepTile } from "../kit/press";
import type { MotionScene, Rect, Stage } from "../engine/scene";
import type { Cue } from "../engine/sound";
import {
  TimeMap,
  easeInOut,
  easeOut,
  lerp,
  span,
  window,
} from "../engine/time";

const FAST_AT = 130;
const SLOW_AT = 236;
const LATE_AT = 400;
const SHIFT_AT = 594;
const RIGHT_AT = 668;
const KINDS_AT = 764;
const LENGTH = 900;
const ROWS: readonly RelInput[] = ["down", "fwd", "2"];

/** Full speed, a rewind, then the same press slowly. */
const good = new TimeMap([
  [FAST_AT, 2],
  [FAST_AT + 58, 60],
  [FAST_AT + 66, 60],
  [SLOW_AT, 6],
  [SLOW_AT + 24, 8],
  [SLOW_AT + 110, 14],
  [LATE_AT, 25],
]);
const late = new TimeMap([
  [LATE_AT, 6],
  [LATE_AT + 74, 14.6],
  [LATE_AT + 90, 15],
  [SHIFT_AT, 17],
  [RIGHT_AT, 17],
]);
const right = new TimeMap([
  [RIGHT_AT, 7],
  [RIGHT_AT + 36, 13],
  [RIGHT_AT + 66, 24],
  [KINDS_AT, 26],
]);
/** How the punch marker slides from where it was to where it belongs. */
const shift = (frame: number): number =>
  easeInOut(span(frame, SHIFT_AT + 12, SHIFT_AT + 50));

/** The steps of an attempt with the keys that make them. */
export const tilesOf = (
  sample: Performance,
  t: number,
  { from, to, wrong }: { from: number; to: number; wrong?: number },
): StepTile[] =>
  sample.states
    .filter((state) => state.from >= from && state.from < to)
    .map((state) => {
      const isOn = t >= state.from && t < state.to;
      const held = sample.bars
        .filter((bar) => state.from >= bar.from && state.from < bar.to)
        .map((bar) => sample.keyOf(bar.input));
      return {
        notation: state.notation,
        word: held.join(" + ") || "let go",
        state:
          state.from === wrong && t >= state.from
            ? "wrong"
            : isOn
              ? "on"
              : t >= state.to
                ? "right"
                : "idle",
      };
    });
const laneRange = (stage: Stage): { from: number; to: number } => ({
  from: 6,
  to: stage.format === "wide" ? 24 : 19,
});
const laneRect = (stage: Stage): Rect => {
  const { lane: box } = practiceAreas(stage);
  const pad = stage.format === "wide" ? 40 : 24;
  return { x: box.x + pad, y: box.y + 14, w: box.w - 2 * pad, h: box.h - 26 };
};

const opening = (stage: Stage, frame: number): void => {
  const { c, W, H, format } = stage;
  const isWide = format === "wide";
  const sample = take("electric");
  const strip = isWide ? 210 : format === "tall" ? 520 : 230;
  const rect = { x: 0, y: 0, w: W, h: H - strip };
  heroPicture(
    stage,
    rect,
    {
      camera: sideOn(
        isWide ? 0 : 0.78,
        isWide ? 2.3 : format === "tall" ? 3.6 : 3.1,
        { middle: isWide ? 0.98 : format === "tall" ? 1.4 : 1.2 },
      ),
      people: [
        person("sora", take("idle"), 20 + frame * 0.5, { x: 1.45, face: -1 }),
        person("zaid", take("idle"), 10 + frame * 0.5, { x: 0.1 }),
      ],
    },
    { reach: 0.62 },
  );
  c.fillStyle = C.panel;
  c.fillRect(0, H - strip, W, strip);
  line(
    c,
    [
      [0, H - strip],
      [W, H - strip],
    ],
    C.line,
    2,
  );
  const size = isWide ? 104 : format === "tall" ? 150 : 112;
  const states = tilesOf(sample, -1, { from: 8, to: 13 });
  states.forEach((tile, index) => {
    const show = easeOut(span(frame, 40 + index * 12, 52 + index * 12));
    stepTiles(
      c,
      W / 2 +
        (index - (states.length - 1) / 2) * size * 1.1 +
        (isWide ? W * 0.23 : 0),
      H - strip + (isWide ? 31 : format === "tall" ? 60 : 36) + (1 - show) * 30,
      size,
      [
        {
          ...tile,
          state: index === states.length - 1 && frame > 96 ? "on" : "idle",
        },
      ],
      { alpha: show },
    );
  });
  if (isWide) {
    text(c, "Tap f, let go, tap d,", 90, H - strip + 88, {
      size: 52,
      weight: 600,
      alpha: easeOut(span(frame, 44, 58)),
    });
    text(c, "then d/f and 2 together.", 90, H - strip + 150, {
      size: 52,
      weight: 600,
      color: C.attack,
      alpha: easeOut(span(frame, 64, 78)),
    });
  }
  const [x, y, s] = isWide
    ? [90, 370, 144]
    : format === "tall"
      ? [60, 330, 180]
      : [44, 140, 118];
  headline(
    c,
    ["Electric", { t: "Wind God Fist", color: C.turquoise }],
    x,
    y,
    { size: s },
    frame,
    8,
    FAST_AT + 20,
    10,
    W - 2 * x,
  );
};

/** One attempt on one clock: fighter, hands and frames. */
const layers = (
  stage: Stage,
  id: FixtureId,
  t: number,
  rate: number,
  {
    hasGhost = false,
    isLate = false,
    marks = [],
  }: {
    hasGhost?: boolean;
    isLate?: boolean;
    marks?: Parameters<typeof lane>[3]["marks"];
  } = {},
): void => {
  const { c, W, format } = stage;
  const sample = take(id);
  const isOn = sample.results.some((result) => result.verdict === "electric");
  const isWrong = isLate && t >= ACTUAL_PUNCH;
  const tags =
    t >= 10 && t < 12
      ? controlTag(sample, "down", "Hold", C.turquoise)
      : t >= 12 && t < 17
        ? [
            ...controlTag(sample, "fwd", "Press", C.turquoise),
            ...(isLate && !isWrong
              ? []
              : controlTag(
                  sample,
                  "2",
                  isLate ? "Late" : "Press",
                  isLate ? C.wrong : C.attack,
                )),
          ]
        : [];
  const { fighter, keys, tile } = practicePicture(stage, {
    take: sample,
    t,
    cameraId: "player",
    zoom: format === "square" ? 1 : 0.9,
    tags,
    dim: isWrong ? 0.4 : 0,
    wrong: isWrong ? [controlOfInput(sample.setup, "2") ?? ""] : [],
    more: { electric: isOn ? "electric" : "none" },
    camera: sideOn(sample.view(t).x + 0.14, 2.75, { middle: 1.02 }),
  });
  stepTiles(
    c,
    fighter.x + fighter.w / 2,
    fighter.y + fighter.h - tile * 1.42 - 14,
    tile,
    tilesOf(sample, t, {
      from: 8,
      to: isLate ? 15 : 13,
      wrong: isLate ? ACTUAL_PUNCH : undefined,
    }),
  );
  lane(c, laneRect(stage), sample, {
    ...laneRange(stage),
    now: t,
    rows: ROWS,
    hasFuture: !isLate,
    ghost: hasGhost ? take("electric") : undefined,
    marks,
  });
  rateTag(
    c,
    W - 24,
    format === "tall" ? 770 : 42,
    rate,
    format === "square" ? 24 : 30,
    "right",
  );
  if (format !== "wide") return;
  const has = (input: RelInput): boolean =>
    sample.bars.some(
      (bar) => bar.input === input && t >= bar.from && t < bar.to,
    );
  keyCards(c, keys.x, keys.y, keys.size, [
    { key: "S", corner: "d", word: "Down", state: has("down") ? "on" : "idle" },
    {
      key: "D",
      corner: "f",
      word: "Forward",
      state: has("fwd") ? "on" : "idle",
    },
    {
      key: "I",
      corner: "2",
      word: isWrong ? "Late" : "Punch",
      state: isWrong ? "wrong" : has("2") ? "on" : "idle",
    },
  ]);
};
const bandNote = (
  stage: Stage,
  value: string,
  color: string,
  alpha: number,
): void => {
  const { words } = practiceAreas(stage);
  text(stage.c, value, words.x, words.y + words.size * 0.84, {
    size: words.size * 0.56,
    weight: 600,
    color,
    alpha,
  });
};

const lateLesson = (stage: Stage, frame: number): void => {
  const { c, format } = stage;
  const t = late.at(frame);
  const isShown = t >= ACTUAL_PUNCH;
  layers(stage, "late", t, late.rateAt(frame), {
    isLate: true,
    hasGhost: true,
    marks: [
      {
        frame: TARGET_PUNCH,
        color: C.turquoise,
        label: `Needed on ${TARGET_PUNCH}`,
        isCell: true,
        alpha: window(frame, late.outputOf(TARGET_PUNCH)!, 9999),
      },
      ...(isShown
        ? [
            {
              frame: ACTUAL_PUNCH,
              color: C.wrong,
              label: `Pressed on ${ACTUAL_PUNCH}`,
              isCell: true,
              alpha: 1 - shift(frame),
            },
          ]
        : []),
    ],
  });
  if (!isShown) {
    bandTitle(
      stage,
      ["The same move, once more."],
      frame,
      LATE_AT + 2,
      late.outputOf(ACTUAL_PUNCH)! + 8,
    );
    return;
  }
  const at = late.outputOf(ACTUAL_PUNCH)!;
  const box = laneRect(stage);
  const x = (value: number): number =>
    laneX(box, { ...laneRange(stage), rows: ROWS }, value);
  const row = (box.h - 34) / 3;
  const middle = box.y + 34 + row * 2.5;
  // The distance of the error, in the row of the punch.
  const gap = easeOut(span(frame, at + 6, at + 22)) * (1 - shift(frame));
  line(
    c,
    [
      [x(TARGET_PUNCH), middle],
      [lerp(x(TARGET_PUNCH), x(ACTUAL_PUNCH), gap), middle],
    ],
    C.wrong,
    8,
    gap,
  );
  const { fighter } = practiceAreas(stage);
  verdict(
    c,
    `${LATE_FRAMES} frames late`,
    fighter.x + fighter.w / 2,
    format === "tall" ? 210 : 56,
    format === "wide" ? 54 : format === "tall" ? 66 : 42,
    C.wrong,
    window(frame, at + 4, SHIFT_AT + 8),
  );
  bandTitle(
    stage,
    [{ t: `The punch came ${LATE_MS.toFixed(1)} ms late.`, color: C.wrong }],
    frame,
    at + 8,
    SHIFT_AT,
  );
  bandNote(
    stage,
    "Wind God Fist comes out, but no electric.",
    C.ivory,
    window(frame, at + 34, SHIFT_AT),
  );
  if (frame < SHIFT_AT) return;
  bandTitle(stage, ["Press D and I together."], frame, SHIFT_AT, RIGHT_AT + 8);
  bandNote(
    stage,
    "On the same frame.",
    C.turquoise,
    window(frame, SHIFT_AT + 16, RIGHT_AT + 8),
  );
  // The marker itself moves to the right frame.
  const place = lerp(ACTUAL_PUNCH, TARGET_PUNCH, shift(frame));
  const cell = x(1) - x(0);
  round(
    c,
    { x: x(place) + 2, y: middle - row * 0.32, w: cell * 5 - 4, h: row * 0.64 },
    6,
    C.attack,
    C.ivory,
    3,
  );
};

const KINDS: readonly {
  id: FixtureId;
  name: string;
  lines: string[];
  electric: "none" | "electric" | "perfect";
  t: number;
  color: string;
}[] = [
  {
    id: "late",
    name: "Wind God Fist",
    lines: ["2 comes after d/f.", "No electric."],
    electric: "none",
    t: 25,
    color: C.ivory,
  },
  {
    id: "electric",
    name: "Electric",
    lines: ["d/f and 2", "on the same frame."],
    electric: "electric",
    t: 21.5,
    color: C.turquoise,
  },
  {
    id: "perfect",
    name: "Perfect electric",
    lines: ["Same frame, and every", "direction for 1 frame."],
    electric: "perfect",
    t: 20.5,
    color: C.perfect,
  },
];
const kinds = (stage: Stage, frame: number): void => {
  const { c, W, format } = stage;
  ground(stage);
  const isWide = format === "wide";
  const isTall = format === "tall";
  const gap = 32;
  const w = isWide
    ? (W - 160 - 2 * gap) / 3
    : isTall
      ? W - 100
      : (W - 80 - 2 * gap) / 3;
  const h = isWide ? 780 : isTall ? 480 : 760;
  const top = isWide ? 230 : isTall ? 290 : 240;
  headline(
    c,
    ["The app tells them apart."],
    isWide ? 80 : isTall ? 50 : 40,
    isWide ? 150 : isTall ? 230 : 140,
    { size: isWide ? 104 : isTall ? 100 : 84 },
    frame,
    KINDS_AT + 4,
    LENGTH,
    9,
    W - 100,
  );
  KINDS.forEach((kind, index) => {
    const show = easeOut(
      span(frame, KINDS_AT + 6 + index * 10, KINDS_AT + 24 + index * 10),
    );
    const box: Rect = {
      x: isTall ? 50 : (W - 3 * w - 2 * gap) / 2 + index * (w + gap),
      y: top + (isTall ? index * (h + gap) : 0) + (1 - show) * 60,
      w,
      h,
    };
    const picture: Rect = isTall
      ? { x: box.x, y: box.y, w: 460, h }
      : { ...box, h: h - (isWide ? 230 : 270) };
    c.save();
    c.globalAlpha = show * window(frame, KINDS_AT, LENGTH, 1, 8);
    round(c, box, 10, C.panel);
    c.save();
    c.clip();
    const sample = take(kind.id);
    // The picture moves for a moment and then holds the hit.
    const t = lerp(
      kind.t - 7,
      kind.t,
      easeOut(
        span(frame, KINDS_AT + 10 + index * 10, KINDS_AT + 56 + index * 10),
      ),
    );
    fighterPicture(stage, picture, {
      camera: sideOn(
        sample.view(kind.t).x + 0.06,
        2.5 * Math.max(1, (picture.h / picture.w) * 0.8),
        { middle: 1.12 },
      ),
      people: [person("zaid", sample, t, { electric: kind.electric })],
      look: { dim: index ? 0 : 0.3 },
    });
    c.restore();
    const [tx, ty] = isTall
      ? [box.x + 490, box.y + 170]
      : [box.x + 30, picture.y + picture.h + (isWide ? 78 : 66)];
    text(c, kind.name, tx, ty, {
      size: isWide ? 66 : isTall ? 66 : 44,
      color: kind.color,
    });
    kind.lines.forEach((value, place) =>
      text(c, value, tx, ty + (isWide ? 56 : 60) + place * 48, {
        size: isWide ? 42 : isTall ? 42 : 32,
        weight: 600,
        color: C.muted,
      }),
    );
    c.restore();
  });
};

export const electric: MotionScene = {
  id: "electric",
  title: "Electric Wind God Fist",
  length: LENGTH,
  draw: (frame, stage) => {
    if (frame < FAST_AT) return opening(stage, frame);
    if (frame < LATE_AT) {
      const t = good.at(frame);
      const hit = good.outputOf(TARGET_PUNCH, SLOW_AT)!;
      layers(stage, "electric", t, good.rateAt(frame), {
        marks:
          frame >= SLOW_AT
            ? [
                {
                  frame: TARGET_PUNCH,
                  color: C.turquoise,
                  label: "S + D + I",
                  isCell: true,
                  alpha: window(frame, hit, LATE_AT),
                },
              ]
            : [],
      });
      bandTitle(stage, ["Too fast to see."], frame, FAST_AT + 4, SLOW_AT);
      bandTitle(stage, ["f, let go, d, then"], frame, SLOW_AT, hit);
      bandNote(
        stage,
        "d/f and 2 together.",
        C.attack,
        window(frame, SLOW_AT + 30, hit),
      );
      bandTitle(
        stage,
        [`Both on frame ${TARGET_PUNCH}.`],
        frame,
        hit,
        LATE_AT + 4,
      );
      bandNote(
        stage,
        "Electric.",
        C.turquoise,
        window(frame, good.outputOf(18, SLOW_AT)!, LATE_AT + 4),
      );
      return;
    }
    if (frame < RIGHT_AT) {
      lateLesson(stage, frame);
      smallPrint(
        stage,
        "Sample attempt, judged by the app",
        window(frame, LATE_AT + 6, RIGHT_AT),
      );
      return;
    }
    if (frame < KINDS_AT) {
      const t = right.at(frame);
      layers(stage, "electric", t, right.rateAt(frame), {
        marks: [
          {
            frame: TARGET_PUNCH,
            color: C.turquoise,
            label: "Same frame",
            isCell: true,
            alpha: window(frame, right.outputOf(12)!, KINDS_AT),
          },
        ],
      });
      bandTitle(
        stage,
        [{ t: "Same frame. Electric.", color: C.turquoise }],
        frame,
        right.outputOf(12)! + 2,
        KINDS_AT,
      );
      return;
    }
    kinds(stage, frame);
  },
  cues: (): Cue[] => [
    { at: 0, sound: "air", gain: 0.6 },
    { at: 8, sound: "low", gain: 0.8 },
    { at: 18, sound: "mid", gain: 0.8 },
    ...[0, 1, 2, 3].map((index): Cue => ({
      at: 40 + index * 12,
      sound: index === 3 ? "high" : "tick",
      gain: 0.7,
    })),
    ...inputCues(take("electric"), good, { from: FAST_AT, to: LATE_AT }),
    { at: good.outputOf(19, FAST_AT)!, sound: "spark" },
    { at: FAST_AT + 68, sound: "air", gain: 0.8 },
    { at: good.outputOf(19, SLOW_AT)!, sound: "spark", gain: 0.8 },
    ...inputCues(take("late"), late, { from: LATE_AT, to: SHIFT_AT }),
    { at: late.outputOf(ACTUAL_PUNCH)! + 6, sound: "knock" },
    { at: SHIFT_AT + 12, sound: "air", gain: 0.6 },
    { at: SHIFT_AT + 50, sound: "bell", gain: 0.6 },
    ...inputCues(take("electric"), right, { from: RIGHT_AT, to: KINDS_AT }),
    { at: right.outputOf(19)!, sound: "spark" },
    ...[0, 1, 2].map((index): Cue => ({
      at: KINDS_AT + 8 + index * 10,
      sound: index === 2 ? "high" : index ? "mid" : "low",
      gain: 0.7,
    })),
  ],
};
