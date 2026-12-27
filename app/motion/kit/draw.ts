import type { Dir } from "@/types/input";
import { C } from "../data/colours";
import { clamp, easeOut, lerp, span } from "../engine/time";
import type { Rect, Stage } from "../engine/scene";

type Ctx = CanvasRenderingContext2D;
export const CONDENSED = "'Saira Condensed', 'Arial Narrow', sans-serif";
export const BODY = "'Saira', 'Segoe UI', sans-serif";

export interface TextStyle {
  size: number;
  weight?: 500 | 600 | 700;
  color?: string;
  align?: CanvasTextAlign;
  base?: CanvasTextBaseline;
  family?: string;
  alpha?: number;
  /** Letter spacing in pixels. */
  track?: number;
  /** Digits that keep their place while they count. */
  isTabular?: boolean;
}

export const setFont = (
  c: Ctx,
  { size, weight = 700, family = CONDENSED, track = 0 }: TextStyle,
): void => {
  c.font = `${weight} ${size}px ${family}`;
  c.letterSpacing = `${track}px`;
};
export const widthOf = (c: Ctx, text: string, style: TextStyle): number => {
  setFont(c, style);
  return c.measureText(text).width;
};

export const text = (
  c: Ctx,
  value: string,
  x: number,
  y: number,
  style: TextStyle,
): void => {
  const {
    color = C.ivory,
    align = "left",
    base = "alphabetic",
    alpha = 1,
    isTabular = false,
  } = style;
  if (alpha <= 0.003) return;
  c.save();
  c.globalAlpha *= alpha;
  setFont(c, style);
  c.fillStyle = color;
  c.textBaseline = base;
  c.translate(x, y);
  if (isTabular) {
    // Every digit gets the same room, so a counter does not tremble.
    const room = Math.max(
      ...["0", "4", "8"].map((digit) => c.measureText(digit).width),
    );
    const widths = [...value].map((letter) =>
      /\d/.test(letter) ? room : c.measureText(letter).width,
    );
    const all = widths.reduce((sum, item) => sum + item, 0);
    let at = align === "center" ? -all / 2 : align === "right" ? -all : 0;
    c.textAlign = "center";
    [...value].forEach((letter, index) => {
      c.fillText(letter, at + widths[index] / 2, 0);
      at += widths[index];
    });
  } else {
    c.textAlign = align;
    c.fillText(value, 0, 0);
  }
  c.restore();
};

/** Text in the plain font of the website, broken into lines that fit. Returns how many there are. */
export const paragraph = (
  c: Ctx,
  value: string,
  x: number,
  y: number,
  width: number,
  style: TextStyle,
  leading = 1.35,
): number => {
  const plain: TextStyle = { weight: 500, family: BODY, ...style };
  const lines = value.split(" ").reduce<string[]>((all, word) => {
    const longer = all.length ? `${all[all.length - 1]} ${word}` : word;
    if (all.length && widthOf(c, longer, plain) <= width)
      return [...all.slice(0, -1), longer];
    return [...all, word];
  }, []);
  lines.forEach((part, index) =>
    text(c, part, x, y + index * plain.size * leading, plain),
  );
  return lines.length;
};

/** A line of a headline that rises out of its own baseline. `show` runs from 0 to 1. */
export const riseText = (
  c: Ctx,
  value: string,
  x: number,
  y: number,
  style: TextStyle,
  show: number,
): void => {
  if (show <= 0.002) return;
  const { size } = style;
  if (show >= 0.999) return text(c, value, x, y, style);
  c.save();
  c.beginPath();
  c.rect(-4000, y - size * 1.05, 9000, size * 1.36);
  c.clip();
  text(c, value, x, y + (1 - easeOut(show)) * size * 1.15, {
    ...style,
    alpha: (style.alpha ?? 1) * clamp(show * 2),
  });
  c.restore();
};

