import type { RelInput } from "@/types/input";
import { C } from "../data/colours";
import type { HeldBar, Performance } from "../data/performance";
import type { Rect } from "../engine/scene";
import { clamp } from "../engine/time";
import {
  cap,
  line,
  paragraph,
  round,
  symbolInk,
  symbolOf,
  tag,
  text,
  withAlpha,
  type CapState,
} from "./draw";

type Ctx = CanvasRenderingContext2D;
/** Back that stays down this long is the key that is held through the whole chain. */
const ANCHOR = 8;
const isAnchor = ({ input, from, to }: HeldBar): boolean =>
  input === "back" && to - from >= ANCHOR;
const TILES: Partial<Record<RelInput, string>> = {
  back: C.raised,
  down: C.turquoise,
  fwd: C.ivory,
};

export interface PressRow {
  name: string;
  take: Performance;
  /** What was pressed ends at the cursor. What should be pressed is there from the start. */
  isLive?: boolean;
  /** A stretch that broke the chain, with its words. */
  broken?: { from: number; to: number; text: string; alpha: number };
}
export interface PressLook {
  now: number;
  /** Simulation frames from the left to the right edge. */
  frames: number;
  /** Where the present stands, from 0 at the left to 1. */
  cursor?: number;
  alpha?: number;
}

/** The Press and You lines of the Practice page: single taps on top, the held key below, and everything runs into the cursor. */
export const pressLane = (
  c: Ctx,
  rect: Rect,
  rows: readonly PressRow[],
  { now, frames, cursor = 0.3, alpha = 1 }: PressLook,
): void => {
  if (alpha <= 0.003) return;
  const room = rect.h / rows.length;
  const isTight = rows.length > 1;
  const side = room * 0.62 + 30;
  const left = rect.x + side;
  const w = rect.w - side;
  const at = (frame: number): number =>
    left + w * (cursor + (frame - now) / frames);
  const reach = [
    now - frames * cursor - 1,
    now + frames * (1 - cursor) + 1,
  ] as const;
  c.save();
  c.globalAlpha *= alpha;
  round(c, rect, 8, C.panel);
  rows.forEach(({ name, take, isLive = false, broken }, index) => {
    const top = rect.y + index * room;
    if (index)
      line(
        c,
        [
          [rect.x, top],
          [rect.x + rect.w, top],
        ],
        C.raised,
        2,
      );
    text(c, name, rect.x + 20, top + room * 0.52, {
      size: Math.min(38, room * 0.27),
      weight: 600,
      base: "middle",
      color: C.ivory,
    });
    c.save();
    c.beginPath();
    c.rect(left, top, w, room);
    c.clip();
    const tileTop = top + room * (isTight ? 0.27 : 0.24);
    const tileH = room * (isTight ? 0.37 : 0.4);
    const holdTop = top + room * 0.68;
    const holdH = room * (isTight ? 0.26 : 0.2);
    for (const bar of take.bars) {
      const end = isLive ? Math.min(bar.to, now) : bar.to;
      if (end <= bar.from || bar.from > reach[1] || end < reach[0]) continue;
      const isPast = !isLive && bar.to <= now;
      c.save();
      if (isPast) c.globalAlpha *= 0.45;
      const key = take.keyOf(bar.input);
      if (isAnchor(bar)) {
        const box = {
          x: at(bar.from),
          y: holdTop,
          w: at(end) - at(bar.from),
          h: holdH,
        };
        c.globalAlpha = alpha;
        round(c, box, 4, C.line);
        if (box.w > 170)
          text(
            c,
            isLive ? `${key} held` : `Keep ${key} held`,
            Math.max(left, box.x) + 12,
            holdTop + holdH / 2 + 1,
            {
              size: holdH * (isTight ? 0.94 : 0.82),
              weight: 600,
              base: "middle",
            },
          );
      } else {
        const box = {
          x: at(bar.from),
          y: tileTop,
          w: Math.max(4, at(end) - at(bar.from) - 2),
          h: tileH,
        };
        round(c, box, 5, TILES[bar.input] ?? C.attack);
        const size = Math.min(tileH * 0.74, box.w * 0.82);
        if (size > 12)
          text(c, key, box.x + box.w / 2, box.y + tileH / 2 + size * 0.05, {
            size,
            align: "center",
            base: "middle",
            color: bar.input === "back" ? C.ivory : C.ink,
          });
      }
      c.restore();
    }
    // The notation of each moment, above its tile.
    if (!isLive)
      for (const state of take.states) {
        if (state.from < 8 || state.from > reach[1] || state.to < reach[0])
          continue;
        text(
          c,
          state.notation,
          at(state.from) + 4,
          top + room * (isTight ? 0.22 : 0.18),
          {
            size: Math.min(28, room * (isTight ? 0.24 : 0.17)),
            weight: 600,
            color: state.to <= now ? C.line : C.muted,
          },
        );
      }
    if (broken && broken.alpha > 0) {
      const end = isLive ? Math.min(broken.to, now) : broken.to;
      if (end > broken.from) {
        const box = {
          x: at(broken.from),
          y: tileTop,
          w: at(end) - at(broken.from),
          h: tileH,
        };
        round(c, box, 5, C.wrong);
        const size = Math.min(tileH * 0.68, 44);
        c.save();
        c.beginPath();
        c.rect(box.x, box.y, box.w, box.h);
        c.clip();
        text(c, broken.text, box.x + box.w / 2, box.y + tileH / 2 + 2, {
          size,
          align: "center",
          base: "middle",
          color: C.ink,
          alpha: broken.alpha,
        });
        c.restore();
      }
    }
    c.restore();
  });
  line(
    c,
    [
      [at(now), rect.y - 8],
      [at(now), rect.y + rect.h + 8],
    ],
    C.ivory,
    5,
  );
  c.restore();
};

