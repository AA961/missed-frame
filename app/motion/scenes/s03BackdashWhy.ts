import type { Performance } from "../data/performance";
import { C } from "../data/colours";
import { BACKDASH_CYCLE, take } from "../data/fixtures";
import { ground, headline, line, round, tag, text } from "../kit/draw";
import { inputCues, rateTag, smallPrint } from "../kit/lane";
import { fighterPicture, full, person, sideOn, wipe } from "../kit/panels";
import { stepTiles, type StepTile } from "../kit/press";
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

const COMPARE_AT = 176;
const LAST_AT = 420;
const LENGTH = 480;

/** Full speed first. Nothing is explained before the movement has been seen. */
const fast = new TimeMap([
  [0, 6],
  [COMPARE_AT + 16, 6 + COMPARE_AT + 16],
]);
/** One clock for both, at a quarter of the speed. */
const slow = new TimeMap([
  [COMPARE_AT, 12],
  [COMPARE_AT + 30, 15],
  [COMPARE_AT + 190, 49],
  [LAST_AT, 49],
]);
const last = new TimeMap([
  [LAST_AT, 61],
  [LENGTH, 121],
]);

/** One round of the chain, as the site writes it when back stays held. */
const ROUND: readonly { from: number; notation: string; word: string }[] = [
  { from: 0, notation: "d/b", word: "S" },
  { from: 2, notation: "b", word: "only A" },
  { from: 4, notation: "N", word: "D" },
  { from: 6, notation: "b", word: "only A" },
];
export const START: readonly {
  from: number;
  to: number;
  notation: string;
  word: string;
}[] = [
  { from: 8, to: 12, notation: "b", word: "A" },
  { from: 12, to: 15, notation: "N", word: "let go" },
  { from: 15, to: 26, notation: "b", word: "A" },
];
/** All seven steps, with the one that is on now. */
export const stepsAt = (
  t: number,
): { start: StepTile[]; round: StepTile[] } => {
  const beat = t < 26 ? -1 : (t - 26) % BACKDASH_CYCLE;
  return {
    start: START.map(({ from, to, notation, word }) => ({
      notation,
      word,
      state: t >= from && t < to ? "on" : t >= to ? "right" : "idle",
    })),
    round: ROUND.map(({ from, notation, word }, index) => ({
      notation,
      word,
      state:
        beat >= from && beat < (ROUND[index + 1]?.from ?? BACKDASH_CYCLE)
          ? "on"
          : "idle",
    })),
  };
};
/** The two groups of tiles, with the words over the part that repeats. */
export const backdashTiles = (
  stage: Stage,
  middle: number,
  y: number,
  size: number,
  t: number,
  alpha = 1,
): void => {
  if (alpha <= 0.003) return;
  const { start, round: again } = stepsAt(t);
  const pitch = size * 1.1;
  const all = 7 * pitch + size * 0.3;
  stepTiles(stage.c, middle - all / 2 + 1.5 * pitch, y, size, start, { alpha });
  const right = middle + all / 2 - 2 * pitch;
  stepTiles(stage.c, right, y, size, again, { alpha });
  tag(stage.c, "Keep A held, repeat", right, y - size * 0.32, size * 0.3, {
    align: "center",
    alpha,
  });
};

const retreat = (stage: Stage, t: number): void => {
  const { format } = stage;
  const sample = take("backdashLong");
  const isWide = format === "wide";
  // Sora stays where the retreat began, so the space can be seen.
  const x = sample.view(t).x;
  const away = 1.35;
  // The camera steps back as the space grows, so both stay in the picture.
  const wide = away - x + (isWide ? 2.1 : 1.5);
  const height = Math.max(isWide ? 2.75 : 3.4, (wide * stage.H) / stage.W);
  fighterPicture(stage, full(stage), {
    camera: sideOn((x + away) / 2, height, {
      middle: height * (isWide ? 0.36 : format === "tall" ? 0.3 : 0.33),
    }),
    people: [
      person("sora", take("idle"), t % 90, { x: away, face: -1 }),
      person("zaid", sample, t),
    ],
    shade: 1,
  });
};

