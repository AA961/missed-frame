import screen from "../../../build/motion/screens/kbd.jpg";
import { C } from "../data/colours";
import { take } from "../data/fixtures";
import {
  ground,
  round,
  symbolInk,
  symbolOf,
  text,
  wordmark,
} from "../kit/draw";
import { smallPrint } from "../kit/lane";
import { title } from "../kit/panels";
import { coach, keyCards } from "../kit/press";
import type { MotionScene, Rect, Stage } from "../engine/scene";
import type { Cue } from "../engine/sound";
import { easeInOut, easeOut, span, window } from "../engine/time";

const BOTH_AT = 78;
const RIGHT_AT = 124;
const SCREEN = 216;
const LENGTH = 360;

/** What a list of inputs says about a broken Korean backdash, and what the app says about the same one. */
const compare = (stage: Stage, frame: number): void => {
  const { c, format } = stage;
  const alpha = window(frame, BOTH_AT, SCREEN + 6, 8, 12);
  if (alpha <= 0) return;
  const isWide = format === "wide";
  const isTall = format === "tall";
  const sample = take("backdashLost");
  const left: Rect = isWide
    ? { x: 100, y: 330, w: 640, h: 610 }
    : isTall
      ? { x: 60, y: 420, w: 960, h: 440 }
      : { x: 40, y: 250, w: 380, h: 770 };
  const right: Rect = isWide
    ? { x: 800, y: 330, w: 1020, h: 610 }
    : isTall
      ? { x: 60, y: 1160, w: 960, h: 580 }
      : { x: 450, y: 250, w: 590, h: 770 };
  const size = isWide ? 78 : isTall ? 92 : 56;
  c.save();
  c.globalAlpha = alpha;
  const heading = (
    rect: Rect,
    first: string,
    second: string,
    color: string,
    from: number,
  ): void => {
    const show = easeOut(span(frame, from, from + 16));
    text(c, first, rect.x, rect.y - size * 1.42 + (1 - show) * 16, {
      size: size * 0.62,
      weight: 600,
      color: C.muted,
      alpha: show,
    });
    text(c, second, rect.x, rect.y - size * 0.42 + (1 - show) * 16, {
      size,
      color,
      alpha: show,
    });
  };
  heading(left, "An input history", "What you pressed", C.ivory, BOTH_AT);
  round(c, left, 10, C.panel);
  const states = sample.states.filter((state) => state.from >= 15);
  const columns = isTall ? 5 : isWide ? 2 : 1;
  const rows = Math.ceil(states.length / columns);
  const cell = { w: (left.w - 40) / columns, h: (left.h - 40) / rows };
  states.forEach((state, index) => {
    const show = easeOut(
      span(frame, BOTH_AT + 8 + index * 4, BOTH_AT + 16 + index * 4),
    );
    const [x, y] = [
      left.x + 20 + Math.floor(index / rows) * cell.w,
      left.y + 20 + ((index % rows) + 0.5) * cell.h,
    ];
    const s = Math.min(cell.h * 0.62, 70);
    c.save();
    c.globalAlpha *= show;
    symbolInk(c, symbolOf(state.notation)[0], x + 60, y, s, C.ivory);
    text(c, state.notation, x + 60 + s, y + 2, {
      size: s * 0.62,
      base: "middle",
      color: C.muted,
    });
    c.restore();
  });
  if (frame >= RIGHT_AT) {
    heading(right, "Execution Lab", "What went wrong", C.turquoise, RIGHT_AT);
    const show = easeOut(span(frame, RIGHT_AT, RIGHT_AT + 14));
    c.save();
    c.globalAlpha *= show;
    round(c, right, 10, C.raised);
    const pad = isWide ? 50 : 34;
    const key = isWide ? 170 : isTall ? 170 : 150;
    keyCards(c, right.x + pad, right.y + pad, key, [
      { key: "A", corner: "b", word: "Let go", state: "wrong" },
      { key: "S", corner: "d", word: "Tap", state: "on" },
      { key: "D", corner: "f", word: "Forward", state: "idle" },
    ]);
    coach(
      c,
      {
        x: right.x + pad,
        y: right.y + pad + key + (isWide ? 110 : 96),
        w: right.w - 2 * pad,
      },
      sample.advice!,
      {
        size: isWide ? 66 : isTall ? 64 : 52,
        show: easeOut(span(frame, RIGHT_AT + 12, RIGHT_AT + 24)),
        fixed: easeOut(span(frame, RIGHT_AT + 30, RIGHT_AT + 42)),
      },
    );
    c.restore();
  }
  c.restore();
  smallPrint(
    stage,
    "The same sample attempt, judged by the app",
    alpha * easeOut(span(frame, RIGHT_AT, RIGHT_AT + 14)),
  );
};

