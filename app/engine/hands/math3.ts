/** Small vector helpers for the hand solver. Centimetres, x right, y up, z toward the player. */
export type Vec3 = [number, number, number];

export const vec = (x = 0, y = 0, z = 0): Vec3 => [x, y, z];
export const add = (a: Vec3, b: Vec3): Vec3 => [
  a[0] + b[0],
  a[1] + b[1],
  a[2] + b[2],
];
export const sub = (a: Vec3, b: Vec3): Vec3 => [
  a[0] - b[0],
  a[1] - b[1],
  a[2] - b[2],
];
export const scale = (a: Vec3, s: number): Vec3 => [
  a[0] * s,
  a[1] * s,
  a[2] * s,
];
/** a + b * s */
export const along = (a: Vec3, b: Vec3, s: number): Vec3 => [
  a[0] + b[0] * s,
  a[1] + b[1] * s,
  a[2] + b[2] * s,
];
export const dot = (a: Vec3, b: Vec3): number =>
  a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const len = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);
export const dist = (a: Vec3, b: Vec3): number =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const unit = (a: Vec3): Vec3 => {
  const size = len(a) || 1;
  return [a[0] / size, a[1] / size, a[2] / size];
};
export const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
export const lerp = (a: number, b: number, t: number): number =>
  a + (b - a) * t;
export const clamp = (value: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, value));
export const smooth = (t: number): number => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};
export const RAD = Math.PI / 180;

/** Part of `a` that is perpendicular to the unit vector `axis`, as a unit vector. */
export const perpendicular = (a: Vec3, axis: Vec3): Vec3 =>
  unit(along(a, axis, -dot(a, axis)));

/** Rotates `v` around the unit vector `axis`. */
export const spin = (v: Vec3, axis: Vec3, angle: number): Vec3 => {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const k = dot(axis, v) * (1 - c);
  const w = cross(axis, v);
  return [
    v[0] * c + w[0] * s + axis[0] * k,
    v[1] * c + w[1] * s + axis[1] * k,
    v[2] * c + w[2] * s + axis[2] * k,
  ];
};

/** Shortest rotation that takes unit vector `from` to unit vector `to`, applied to `v`. */
export const swing = (v: Vec3, from: Vec3, to: Vec3): Vec3 => {
  const axis = cross(from, to);
  const size = len(axis);
  if (size < 1e-9) return v;
  return spin(
    v,
    [axis[0] / size, axis[1] / size, axis[2] / size],
    Math.atan2(size, dot(from, to)),
  );
};

/** A position with three axes. The axes of a right hand are mirrored, so one solver serves both hands. */
export interface Frame {
  o: Vec3;
  x: Vec3;
  y: Vec3;
  z: Vec3;
}

export const toWorld = (frame: Frame, p: Vec3): Vec3 => [
  frame.o[0] + frame.x[0] * p[0] + frame.y[0] * p[1] + frame.z[0] * p[2],
  frame.o[1] + frame.x[1] * p[0] + frame.y[1] * p[1] + frame.z[1] * p[2],
  frame.o[2] + frame.x[2] * p[0] + frame.y[2] * p[1] + frame.z[2] * p[2],
];
export const turnToWorld = (frame: Frame, v: Vec3): Vec3 => [
  frame.x[0] * v[0] + frame.y[0] * v[1] + frame.z[0] * v[2],
  frame.x[1] * v[0] + frame.y[1] * v[1] + frame.z[1] * v[2],
  frame.x[2] * v[0] + frame.y[2] * v[1] + frame.z[2] * v[2],
];
export const toLocal = (frame: Frame, p: Vec3): Vec3 => {
  const v = sub(p, frame.o);
  return [dot(v, frame.x), dot(v, frame.y), dot(v, frame.z)];
};
export const turnToLocal = (frame: Frame, v: Vec3): Vec3 => [
  dot(v, frame.x),
  dot(v, frame.y),
  dot(v, frame.z),
];