export interface KeyCard {
  key: string;
  /** Notation in the corner. */
  corner: string;
  word: string;
  state: CapState;
}
/** The three big keys of the Practice page: which one stays, which one goes, which one was wrong. */
export const keyCards = (
  c: Ctx,
  x: number,
  y: number,
  size: number,
  cards: readonly KeyCard[],
  alpha = 1,
): number => {
  cards.forEach(({ key, corner, word, state }, index) => {
    const rect = { x: x + index * size * 1.12, y, w: size, h: size };
    cap(c, rect, { state, alpha, tone: C.turquoise }, (ink, middle) => {
      text(c, key, middle.x, middle.y - size * 0.06, {
        size: size * 0.42,
        align: "center",
        base: "middle",
        color: ink,
      });
      text(c, word, middle.x, middle.y + size * 0.31, {
        size: size * 0.18,
        weight: 600,
        align: "center",
        base: "middle",
        color: ink,
      });
      text(c, corner, rect.x + size * 0.14, rect.y + size * 0.19, {
        size: size * 0.17,
        weight: 600,
        align: "center",
        base: "middle",
        color: ink,
        alpha: 0.75,
      });
    });
  });
  return cards.length * size * 1.12 - size * 0.12;
};

/** What the app says about a mistake: its name, what happened and what to do. The words come from the app. */
export const coach = (
  c: Ctx,
  { x, y, w }: Pick<Rect, "x" | "y" | "w">,
  advice: { title: string; what: string; fix: string },
  {
    size = 56,
    show = 1,
    fixed = 1,
  }: { size?: number; show?: number; fixed?: number } = {},
): void => {
  if (show <= 0.003) return;
  const s = size * 0.2;
  line(
    c,
    [
      [x + 4, y - size * 0.32 - s],
      [x + 4 + 2 * s, y - size * 0.32 + s],
    ],
    C.wrong,
    size * 0.075,
    show,
  );
  line(
    c,
    [
      [x + 4 + 2 * s, y - size * 0.32 - s],
      [x + 4, y - size * 0.32 + s],
    ],
    C.wrong,
    size * 0.075,
    show,
  );
  text(c, advice.title, x + size * 0.72, y, {
    size,
    color: C.wrong,
    alpha: show,
  });
  const plain = size * 0.54;
  const lines = paragraph(c, advice.what, x, y + size * 0.86, w, {
    size: plain,
    color: C.ivory,
    alpha: clamp(show),
  });
  paragraph(
    c,
    advice.fix,
    x,
    y + size * 0.86 + lines * plain * 1.35 + plain * 0.35,
    w,
    { size: plain, weight: 600, color: C.turquoise, alpha: clamp(fixed) },
  );
};