/** Parts of the real Practice page, in the pixels of its picture. */
const PARTS: readonly {
  at: Rect;
  from: "left" | "right" | "top" | "bottom";
}[] = [
  { at: { x: 0, y: 0, w: 1920, h: 140 }, from: "top" },
  { at: { x: 0, y: 140, w: 1152, h: 668 }, from: "left" },
  { at: { x: 1152, y: 140, w: 556, h: 668 }, from: "right" },
  { at: { x: 1708, y: 140, w: 212, h: 668 }, from: "right" },
  { at: { x: 0, y: 808, w: 1920, h: 140 }, from: "bottom" },
  { at: { x: 0, y: 948, w: 1920, h: 132 }, from: "bottom" },
];
const appScreen = (
  { c, film }: Stage,
  rect: Rect,
  frame: number,
  from: number,
): void => {
  const image = film.picture("practice");
  if (!image) return;
  const scale = rect.w / 1920;
  PARTS.forEach(({ at, from: side }, index) => {
    const show = easeOut(span(frame, from + index * 6, from + index * 6 + 20));
    if (show <= 0) return;
    const away = (1 - show) * 110;
    c.save();
    c.globalAlpha = show;
    c.drawImage(
      image,
      at.x,
      at.y,
      at.w,
      at.h,
      rect.x +
        at.x * scale +
        (side === "left" ? -away : side === "right" ? away : 0),
      rect.y +
        at.y * scale +
        (side === "top" ? -away : side === "bottom" ? away : 0),
      at.w * scale + 0.5,
      at.h * scale + 0.5,
    );
    c.restore();
  });
  if (span(frame, from + 46, from + 60) > 0)
    round(c, rect, 4, undefined, C.line, 3);
};

export const introduction: MotionScene = {
  id: "introduction",
  title: "Introducing Execution Lab",
  length: LENGTH,
  prepare: (film) => film.loadPicture("practice", screen),
  draw: (frame, stage) => {
    const { c, W, H, format } = stage;
    ground(stage);
    if (frame < BOTH_AT + 4) {
      c.save();
      c.globalAlpha = 1 - easeInOut(span(frame, BOTH_AT - 10, BOTH_AT + 4));
      wordmark(
        c,
        W / 2,
        H / 2 + (format === "wide" ? 40 : 60),
        format === "wide" ? 170 : 160,
        span(frame, 2, 48),
        true,
      );
      c.restore();
    }
    compare(stage, frame);
    if (frame < SCREEN) return;
    const words = [
      "Your inputs.",
      "Your timing.",
      { t: "Your mistake.", color: C.turquoise },
    ];
    const isWide = format === "wide";
    const top = isWide ? 190 : format === "tall" ? 880 : 440;
    appScreen(
      stage,
      isWide
        ? { x: 640, y: top, w: 1200, h: 675 }
        : { x: 40, y: top, w: 1000, h: 562 },
      frame,
      SCREEN,
    );
    if (isWide)
      title(stage, words, frame, SCREEN + 24, LENGTH, {
        x: 80,
        y: 430,
        size: 104,
        step: 16,
        width: 530,
      });
    else
      title(stage, words, frame, SCREEN + 24, LENGTH, {
        x: 60,
        y: format === "tall" ? 430 : 130,
        size: format === "tall" ? 150 : 104,
        step: 16,
      });
    text(
      c,
      "The real Practice page",
      isWide ? 80 : 60,
      isWide ? 700 : top + 562 + 48,
      {
        size: 34,
        weight: 600,
        color: C.muted,
        alpha: window(frame, SCREEN + 64, LENGTH),
      },
    );
  },
  cues: (): Cue[] => [
    { at: 4, sound: "rise" },
    { at: 22, sound: "bell", gain: 0.7 },
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((index): Cue => ({
      at: BOTH_AT + 8 + index * 4,
      sound: "tick",
      gain: 0.7,
    })),
    { at: RIGHT_AT, sound: "air", gain: 0.5 },
    { at: RIGHT_AT + 14, sound: "knock", gain: 0.7 },
    { at: RIGHT_AT + 34, sound: "bell", gain: 0.6 },
    ...PARTS.map((_, index): Cue => ({
      at: SCREEN + index * 6,
      sound: "tick",
    })),
    { at: SCREEN + 24, sound: "low", gain: 0.6 },
    { at: SCREEN + 40, sound: "mid", gain: 0.6 },
    { at: SCREEN + 56, sound: "high", gain: 0.6 },
  ],
};