/** Lines of a headline, one after the other. Leaves together. */
export const headline = (
  c: Ctx,
  lines: readonly (string | { t: string; color: string })[],
  x: number,
  y: number,
  style: TextStyle,
  frame: number,
  from: number,
  to: number,
  step = 9,
  maxWidth = Infinity,
): void => {
  const out = 1 - span(frame, to - 10, to);
  if (frame < from || out <= 0) return;
  const widest = Math.max(
    ...lines.map((item) =>
      widthOf(c, typeof item === "string" ? item : item.t, style),
    ),
  );
  if (widest > maxWidth)
    style = { ...style, size: Math.floor((style.size * maxWidth) / widest) };
  lines.forEach((line, index) => {
    const { t, color } =
      typeof line === "string" ? { t: line, color: style.color } : line;
    riseText(
      c,
      t,
      x,
      y + index * style.size * 0.96,
      { ...style, color, alpha: (style.alpha ?? 1) * out },
      span(frame, from + index * step, from + index * step + 16),
    );
  });
};

export const round = (
  c: Ctx,
  { x, y, w, h }: Rect,
  radius: number,
  fill?: string | CanvasGradient,
  edge?: string,
  width = 2,
): void => {
  c.beginPath();
  c.roundRect(x, y, w, h, radius);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (!edge) return;
  c.strokeStyle = edge;
  c.lineWidth = width;
  c.stroke();
};

/** Puts a finished 3D picture on whole drawn pixels. Between two pixels it would be blurred, and not the same way each time. */
export const placeSharp = (
  c: Ctx,
  picture: HTMLCanvasElement,
  w: number,
  h: number,
  { x, y }: Rect,
  scale: number,
): void =>
  c.drawImage(
    picture,
    0,
    0,
    w,
    h,
    Math.round(x * scale) / scale,
    Math.round(y * scale) / scale,
    w / scale,
    h / scale,
  );

export const withAlpha = (hex: string, alpha: number): string =>
  `${hex}${Math.round(clamp(alpha) * 255)
    .toString(16)
    .padStart(2, "0")}`;
