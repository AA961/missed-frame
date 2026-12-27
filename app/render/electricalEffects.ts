import type { FighterView } from "@/engine/simulation/fighterActor";
import type { EffectLevel, ElectricPalette } from "./avatars";

export interface ElectricLook {
  level: EffectLevel;
  palette: ElectricPalette;
  isPerfect: boolean;
  /** No flash, and sparks that change four times slower. */
  isCalm: boolean;
  /** A single frame is being studied, so nothing may cover the fist. */
  isStill: boolean;
  /** Fewer small sparks on slower computers. */
  hasSparks: boolean;
}

const FROM = 6;
const TO = 26;
const AMOUNTS: Record<
  EffectLevel,
  {
    bolts: number;
    sparks: number;
    halo: number;
    hasRing: boolean;
    hasBody: boolean;
  }
> = {
  off: { bolts: 0, sparks: 0, halo: 0, hasRing: false, hasBody: false },
  minimal: { bolts: 3, sparks: 0, halo: 0.35, hasRing: false, hasBody: false },
  standard: { bolts: 7, sparks: 6, halo: 0.55, hasRing: true, hasBody: false },
  enhanced: { bolts: 11, sparks: 14, halo: 0.7, hasRing: true, hasBody: true },
};

const isElectric = (view: FighterView): boolean =>
  view.action === "ewgf" &&
  view.isCharged &&
  view.actionFrame >= FROM &&
  view.actionFrame < TO;

const random = (value: number, seed: number): number => {
  const wave = Math.sin((value + seed * 17) * 91.7) * 4375.5;
  return wave - Math.floor(wave);
};

/** One jagged line in a few straight parts, with a short branch. Only lines, so it costs next to nothing. */
const bolt = (
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  reach: number,
  wobble: number,
  seed: number,
  index: number,
): void => {
  const [ax, ay] = [Math.cos(angle), Math.sin(angle)];
  c.moveTo(x, y);
  for (let part = 1; part <= 4; part++) {
    const along = (reach * part) / 4;
    const aside =
      part < 4 ? (random(index * 7 + part, seed) - 0.5) * wobble : 0;
    const [px, py] = [x + ax * along - ay * aside, y + ay * along + ax * aside];
    c.lineTo(px, py);
    if (part === 2 && index % 2 === 0) {
      const turn = angle + (random(index + 70, seed) > 0.5 ? 0.7 : -0.7);
      c.lineTo(
        px + Math.cos(turn) * reach * 0.28,
        py + Math.sin(turn) * reach * 0.28,
      );
      c.moveTo(px, py);
    }
  }
};

/** Draws the electric around the fist. All of it follows from the frame of the action, so a replay shows the same bolts every time. */
export const drawElectric = (
  c: CanvasRenderingContext2D,
  view: FighterView,
  fist: readonly [number, number],
  elbow: readonly [number, number],
  scale: number,
  look: ElectricLook,
): void => {
  if (look.level === "off" || !isElectric(view)) return;
  const { palette, isPerfect, isCalm, isStill } = look;
  const amount = AMOUNTS[look.level];
  const [x, y] = fist;
  const age = view.actionFrame - FROM;
  const life = 1 - age / (TO - FROM);
  const main = isPerfect ? palette.perfect : palette.main;
  c.save();
  c.lineJoin = "miter";
  c.lineCap = "round";

  const halo = c.createRadialGradient(x, y, 0, x, y, scale * 0.42);
  halo.addColorStop(0, main);
  halo.addColorStop(1, "transparent");
  c.globalAlpha =
    amount.halo * life * (isCalm ? 0.45 : 1) * (isStill ? 0.35 : 1);
  c.fillStyle = halo;
  c.fillRect(x - scale * 0.42, y - scale * 0.42, scale * 0.84, scale * 0.84);

  if (amount.hasRing && age < 9) {
    // The ring opens once and is gone. It tells the frame of the hit without hiding the pose.
    c.globalAlpha = 0.85 * (1 - age / 9);
    c.strokeStyle = isPerfect ? palette.perfect : palette.core;
    c.lineWidth = Math.max(1, scale * 0.014 * (1 - age / 12));
    c.beginPath();
    c.ellipse(
      x,
      y,
      scale * (0.1 + age * 0.036),
      scale * (0.075 + age * 0.027),
      -0.5,
      0,
      Math.PI * 2,
    );
    c.stroke();
    if (isPerfect) {
      c.beginPath();
      c.ellipse(
        x,
        y,
        scale * (0.05 + age * 0.026),
        scale * (0.038 + age * 0.02),
        -0.5,
        0,
        Math.PI * 2,
      );
      c.stroke();
    }
  }
  if (!isStill) {
    const seed = Math.floor(view.actionFrame) >> (isCalm ? 3 : 1);
    const wobble = scale * 0.16;
    for (const [first, colour, wide] of [
      [0, main, 3.2],
      [1, palette.spark, 2.2],
      [2, palette.core, 1.5],
    ] as const) {
      c.strokeStyle = colour;
      c.lineWidth = Math.max(1, wide * life * (scale / 260));
      c.globalAlpha = Math.min(1, life * 1.2) * (isCalm ? 0.7 : 1);
      c.beginPath();
      for (let index = first; index < amount.bolts; index += 3)
        bolt(
          c,
          x,
          y,
          random(index, seed) * Math.PI * 2,
          scale * (0.16 + 0.3 * random(index + 40, seed)) * (0.7 + life * 0.4),
          wobble,
          seed,
          index,
        );
      c.stroke();
    }
    if (amount.hasBody) {
      // One arc runs down the forearm.
      c.strokeStyle = palette.core;
      c.globalAlpha = 0.8 * life;
      c.beginPath();
      c.moveTo(x, y);
      for (let part = 1; part <= 5; part++)
        c.lineTo(
          x +
            ((elbow[0] - x) * part) / 5 +
            (random(part, seed) - 0.5) * wobble * 0.7,
          y +
            ((elbow[1] - y) * part) / 5 +
            (random(part + 9, seed) - 0.5) * wobble * 0.7,
        );
      c.stroke();
    }
    if (look.hasSparks) {
      c.fillStyle = palette.core;
      for (let index = 0; index < amount.sparks; index++) {
        const angle = random(index, 3) * Math.PI * 2;
        const away =
          scale * (0.12 + 0.028 * age * (0.5 + random(index + 20, 3)));
        c.globalAlpha = life * 0.9;
        c.fillRect(
          x + Math.cos(angle) * away,
          y + Math.sin(angle) * away + age * age * scale * 0.0009,
          scale * 0.011,
          scale * 0.011,
        );
      }
    }
  }
  c.restore();
};
