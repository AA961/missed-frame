import type { RelInput } from "@/types/input";
import { C } from "../data/colours";
import type { HeldBar, Performance } from "../data/performance";
import type { Cue, SoundName } from "../engine/sound";
import type { TimeMap } from "../engine/time";
import { clamp } from "../engine/time";
import type { Rect, Stage } from "../engine/scene";
import { letterCap, line, round, tag, text, withAlpha } from "./draw";

type Ctx = CanvasRenderingContext2D;
const isAttack = (input: RelInput): boolean => "1234".includes(input);
export const toneOf = (input: RelInput): string =>
  isAttack(input) ? C.attack : C.direction;

export interface LaneMark {
  frame: number;
  color: string;
  label?: string;
  /** Fills the whole cell and not only its first line. */
  isCell?: boolean;
  alpha?: number;
}
export interface LaneOptions {
  from: number;
  to: number;
  /** The present moment. Bars grow up to here. */
  now: number;
  rows: readonly RelInput[];
  /** Another attempt, drawn as an outline behind this one. */
  ghost?: Performance;
  marks?: readonly LaneMark[];
  /** Shows what comes, faintly. */
  hasFuture?: boolean;
  alpha?: number;
}

export const laneX = (
  { x, w, h }: Rect,
  { from, to, rows }: Pick<LaneOptions, "from" | "to" | "rows">,
  frame: number,
): number => {
  const side = sideOf({ x: 0, y: 0, w, h }, rows.length);
  return x + side + ((frame - from) / (to - from)) * (w - side);
};
const AXIS = 34;
const rowHeight = (h: number, rows: number): number => (h - AXIS) / rows;
const sideOf = ({ h }: Rect, rows: number): number =>
  Math.min(108, rowHeight(h, rows) * 1.35);

/** The frame timeline: one column for each simulation frame, one row for each key. */
export const lane = (
  c: Ctx,
  rect: Rect,
  performance: Performance,
  options: LaneOptions,
): void => {
  const {
    from,
    to,
    now,
    rows,
    ghost,
    marks = [],
    hasFuture = false,
    alpha = 1,
  } = options;
  if (alpha <= 0.003) return;
  const { x, y, w, h } = rect;
  const at = (frame: number): number => laneX(rect, options, frame);
  const cell = at(1) - at(0);
  const room = rowHeight(h, rows.length);
  const top = y + AXIS;
  const left = at(from);
  const right = x + w;
  c.save();
  c.globalAlpha *= alpha;
  round(c, { x: left, y: top, w: right - left, h: h - AXIS }, 8, C.panel);
  for (const mark of marks) {
    if (!mark.isCell) continue;
    c.save();
    c.globalAlpha *= 0.26 * (mark.alpha ?? 1);
    c.fillStyle = mark.color;
    c.fillRect(at(mark.frame), top, cell, h - AXIS);
    c.restore();
  }
  c.save();
  c.beginPath();
  c.rect(left, y - 60, right - left + 1, h + 120);
  c.clip();
  for (let frame = Math.ceil(from); frame <= to; frame++) {
    const isFive = frame % 5 === 0;
    if (cell < 7 && !isFive) continue;
    line(
      c,
      [
        [at(frame), isFive ? top - 10 : top],
        [at(frame), y + h],
      ],
      C.line,
      isFive ? 2.5 : 1.2,
      isFive ? 0.9 : 0.6,
    );
    if (frame < to && (cell > 30 || isFive))
      text(c, String(frame), at(frame) + cell / 2, top - 14, {
        size: Math.min(24, Math.max(18, cell * 0.5)),
        weight: 600,
        align: "center",
        color: C.muted,
        alpha: 0.8,
      });
  }
  rows.forEach((input, index) => {
    const rowTop = top + index * room;
    if (index)
      line(
        c,
        [
          [left, rowTop],
          [right, rowTop],
        ],
        C.line,
        1,
        0.6,
      );
    const height = room * 0.56;
    const draw = (
      bar: HeldBar,
      end: number,
      look: "bar" | "ghost" | "future",
    ): void => {
      if (end <= bar.from) return;
      const box = {
        x: at(bar.from) + 1.5,
        y: rowTop + (room - height) / 2,
        w: (end - bar.from) * cell - 3,
        h: height,
      };
      const color = toneOf(input);
      if (look === "ghost")
        round(
          c,
          { x: box.x, y: box.y - 5, w: box.w, h: box.h + 10 },
          6,
          undefined,
          withAlpha(C.expected, 0.85),
          3,
        );
      else if (look === "future")
        round(c, box, 6, withAlpha(color, 0.14), withAlpha(color, 0.4), 2);
      else round(c, box, 6, color);
    };
    for (const bar of ghost?.bars.filter((item) => item.input === input) ?? [])
      draw(bar, bar.to, "ghost");
    for (const bar of performance.bars.filter((item) => item.input === input)) {
      if (hasFuture) draw(bar, bar.to, "future");
      draw(bar, Math.min(bar.to, now), "bar");
    }
  });
  for (const mark of marks) {
    const middle = mark.isCell ? at(mark.frame) + cell / 2 : at(mark.frame);
    c.save();
    c.globalAlpha *= mark.alpha ?? 1;
    if (!mark.isCell)
      line(
        c,
        [
          [middle, top - 6],
          [middle, y + h],
        ],
        mark.color,
        5,
      );
    if (mark.label)
      tag(c, mark.label, clamp(middle, left + 60, right - 60), y - 8, 26, {
        fill: mark.color,
        ink: C.ink,
        align: "center",
      });
    c.restore();
  }
  if (now >= from && now <= to)
    line(
      c,
      [
        [at(now), top - 12],
        [at(now), y + h + 6],
      ],
      C.ivory,
      4,
    );
  c.restore();
  rows.forEach((input, index) => {
    const size = Math.min(room * 0.78, 70);
    const isDown = performance.bars.some(
      (bar) => bar.input === input && now >= bar.from && now < bar.to,
    );
    letterCap(
      c,
      {
        x: x + 4,
        y: top + index * room + (room - size) / 2 - size * 0.04,
        w: size,
        h: size,
      },
      performance.keyOf(input),
      { state: isDown ? "on" : "idle", tone: toneOf(input) },
    );
  });
  c.restore();
};

