import { cross, dot, unit, type Vec3 } from "@/engine/hands/math3";

/** A rotation as x, y, z, w. */
export type Turn = [number, number, number, number];

export const NO_TURN: Turn = [0, 0, 0, 1];
const RAD = Math.PI / 180;

export const turnAround = (axis: Vec3, radians: number): Turn => {
  const s = Math.sin(radians / 2);
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(radians / 2)];
};
/** First b, then a. */
export const join = (a: Turn, b: Turn): Turn => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
export const undo = (q: Turn): Turn => [-q[0], -q[1], -q[2], q[3]];
export const rotate = (q: Turn, v: Vec3): Vec3 => {
  const [x, y, z, w] = q;
  const tx = 2 * (y * v[2] - z * v[1]);
  const ty = 2 * (z * v[0] - x * v[2]);
  const tz = 2 * (x * v[1] - y * v[0]);
  return [
    v[0] + w * tx + y * tz - z * ty,
    v[1] + w * ty + z * tx - x * tz,
    v[2] + w * tz + x * ty - y * tx,
  ];
};
/** Part of the way from a to b, the short way round. */
export const between = (a: Turn, b: Turn, t: number): Turn => {
  let cos = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const sign = cos < 0 ? -1 : 1;
  cos *= sign;
  let from = 1 - t;
  let to = t;
  if (cos < 0.9995) {
    const angle = Math.acos(cos);
    const s = Math.sin(angle);
    from = Math.sin((1 - t) * angle) / s;
    to = Math.sin(t * angle) / s;
  }
  const q: Turn = [
    a[0] * from + b[0] * to * sign,
    a[1] * from + b[1] * to * sign,
    a[2] * from + b[2] * to * sign,
    a[3] * from + b[3] * to * sign,
  ];
  const size = Math.hypot(...q);
  return [q[0] / size, q[1] / size, q[2] / size, q[3] / size];
};

/** Turned to the left, then leaning toward the opponent, then to the fighter's right. All in degrees and all seen from outside. */
export const facing = (yaw: number, lean: number, side: number): Turn =>
  join(
    turnAround([0, 0, 1], -lean * RAD),
    join(turnAround([1, 0, 0], side * RAD), turnAround([0, 1, 0], yaw * RAD)),
  );

/** The rotation that takes direction a with side s to direction b with side t. */
export const aim = (a: Vec3, s: Vec3, b: Vec3, t: Vec3): Turn => {
  const frame = (main: Vec3, side: Vec3): [Vec3, Vec3, Vec3] => {
    const third = unit(cross(main, side));
    return [main, cross(third, main), third];
  };
  const [a1, a2, a3] = frame(a, s);
  const [b1, b2, b3] = frame(b, t);
  const m = (row: number, column: number): number =>
    b1[row] * a1[column] + b2[row] * a2[column] + b3[row] * a3[column];
  const trace = m(0, 0) + m(1, 1) + m(2, 2);
  if (trace > 0) {
    const k = 0.5 / Math.sqrt(trace + 1);
    return [
      (m(2, 1) - m(1, 2)) * k,
      (m(0, 2) - m(2, 0)) * k,
      (m(1, 0) - m(0, 1)) * k,
      0.25 / k,
    ];
  }
  const i =
    m(0, 0) > m(1, 1) && m(0, 0) > m(2, 2) ? 0 : m(1, 1) > m(2, 2) ? 1 : 2;
  const j = (i + 1) % 3;
  const k = (i + 2) % 3;
  const root = 2 * Math.sqrt(Math.max(1e-12, 1 + m(i, i) - m(j, j) - m(k, k)));
  const q: Turn = [0, 0, 0, (m(k, j) - m(j, k)) / root];
  q[i] = root / 4;
  q[j] = (m(j, i) + m(i, j)) / root;
  q[k] = (m(k, i) + m(i, k)) / root;
  return q;
};

/** The part of a rotation that only spins around `axis`. */
export const twistOf = (q: Turn, axis: Vec3): Turn => {
  const along = dot([q[0], q[1], q[2]], axis);
  const twist: Turn = [axis[0] * along, axis[1] * along, axis[2] * along, q[3]];
  const size = Math.hypot(...twist);
  return size < 1e-9
    ? [...NO_TURN]
    : [twist[0] / size, twist[1] / size, twist[2] / size, twist[3] / size];
};