/** Where an action begins and ends, read from the simulation. */
const stretch = (
  sample: Performance,
  action: string,
): { from: number; to: number } => {
  let from = 0;
  while (sample.view(from).action !== action) from++;
  let to = from;
  while (sample.view(to).action === action) to++;
  return { from, to };
};
/** The same backdash twice: left alone, and cancelled. */
const compare = (stage: Stage, frame: number): void => {
  const { c, W, format } = stage;
  const t = slow.at(frame);
  ground(stage);
  const isWide = format === "wide";
  const isTall = format === "tall";
  const plain = stretch(take("plainBackdash"), "backdash");
  const whole = plain.to - plain.from;
  const cut = 26 - plain.from;
  const titleSize = isWide ? 96 : isTall ? 104 : 76;
  headline(
    c,
    isTall ? ["Don't wait", "for it to end."] : ["Don't wait for it to end."],
    isWide ? 80 : 50,
    isWide ? 140 : isTall ? 290 : 110,
    { size: titleSize },
    frame,
    COMPARE_AT + 4,
    LAST_AT,
    9,
    W - 100,
  );
  const rows = [
    {
      name: "Backdash",
      sample: take("plainBackdash"),
      note: `${whole} frames until it ends`,
      bars: [
        { from: plain.from, to: plain.to, color: C.line, text: "Backdash" },
      ],
      done: plain.to,
    },
    {
      name: "Korean backdash",
      sample: take("backdash"),
      note: `cancelled after ${cut} frames, then again`,
      bars: [0, 1].flatMap((index) => [
        {
          from: 15 + index * BACKDASH_CYCLE,
          to: 26 + index * BACKDASH_CYCLE,
          color: C.line,
          text: "Backdash",
        },
        {
          from: 26 + index * BACKDASH_CYCLE,
          to: 32 + index * BACKDASH_CYCLE,
          color: C.turquoise,
          text: "Cancel",
        },
      ]),
      done: 26,
    },
  ];
  const top = isWide ? 210 : isTall ? 470 : 170;
  const pitch = isWide ? 412 : isTall ? 640 : 440;
  rows.forEach((row, index) => {
    const y = top + index * pitch;
    const picture: Rect = isWide
      ? { x: 80, y, w: 620, h: 380 }
      : isTall
        ? { x: 50, y, w: 980, h: 360 }
        : { x: 40, y, w: 400, h: 400 };
    const box: Rect = isWide
      ? { x: 760, y: y + 150, w: 1080, h: 130 }
      : isTall
        ? { x: 50, y: y + 470, w: 980, h: 90 }
        : { x: 470, y: y + 180, w: 570, h: 110 };
    c.save();
    round(c, picture, 10);
    c.clip();
    fighterPicture(stage, picture, {
      camera: sideOn(-0.42, 2.35, { middle: 1.02 }),
      people: [person("zaid", row.sample, t)],
      look: { dim: index ? 0 : 0.2 },
    });
    c.restore();
    const [tx, ty] = isWide
      ? [box.x, y + 62]
      : isTall
        ? [box.x, picture.y + picture.h + 62]
        : [box.x, y + 62];
    text(c, row.name, tx, ty, {
      size: isWide ? 66 : isTall ? 64 : 54,
      color: index ? C.turquoise : C.ivory,
    });
    const noted = easeOut(span(t, row.done - 0.4, row.done + 1.2));
    if (isTall)
      text(c, row.note, box.x + box.w, ty, {
        size: 38,
        weight: 600,
        align: "right",
        color: C.muted,
        alpha: noted,
      });
    else
      text(c, row.note, tx, ty + (isWide ? 56 : 50), {
        size: isWide ? 42 : 34,
        weight: 600,
        color: C.muted,
        alpha: noted,
      });
    round(c, box, 8, C.panel);
    c.save();
    round(c, box, 8);
    c.clip();
    const [from, to] = [12, 51];
    const at = (value: number): number =>
      box.x + ((value - from) / (to - from)) * box.w;
    for (let value = 15; value < to; value += 5)
      line(
        c,
        [
          [at(value), box.y],
          [at(value), box.y + box.h],
        ],
        C.raised,
        2,
      );
    for (const bar of row.bars) {
      const end = Math.min(bar.to, t);
      if (end <= bar.from) continue;
      const part = {
        x: at(bar.from) + 2,
        y: box.y + box.h * 0.2,
        w: at(end) - at(bar.from) - 4,
        h: box.h * 0.6,
      };
      if (part.w <= 0) continue;
      round(c, part, 6, bar.color);
      const size = box.h * (bar.to - bar.from < 8 && !isWide ? 0.2 : 0.3);
      c.save();
      c.beginPath();
      c.rect(part.x, part.y, part.w, part.h);
      c.clip();
      text(c, bar.text, at((bar.from + bar.to) / 2), box.y + box.h / 2 + 2, {
        size,
        weight: 600,
        align: "center",
        base: "middle",
        color: bar.color === C.turquoise ? C.ink : C.ivory,
      });
      c.restore();
    }
    line(
      c,
      [
        [at(t), box.y],
        [at(t), box.y + box.h],
      ],
      C.ivory,
      5,
    );
    c.restore();
  });
  rateTag(
    c,
    W - (isWide ? 80 : 50),
    isWide ? 110 : isTall ? 190 : 50,
    0.25,
    isWide ? 32 : 26,
    "right",
    window(frame, COMPARE_AT + 30, COMPARE_AT + 190),
  );
  smallPrint(
    stage,
    "Frames in the app's own simulation",
    window(frame, COMPARE_AT + 20, LAST_AT),
  );
};