/** How fast the demonstration runs. The inputs keep their real timing. */
export const rateLabel = (rate: number): string => {
  if (rate < -0.02) return "Rewind";
  if (rate < 0.012) return "Paused";
  if (rate < 0.095) return "Frame by frame";
  const known = [0.1, 0.25, 0.5, 0.75, 1].find(
    (value) => Math.abs(value - rate) < 0.012,
  );
  return `${Math.round((known ?? rate) * 100)}%`;
};
export const rateTag = (
  c: Ctx,
  x: number,
  y: number,
  rate: number,
  size = 32,
  align: "left" | "center" | "right" = "left",
  alpha = 1,
): void => {
  const label = rateLabel(rate);
  const isSlow = rate < 0.99;
  tag(c, /%$/.test(label) ? `Speed ${label}` : label, x, y, size, {
    fill: C.panel,
    ink: isSlow ? C.turquoise : C.ivory,
    edge: isSlow ? C.turquoise : C.line,
    align,
    alpha,
  });
};

const SOUNDS: Partial<Record<RelInput, SoundName>> = {
  back: "low",
  down: "mid",
  fwd: "mid",
  up: "mid",
};
/** The sound of every key, at the output frame where the picture shows it. Slow motion spreads them out and keeps their rhythm. */
export const inputCues = (
  performance: Performance,
  map: TimeMap,
  {
    from = -Infinity,
    to = Infinity,
    gain = 1,
  }: { from?: number; to?: number; gain?: number } = {},
): Cue[] =>
  performance.inputs.flatMap(({ frame, input, isDown }) =>
    map
      .passesOf(frame)
      .filter((at) => at >= from && at < to)
      .map((at): Cue => ({
        at,
        sound: isDown ? (SOUNDS[input] ?? "high") : "lift",
        gain: gain * (isDown ? 1 : 0.6),
      })),
  );

/** Small print that says what kind of data this is. */
export const smallPrint = (
  { c, W, H, format }: Stage,
  value: string,
  alpha: number,
): void =>
  text(
    c,
    value,
    format === "wide" ? W - 60 : W / 2,
    format === "tall" ? H - 170 : H - 18,
    {
      size: 24,
      weight: 500,
      align: format === "wide" ? "right" : "center",
      color: C.muted,
      alpha,
    },
  );
