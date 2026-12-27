import type { PadStyle } from "@/types/device";

/** Signed distance to the shell of a controller, in centimetres. Negative is inside. */
type Shell = (x: number, y: number, z: number) => number;

const softMin = (a: number, b: number, k: number): number => {
  const h = Math.max(0, k - Math.abs(a - b)) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const softMax = (a: number, b: number, k: number): number =>
  -softMin(-a, -b, k);

const box = (
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  r: number,
): number => {
  const [qx, qy, qz] = [
    Math.abs(x) - w + r,
    Math.abs(y) - h + r,
    Math.abs(z) - d + r,
  ];
  return (
    Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) +
    Math.min(Math.max(qx, qy, qz), 0) -
    r
  );
};
/** A cone with round ends. */
const horn = (
  x: number,
  y: number,
  z: number,
  a: [number, number, number],
  b: [number, number, number],
  ra: number,
  rb: number,
  flat = 1,
): number => {
  const [px, py, pz] = [x - a[0], (y - a[1]) / flat, z - a[2]];
  const [bx, by, bz] = [b[0] - a[0], (b[1] - a[1]) / flat, b[2] - a[2]];
  const t = Math.min(
    1,
    Math.max(0, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)),
  );
  return (
    (Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t)) *
    Math.min(1, flat)
  );
};
const ball = (
  x: number,
  y: number,
  z: number,
  cx: number,
  cy: number,
  cz: number,
  rx: number,
  ry: number,
  rz: number,
): number => {
  const k0 = Math.hypot((x - cx) / rx, (y - cy) / ry, (z - cz) / rz);
  const k1 = Math.hypot(
    (x - cx) / (rx * rx),
    (y - cy) / (ry * ry),
    (z - cz) / (rz * rz),
  );
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
};

/** Flattens the top, so buttons sit on a plane, and leaves the grips round. */
const withDeck =
  (shell: Shell, height: number): Shell =>
  (x, y, z) =>
    softMax(shell(x, y, z), y - height, 0.7);

interface PadShape {
  shell: Shell;
  /** Half size of the box that holds the shell. */
  size: [number, number, number];
}

const twoHandles = (o: {
  body: [number, number, number];
  bodyAt: number;
  from: [number, number, number];
  to: [number, number, number];
  r: [number, number];
  deck: number;
  k: number;
  pods?: [number, number, number];
}): Shell =>
  withDeck((x, y, z) => {
    const ax = Math.abs(x);
    let d = box(x, y, z - o.bodyAt, ...o.body, 1.5);
    d = softMin(d, horn(ax, y, z, o.from, o.to, o.r[0], o.r[1], 0.92), o.k);
    if (o.pods)
      d = softMin(
        d,
        ball(ax, y, z, o.pods[0], 0.1, o.pods[2], o.pods[1], 1.72, o.pods[1]),
        1.1,
      );
    return d;
  }, o.deck);

export const PAD_SHAPES: Record<PadStyle, PadShape> = {
  dual: {
    shell: twoHandles({
      body: [6.3, 1.65, 3.1],
      bodyAt: -1.5,
      from: [5.5, -0.35, 0.4],
      to: [6.6, -1.7, 4.5],
      r: [2.35, 1.65],
      deck: 1.7,
      k: 2.4,
      pods: [5.1, 3.0, -1.6],
    }),
    size: [9.3, 4.4, 8.6],
  },
  dualClassic: {
    shell: twoHandles({
      body: [6.1, 1.5, 2.8],
      bodyAt: -1.5,
      from: [5.7, -0.4, -0.2],
      to: [6.45, -1.5, 4.5],
      r: [2.05, 1.45],
      deck: 1.55,
      k: 1.8,
      pods: [5.0, 2.9, -1.5],
    }),
    size: [9, 4.2, 8.2],
  },
  offset: {
    shell: twoHandles({
      body: [5.4, 1.75, 3.0],
      bodyAt: -1.4,
      from: [5.2, -0.3, -0.3],
      to: [6.4, -1.9, 4.2],
      r: [2.6, 1.85],
      deck: 1.8,
      k: 2.8,
    }),
    size: [9.5, 4.8, 8.4],
  },
  offsetPaddles: {
    shell: twoHandles({
      body: [5.4, 1.75, 3.0],
      bodyAt: -1.4,
      from: [5.2, -0.3, -0.3],
      to: [6.4, -1.9, 4.2],
      r: [2.6, 1.85],
      deck: 1.8,
      k: 2.8,
    }),
    size: [9.5, 4.8, 8.4],
  },
  nintendo: {
    shell: twoHandles({
      body: [5.6, 1.7, 3.1],
      bodyAt: -1.3,
      from: [5.3, -0.3, -0.2],
      to: [6.1, -1.7, 4.0],
      r: [2.5, 1.85],
      deck: 1.75,
      k: 2.2,
    }),
    size: [9.2, 4.6, 8.2],
  },
  generic: {
    shell: twoHandles({
      body: [5.8, 1.5, 2.9],
      bodyAt: -1.4,
      from: [5.6, -0.3, -0.4],
      to: [5.95, -1.3, 4.1],
      r: [2.3, 1.55],
      deck: 1.6,
      k: 1.8,
    }),
    size: [9.1, 4.2, 7.6],
  },
  six: {
    shell: withDeck(
      (x, y, z) =>
        softMin(
          box(x, y, z + 0.6, 7.6, 1.35, 3.6, 1.3),
          horn(
            Math.abs(x),
            y,
            z,
            [5.9, -0.1, 0],
            [6.4, -0.7, 3.6],
            2.2,
            1.7,
            0.75,
          ),
          1.8,
        ),
      1.35,
    ),
    size: [9.3, 3.4, 6.8],
  },
  fight: {
    shell: withDeck(
      (x, y, z) =>
        softMin(
          box(x, y, z + 0.5, 8.0, 1.3, 3.9, 1.25),
          horn(
            Math.abs(x),
            y,
            z,
            [6.2, -0.1, 0],
            [6.7, -0.6, 3.9],
            2.3,
            1.8,
            0.7,
          ),
          1.7,
        ),
      1.3,
    ),
    size: [9.7, 3.3, 7.2],
  },
};

export const deckOf = (style: PadStyle): number =>
  ({
    dual: 1.7,
    dualClassic: 1.55,
    offset: 1.8,
    offsetPaddles: 1.8,
    nintendo: 1.75,
    generic: 1.6,
    six: 1.35,
    fight: 1.3,
  })[style];
/** The pad floats at the height where two hands would hold it. */
export const PAD_HEIGHT = 6.5;

/** Distance from a point to the shell, for the tests that keep fingers out of the plastic. */
export const padDistance = (
  style: PadStyle,
  [x, y, z]: readonly [number, number, number],
): number => PAD_SHAPES[style].shell(x, y - PAD_HEIGHT, z);