/** The name of a mistake over the stage, as the Practice page shows it. */
export const verdict = (
  c: Ctx,
  value: string,
  x: number,
  y: number,
  size: number,
  color: string,
  alpha: number,
): void => {
  tag(c, value, x, y, size, {
    fill: C.panel,
    ink: color,
    align: "center",
    alpha,
  });
};

/** The small counters in the corner of the stage. */
export const counters = (
  c: Ctx,
  right: number,
  y: number,
  size: number,
  items: readonly { value: string; name: string; isOn?: boolean }[],
  alpha = 1,
): void => {
  if (alpha <= 0.003) return;
  c.save();
  c.globalAlpha *= alpha;
  const w = size * 2.7;
  items.forEach(({ value, name, isOn = false }, index) => {
    const x = right - (items.length - index) * (w + 12) + 12;
    round(
      c,
      { x, y, w, h: size * 1.85 },
      8,
      withAlpha(C.panel, 0.96),
      isOn ? C.turquoise : undefined,
      3,
    );
    text(c, value, x + size * 0.28, y + size * 0.98, {
      size,
      color: isOn ? C.turquoise : C.ivory,
      isTabular: true,
    });
    text(c, name, x + size * 0.28, y + size * 1.52, {
      size: size * 0.44,
      weight: 600,
      color: C.muted,
    });
  });
  c.restore();
};

export interface StepTile {
  notation: string;
  /** The key as the site writes it: "S", "let go" or "only A". */
  word: string;
  state: CapState;
}
/** The steps of a move as the Practice page shows them over the floor. */
export const stepTiles = (
  c: Ctx,
  middle: number,
  y: number,
  size: number,
  tiles: readonly StepTile[],
  {
    isMirrored = false,
    alpha = 1,
  }: { isMirrored?: boolean; alpha?: number } = {},
): void => {
  if (alpha <= 0.003) return;
  const h = size * 1.42;
  const pitch = size * 1.1;
  const left = middle - (tiles.length * pitch - size * 0.1) / 2;
  c.save();
  c.globalAlpha *= alpha;
  tiles.forEach(({ notation, word, state }, index) => {
    const rect = { x: left + index * pitch, y, w: size, h };
    const isOn = state === "on";
    round(
      c,
      rect,
      size * 0.1,
      state === "wrong" ? C.wrong : isOn ? C.turquoise : C.panel,
      state === "right" || state === "next" ? C.turquoise : undefined,
      3,
    );
    const ink = isOn || state === "wrong" ? C.ink : C.ivory;
    const [symbol, second] = symbolOf(notation);
    const x = rect.x + size / 2;
    if (second) {
      symbolInk(
        c,
        symbol,
        x - size * 0.24,
        y + size * 0.36,
        size * 0.36,
        ink,
        isMirrored,
      );
      text(c, "+", x, y + size * 0.38, {
        size: size * 0.24,
        align: "center",
        base: "middle",
        color: ink,
      });
      symbolInk(c, second, x + size * 0.24, y + size * 0.36, size * 0.36, ink);
    } else
      symbolInk(c, symbol, x, y + size * 0.36, size * 0.42, ink, isMirrored);
    text(c, notation, x, y + size * 0.86, {
      size: size * 0.29,
      align: "center",
      base: "middle",
      color: ink,
    });
    text(c, word, x, y + size * 1.18, {
      size: size * 0.23,
      weight: 600,
      align: "center",
      base: "middle",
      color: ink,
      alpha: 0.85,
    });
  });
  c.restore();
};
