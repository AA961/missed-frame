import type { GateType } from "@/types/device";
import type { PathPoint } from "@/engine/execution/execution";
import { clamp } from "./math3";

export interface PathShape {
  /** Position where a direction switches on, as a share of the full throw. */
  threshold: number;
  /** How far each axis goes on a diagonal. */
  diagonal: number;
  /** Frames the movement may take before and after the switch. */
  before: number;
  after: number;
}

export const diagonalOf = (gate: GateType): number =>
  gate === "square" ? 1 : gate === "octagon" ? 0.8 : 0.707;

const easeIn = (t: number): number => t * t;
const easeOut = (t: number): number => 1 - (1 - t) * (1 - t);

/**
 * A continuous position for a d-pad, stick or lever that only knows on and off.
 * Every direction switches on or off exactly at its recorded frame, however slowly it is played.
 */
export class PathTrack {
  readonly points: readonly PathPoint[];
  private readonly shape: PathShape;

  constructor(points: readonly PathPoint[], shape: PathShape) {
    this.points = points;
    this.shape = shape;
  }

  private place(point: PathPoint | undefined): [number, number] {
    if (!point) return [0, 0];
    const size = point.x !== 0 && point.y !== 0 ? this.shape.diagonal : 1;
    return [point.x * size, point.y * size];
  }

  /** The spot where the switches change, on the way from one direction to the next. */
  private crossing(
    from: PathPoint | undefined,
    to: PathPoint,
  ): [number, number] {
    const axis = (a: number, b: number, end: number): number => {
      if (a === b) return end;
      if (a !== 0 && b !== 0) return 0;
      return (a || b) * this.shape.threshold;
    };
    const [x, y] = this.place(to);
    const [fx, fy] = this.place(from);
    return [
      axis(from?.x ?? 0, to.x, (x + fx) / 2),
      axis(from?.y ?? 0, to.y, (y + fy) / 2),
    ];
  }

  at(frame: number): [number, number] {
    const { points, shape } = this;
    const next = points.findIndex((point) => point.frame > frame);
    const current = next === -1 ? points.length - 1 : next - 1;
    const here = points[current];
    const held = this.place(here);
    if (here) {
      const room = (next === -1 ? Infinity : points[next].frame) - here.frame;
      const after = Math.min(shape.after, room / 2);
      const t = (frame - here.frame) / after;
      if (t < 1) {
        const from = this.crossing(points[current - 1], here);
        const s = easeOut(clamp(t, 0, 1));
        return [
          from[0] + (held[0] - from[0]) * s,
          from[1] + (held[1] - from[1]) * s,
        ];
      }
    }
    if (next !== -1) {
      const coming = points[next];
      const room = coming.frame - (here?.frame ?? -Infinity);
      const before = Math.min(shape.before, room / 2);
      const t = 1 - (coming.frame - frame) / before;
      if (t > 0) {
        const to = this.crossing(here, coming);
        const s = easeIn(clamp(t, 0, 1));
        return [
          held[0] + (to[0] - held[0]) * s,
          held[1] + (to[1] - held[1]) * s,
        ];
      }
    }
    return held;
  }
}

/** Which way a position counts, with the same threshold the hardware would use. */
export const readPath = (
  [x, y]: [number, number],
  threshold: number,
): { x: -1 | 0 | 1; y: -1 | 0 | 1 } => ({
  x: Math.abs(x) >= threshold - 1e-6 ? (Math.sign(x) as -1 | 1) : 0,
  y: Math.abs(y) >= threshold - 1e-6 ? (Math.sign(y) as -1 | 1) : 0,
});