export const mixHex = (a: string, b: string, share: number): string => {
  const part = (hex: string, index: number): number =>
    parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16);
  return `#${[0, 1, 2]
    .map((index) =>
      Math.round(lerp(part(a, index), part(b, index), clamp(share)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
};

/** The page behind everything, in the burgundy of the website. */
export const ground = ({ c, W, H }: Stage): void => {
  c.fillStyle = C.page;
  c.fillRect(0, 0, W, H);
};

export const veil = (
  { c, W, H }: Stage,
  alpha: number,
  color: string = C.page,
): void => {
  if (alpha <= 0.002) return;
  c.save();
  c.globalAlpha = clamp(alpha);
  c.fillStyle = color;
  c.fillRect(0, 0, W, H);
  c.restore();
};

/** A soft edge on one side of a picture, so it melts into what is next to it. */
export const fadeEdge = (
  c: Ctx,
  { x, y, w, h }: Rect,
  side: "left" | "right" | "top" | "bottom",
  size: number,
  color: string,
): void => {
  const isFlat = side === "left" || side === "right";
  const start =
    side === "left" ? x : side === "right" ? x + w : side === "top" ? y : y + h;
  const end = side === "left" || side === "top" ? start + size : start - size;
  const fill = isFlat
    ? c.createLinearGradient(start, 0, end, 0)
    : c.createLinearGradient(0, start, 0, end);
  fill.addColorStop(0, color);
  fill.addColorStop(1, withAlpha(color, 0));
  c.fillStyle = fill;
  if (isFlat) c.fillRect(Math.min(start, end), y, size, h);
  else c.fillRect(x, Math.min(start, end), w, size);
};

const ANGLES: Record<Exclude<Dir, "n">, number> = {
  f: 0,
  df: 45,
  d: 90,
  db: 135,
  b: 180,
  ub: 225,
  u: 270,
  uf: 315,
};
/** Degrees of a direction on the screen. Left and right change places for the second player. */
export const angleOf = (dir: Exclude<Dir, "n">, isMirrored = false): number =>
  isMirrored ? 180 - ANGLES[dir] : ANGLES[dir];

/** A drawn arrow, so it looks the same with every font. */
export const arrow = (
  c: Ctx,
  x: number,
  y: number,
  size: number,
  degrees: number,
  color: string,
  alpha = 1,
): void => {
  if (alpha <= 0.003) return;
  const u = size / 2;
  c.save();
  c.globalAlpha *= alpha;
  c.translate(x, y);
  c.rotate((degrees * Math.PI) / 180);
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(u, 0);
  c.lineTo(u * 0.08, -u * 0.78);
  c.lineTo(u * 0.08, -u * 0.3);
  c.lineTo(-u * 0.95, -u * 0.3);
  c.lineTo(-u * 0.95, u * 0.3);
  c.lineTo(u * 0.08, u * 0.3);
  c.lineTo(u * 0.08, u * 0.78);
  c.closePath();
  c.fill();
  c.restore();
};

/** The five-point star that stands for neutral. */
export const star = (
  c: Ctx,
  x: number,
  y: number,
  size: number,
  color: string,
  alpha = 1,
  isFilled = false,
): void => {
  if (alpha <= 0.003) return;
  c.save();
  c.globalAlpha *= alpha;
  c.beginPath();
  for (let point = 0; point < 10; point++) {
    const radius = point % 2 ? size * 0.22 : size * 0.5;
    const angle = -Math.PI / 2 + (point * Math.PI) / 5;
    c.lineTo(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius);
  }
  c.closePath();
  c.lineJoin = "round";
  c.lineWidth = Math.max(2, size * 0.09);
  c.strokeStyle = color;
  c.fillStyle = color;
  if (isFilled) c.fill();
  c.stroke();
  c.restore();
};

export type CapState =
  "idle" | "next" | "on" | "held" | "right" | "wrong" | "missed" | "off";
export interface CapLook {
  state: CapState;
  /** 0 is up, 1 is pressed all the way. */
  down?: number;
  tone?: string;
  alpha?: number;
}
const CAP_TONES: Record<
  CapState,
  (tone: string) => [fill: string, edge: string, ink: string]
> = {
  idle: () => [C.panel, C.line, C.ivory],
  next: (tone) => [C.panel, tone, tone],
  on: (tone) => [tone, tone, C.ink],
  held: (tone) => [mixHex(C.panel, tone, 0.4), tone, C.ivory],
  right: (tone) => [C.panel, tone, tone],
  wrong: () => [C.wrong, C.wrong, C.ink],
  missed: () => [C.panel, C.release, C.release],
  off: () => [C.panel, C.raised, C.line],
};

/** A tile of the website with a thick lower edge, which goes away while the key is down. Returns the colour for what is written on it. */
export const cap = (
  c: Ctx,
  rect: Rect,
  {
    state,
    down = state === "on" || state === "held" ? 1 : 0,
    tone = C.direction,
    alpha = 1,
  }: CapLook,
  inside?: (ink: string, middle: { x: number; y: number }) => void,
): void => {
  if (alpha <= 0.003) return;
  const [fill, edge, ink] = CAP_TONES[state](tone);
  const depth = rect.h * 0.045;
  const top = { ...rect, y: rect.y + depth * down };
  const radius = rect.h * 0.1;
  c.save();
  c.globalAlpha *= alpha;
  round(c, { ...rect, y: rect.y + depth }, radius, mixHex(edge, C.ink, 0.25));
  round(c, top, radius, fill, edge, Math.max(2, rect.h * 0.03));
  inside?.(ink, { x: top.x + top.w / 2, y: top.y + top.h / 2 });
  c.restore();
};

export const letterCap = (
  c: Ctx,
  rect: Rect,
  letter: string,
  look: CapLook,
  note?: string,
): void =>
  cap(c, rect, look, (ink, { x, y }) => {
    text(c, letter, x, y + (note ? -rect.h * 0.07 : 0) + rect.h * 0.035, {
      size: rect.h * (letter.length > 2 ? 0.34 : 0.52),
      align: "center",
      base: "middle",
      color: ink,
    });
    if (note)
      text(c, note, x, y + rect.h * 0.31, {
        size: rect.h * 0.17,
        weight: 600,
        align: "center",
        base: "middle",
        color: ink,
        alpha: 0.85,
      });
  });

/** One input the way players write it: an arrow, a star or a number, with its notation below. */
export interface Symbol {
  dir?: Dir;
  attack?: string;
  label?: string;
}
export const symbolOf = (notation: string): Symbol[] => {
  const [first, ...rest] = notation.split("+");
  const dirs: Record<string, Dir> = {
    f: "f",
    b: "b",
    d: "d",
    u: "u",
    "d/f": "df",
    "d/b": "db",
    "u/f": "uf",
    "u/b": "ub",
    N: "n",
  };
  return first in dirs
    ? [{ dir: dirs[first] }, ...rest.map((attack) => ({ attack }))]
    : [first, ...rest].map((attack) => ({ attack }));
};

export const symbolInk = (
  c: Ctx,
  { dir, attack }: Symbol,
  x: number,
  y: number,
  size: number,
  ink: string,
  isMirrored = false,
): void => {
  if (attack)
    text(c, attack, x, y + size * 0.05, {
      size: size * 1.02,
      align: "center",
      base: "middle",
      color: ink,
    });
  else if (dir === "n") star(c, x, y, size * 0.86, ink);
  else if (dir) arrow(c, x, y, size * 0.92, angleOf(dir, isMirrored), ink);
};

/** A small word on a plate. Returns its width. */
export const tag = (
  c: Ctx,
  value: string,
  x: number,
  y: number,
  size: number,
  {
    fill = C.panel,
    ink = C.ivory,
    edge,
    align = "left",
    alpha = 1,
  }: {
    fill?: string;
    ink?: string;
    edge?: string;
    align?: "left" | "center" | "right";
    alpha?: number;
  } = {},
): number => {
  const w = widthOf(c, value, { size, weight: 700 }) + size * 0.9;
  if (alpha <= 0.003) return w;
  const left = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
  c.save();
  c.globalAlpha *= alpha;
  round(
    c,
    { x: left, y: y - size * 0.72, w, h: size * 1.44 },
    size * 0.2,
    fill,
    edge,
    Math.max(2, size * 0.07),
  );
  text(c, value, left + w / 2, y + size * 0.05, {
    size,
    align: "center",
    base: "middle",
    color: ink,
  });
  c.restore();
  return w;
};

export const line = (
  c: Ctx,
  points: readonly (readonly [number, number])[],
  color: string,
  width: number,
  alpha = 1,
  dash: number[] = [],
): void => {
  if (alpha <= 0.003 || points.length < 2) return;
  c.save();
  c.globalAlpha *= alpha;
  c.strokeStyle = color;
  c.lineWidth = width;
  c.setLineDash(dash);
  c.beginPath();
  points.forEach(([x, y], index) => (index ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.stroke();
  c.restore();
};

/** The mark of the app, on its own grid of 44 by 28. `show` draws the three parts one after the other. */
export const mark = (
  c: Ctx,
  x: number,
  y: number,
  height: number,
  show = 1,
): void => {
  const parts: [string, string][] = [
    ["M16 1h9L9.5 27H0z", C.turquoise],
    ["M30.5 1h9.5L24.5 27H15z", C.turquoise],
    ["M37 11.5 44 21v6H28z", C.ivory],
  ];
  c.save();
  c.translate(x, y);
  c.scale(height / 28, height / 28);
  parts.forEach(([path, color], index) => {
    const part = easeOut(span(show, index * 0.25, index * 0.25 + 0.5));
    if (part <= 0) return;
    c.save();
    c.beginPath();
    c.rect(-2, 28 - 28 * part, 50, 28 * part);
    c.clip();
    c.fillStyle = color;
    c.fill(new Path2D(path));
    c.restore();
  });
  c.restore();
};
export const MARK_RATIO = 44 / 28;

/** The name of the app beside or below its mark. */
export const wordmark = (
  c: Ctx,
  x: number,
  y: number,
  size: number,
  show: number,
  isStacked = false,
): void => {
  const style: TextStyle = { size };
  const first = widthOf(c, "Tekken ", style);
  const second = widthOf(c, "Execution Lab", style);
  if (isStacked) {
    mark(
      c,
      x - (size * 1.5 * MARK_RATIO) / 2,
      y - size * 2.65,
      size * 1.5,
      span(show, 0, 0.6),
    );
    riseText(
      c,
      "Tekken",
      x,
      y,
      { ...style, align: "center" },
      span(show, 0.4, 0.8),
    );
    riseText(
      c,
      "Execution Lab",
      x,
      y + size * 0.98,
      { ...style, align: "center", color: C.turquoise },
      span(show, 0.55, 1),
    );
    return;
  }
  const height = size * 0.78;
  const icon = height * MARK_RATIO + size * 0.34;
  const left = x - (icon + first + second) / 2;
  mark(c, left, y - height * 0.96, height, span(show, 0, 0.6));
  riseText(c, "Tekken", left + icon, y, style, span(show, 0.4, 0.8));
  riseText(
    c,
    "Execution Lab",
    left + icon + first,
    y,
    { ...style, color: C.turquoise },
    span(show, 0.55, 1),
  );
};
