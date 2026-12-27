import type { Dir } from "@/types/input";
import { C } from "../data/colours";
import { take } from "../data/fixtures";
import {
  angleOf,
  arrow,
  cap,
  ground,
  letterCap,
  star,
  text,
  type CapState,
} from "../kit/draw";
import { fighterPicture, person, sideOn, title } from "../kit/panels";
import type { MotionScene, Rect, Stage } from "../engine/scene";
import type { Cue } from "../engine/sound";
import { TimeMap, easeOut, lerp, span, window } from "../engine/time";

const LIMBS_AT = 146;
const LENGTH = 300;

const RING: { dir: Exclude<Dir, "n">; text: string }[] = [
  { dir: "f", text: "f" },
  { dir: "b", text: "b" },
  { dir: "u", text: "u" },
  { dir: "d", text: "d" },
  { dir: "df", text: "d/f" },
  { dir: "db", text: "d/b" },
  { dir: "uf", text: "u/f" },
  { dir: "ub", text: "u/b" },
];
/** The eight directions round neutral. `lit` stands out. */
const compass = (
  { c }: Stage,
  x: number,
  y: number,
  size: number,
  show: (index: number) => number,
  lit: Dir | null,
): void => {
  RING.forEach(({ dir, text: name }, index) => {
    const part = show(index);
    if (part <= 0) return;
    const angle = (angleOf(dir) * Math.PI) / 180;
    const reach = size * lerp(0.5, 1, easeOut(part));
    const [px, py] = [x + Math.cos(angle) * reach, y + Math.sin(angle) * reach];
    const isLit = lit === dir;
    cap(
      c,
      {
        x: px - size * 0.24,
        y: py - size * 0.24,
        w: size * 0.48,
        h: size * 0.48,
      },
      { state: isLit ? "on" : "idle", alpha: easeOut(part) },
      (ink, at) => {
        arrow(c, at.x, at.y - size * 0.06, size * 0.23, angleOf(dir), ink);
        text(c, name, at.x, at.y + size * 0.16, {
          size: size * 0.14,
          align: "center",
          base: "middle",
          color: ink,
        });
      },
    );
  });
  const middle = show(8);
  if (middle <= 0) return;
  star(
    c,
    x,
    y - size * 0.06,
    size * 0.3,
    lit === "n" ? C.turquoise : C.muted,
    easeOut(middle),
    lit === "n",
  );
  text(c, "N", x, y + size * 0.26, {
    size: size * 0.14,
    align: "center",
    alpha: easeOut(middle),
  });
};

const [S_AT, D_AT] = [56, 80];
const directions = (stage: Stage, frame: number): void => {
  const { c, W, format } = stage;
  const alpha = window(frame, 0, LIMBS_AT, 6, 8);
  if (alpha <= 0) return;
  c.save();
  c.globalAlpha = alpha;
  const isWide = format === "wide";
  const size = isWide ? 320 : format === "tall" ? 330 : 214;
  // S goes down, D joins it, and the two become one direction.
  const [isS, isD] = [frame >= S_AT, frame >= D_AT];
  const lit: Dir | null =
    isS && isD ? "df" : isS ? "d" : frame < 44 ? "n" : null;
  compass(
    stage,
    isWide ? 1380 : W / 2,
    isWide ? 545 : format === "tall" ? 860 : 500,
    size,
    (index) => span(frame, 2 + index * 3, 14 + index * 3),
    lit,
  );
  const left = isWide ? 90 : 60;
  const key = isWide ? 160 : format === "tall" ? 160 : 100;
  const [kx, ky] = isWide
    ? [left + 20, 440]
    : format === "tall"
      ? [W / 2 - key * 1.6, 1330]
      : [70, 806];
  title(
    stage,
    ["The notation,", { t: "on your own keys.", color: C.turquoise }],
    frame,
    6,
    LIMBS_AT + 6,
    isWide
      ? { x: left, y: 200, size: 120 }
      : {
          x: left,
          y: format === "tall" ? 290 : 100,
          size: format === "tall" ? 124 : 72,
        },
  );
  const states: Record<string, boolean> = { S: isS, D: isD };
  const step = key * 1.12;
  const show = easeOut(span(frame, 24, 40));
  c.save();
  c.globalAlpha *= show;
  const spots: [string, string, number, number][] = [
    ["W", "up", 1, 0],
    ["A", "back", 0, 1],
    ["S", "down", 1, 1],
    ["D", "forward", 2, 1],
  ];
  for (const [letter, name, column, row] of spots)
    letterCap(
      c,
      { x: kx + column * step, y: ky + row * step, w: key, h: key },
      letter,
      {
        state: states[letter] ? "on" : "idle",
        down:
          letter === "S"
            ? easeOut(span(frame, S_AT - 3, S_AT + 2))
            : letter === "D"
              ? easeOut(span(frame, D_AT - 3, D_AT + 2))
              : 0,
      },
      name,
    );
  const sum = easeOut(span(frame, D_AT + 4, D_AT + 16));
  const [sx, sy] = isWide
    ? [kx, ky + step * 2 + 110]
    : format === "tall"
      ? [W / 2 - 230, ky + step * 2 + 90]
      : [kx + step * 3 + 50, ky + step];
  text(c, "S + D  =", sx, sy, { size: 78, alpha: sum });
  arrow(c, sx + 300, sy - 26, 84, 45, C.turquoise, sum);
  text(c, "d/f", sx + 362, sy, { size: 78, color: C.turquoise, alpha: sum });
  c.restore();
  c.restore();
};