export const backdashWhy: MotionScene = {
  id: "backdash-why",
  title: "Why Korean backdash",
  length: LENGTH,
  draw: (frame, stage) => {
    const { c, W, H, format } = stage;
    const isWide = format === "wide";
    const tileY = isWide ? H - 172 : format === "tall" ? H - 470 : H - 176;
    const tile = isWide ? 104 : 112;
    const words = isWide
      ? { x: 80, y: 190, size: 170 }
      : format === "tall"
        ? { x: 60, y: 330, size: 190 }
        : { x: 44, y: 150, size: 130 };
    if (frame < COMPARE_AT + 16) {
      const t = fast.at(frame);
      retreat(stage, t);
      backdashTiles(stage, W / 2, tileY, tile, t, window(frame, 6, 9999, 10));
      headline(
        c,
        format === "tall"
          ? ["Korean", { t: "backdash", color: C.turquoise }]
          : ["Korean backdash"],
        words.x,
        words.y,
        { size: words.size },
        frame,
        10,
        COMPARE_AT + 30,
        8,
        W - 2 * words.x,
      );
      text(
        c,
        "Move back without stopping.",
        words.x + 4,
        words.y + (format === "tall" ? words.size * 1.5 : words.size * 0.5),
        {
          size: isWide ? 58 : 54,
          weight: 600,
          color: C.ivory,
          alpha: window(frame, 54, 9999),
        },
      );
    }
    if (frame >= COMPARE_AT && frame < LAST_AT + 14) {
      const place = easeInOut(span(frame, COMPARE_AT, COMPARE_AT + 16));
      c.save();
      c.beginPath();
      c.rect(0, 0, lerp(-30, W + 30, place), H);
      c.clip();
      compare(stage, frame);
      c.restore();
      wipe(stage, frame, COMPARE_AT);
    }
    if (frame >= LAST_AT) {
      c.save();
      c.globalAlpha = easeOut(span(frame, LAST_AT, LAST_AT + 10));
      retreat(stage, last.at(frame));
      backdashTiles(stage, W / 2, tileY, tile, last.at(frame));
      c.restore();
      headline(
        c,
        format === "wide"
          ? ["Cancel it. Go again."]
          : ["Cancel it.", { t: "Go again.", color: C.turquoise }],
        words.x,
        words.y,
        { size: words.size },
        frame,
        LAST_AT + 4,
        LENGTH + 20,
        8,
        W - 2 * words.x,
      );
    }
  },
  cues: (): Cue[] => [
    { at: 0, sound: "air", gain: 0.6 },
    ...inputCues(take("backdashLong"), fast, { to: COMPARE_AT }),
    { at: COMPARE_AT, sound: "air", gain: 0.6 },
    ...inputCues(take("backdash"), slow, {
      from: COMPARE_AT + 18,
      to: LAST_AT,
    }),
    ...inputCues(take("backdashLong"), last, { from: LAST_AT, to: LENGTH }),
  ],
};