const LIMBS: { number: string; name: string }[] = [
  { number: "1", name: "Left punch" },
  { number: "2", name: "Right punch" },
  { number: "3", name: "Left kick" },
  { number: "4", name: "Right kick" },
];
/** Each attack for 24 frames of the film. The last one ends slowly, so the sentence about it can be read. */
const LIMB_MAP = new TimeMap([
  [0, 4],
  [31.999, 28],
  [32, 56],
  [55.999, 78],
  [56, 106],
  [79.999, 128],
  [80, 156],
  [104, 174],
  [154, 205],
]);
const limbs = (stage: Stage, frame: number): void => {
  const { c, W, H, format } = stage;
  const local = frame - LIMBS_AT;
  const alpha = window(frame, LIMBS_AT - 4, LENGTH, 8, 8);
  if (alpha <= 0) return;
  const active = [0, 2, 3, 1][
    Math.min(3, Math.max(0, Math.floor((local - 8) / 24)))
  ];
  const isWide = format === "wide";
  const rect: Rect = isWide
    ? { x: 0, y: 0, w: 1040, h: H }
    : { x: 0, y: 0, w: W, h: format === "tall" ? 1120 : 660 };
  c.save();
  c.globalAlpha = alpha;
  fighterPicture(stage, rect, {
    camera: sideOn(0.16, isWide ? 2.4 : format === "tall" ? 3 : 2.6, {
      middle: isWide ? 0.98 : format === "tall" ? 1.2 : 1.12,
    }),
    people: [
      person("zaid", take("attacks"), LIMB_MAP.at(local), { hasMarks: true }),
    ],
    shade: isWide ? 0 : 1,
  });
  const size = isWide ? 190 : format === "tall" ? 200 : 124;
  const [x, y] = isWide
    ? [1150, 330]
    : format === "tall"
      ? [90, 1190]
      : [60, 700];
  const across = size * 1.15;
  LIMBS.forEach((limb, index) => {
    const isOn = index === active;
    const state: CapState = isOn ? "on" : "idle";
    const [column, row] =
      format === "square" ? [index, 0] : [index % 2, Math.floor(index / 2)];
    letterCap(
      c,
      { x: x + column * across, y: y + row * across, w: size, h: size },
      limb.number,
      { state, tone: C.attack },
      limb.name,
    );
  });
  const words = LIMBS[active];
  const [tx, ty] = isWide
    ? [1150, 220]
    : format === "tall"
      ? [60, 290]
      : [44, 100];
  text(c, `${words.number} is your ${words.name.toLowerCase()}.`, tx, ty, {
    size: isWide ? 84 : format === "tall" ? 106 : 74,
    color: C.attack,
  });
  const note = active === 1 ? easeOut(span(local, 84, 98)) : 0;
  const [nx, ny] = isWide
    ? [1150, 830]
    : format === "tall"
      ? [590, 1330]
      : [60, 920];
  text(c, "Not the 2 key.", nx, ny, { size: 62, alpha: note });
  text(
    c,
    isWide || format === "square"
      ? "In this layout you press I."
      : "Here you press I.",
    nx,
    ny + 62,
    { size: 46, weight: 600, color: C.muted, alpha: note },
  );
  c.restore();
};

export const notation: MotionScene = {
  id: "notation",
  title: "The notation on your own keys",
  length: LENGTH,
  draw: (frame, stage) => {
    ground(stage);
    directions(stage, frame);
    limbs(stage, frame);
  },
  cues: (): Cue[] => [
    { at: 2, sound: "air", gain: 0.5 },
    ...[0, 2, 4, 6].map((index): Cue => ({
      at: 4 + index * 3,
      sound: "tick",
      gain: 0.6,
    })),
    { at: S_AT, sound: "mid" },
    { at: D_AT, sound: "mid" },
    { at: D_AT + 6, sound: "bell", gain: 0.6 },
    ...[8, 32, 56, 80].map((at): Cue => ({
      at: LIMBS_AT + at,
      sound: "high",
      gain: 0.8,
    })),
  ],
};
