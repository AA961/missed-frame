import {
  RAD,
  add,
  clamp,
  cross,
  lerp,
  mix,
  sub,
  unit,
  type Vec3,
} from "@/engine/hands/math3";

/** A camera that circles a point. Shared by the 3D view, the simple view and the labels on top. */
export interface Orbit {
  target: Vec3;
  /** Around the up axis in degrees. Zero is the player's side. */
  yaw: number;
  /** 90 looks straight down. */
  pitch: number;
  distance: number;
}

export const FIELD_OF_VIEW = 28;

export interface Projector {
  eye: Vec3;
  right: Vec3;
  up: Vec3;
  forward: Vec3;
  /** Pixels for one centimetre at a distance of one centimetre. */
  focal: number;
  width: number;
  height: number;
}

export const eyeOf = ({ target, yaw, pitch, distance }: Orbit): Vec3 => {
  const [y, p] = [yaw * RAD, clamp(pitch, -5, 89.5) * RAD];
  return add(target, [
    Math.sin(y) * Math.cos(p) * distance,
    Math.sin(p) * distance,
    Math.cos(y) * Math.cos(p) * distance,
  ]);
};

export const makeProjector = (
  orbit: Orbit,
  width: number,
  height: number,
): Projector => {
  const eye = eyeOf(orbit);
  const forward = unit(sub(orbit.target, eye));
  const right = unit(cross(forward, [0, 1, 0]));
  return {
    eye,
    forward,
    right,
    up: cross(right, forward),
    focal: height / 2 / Math.tan((fieldFor(width, height) * RAD) / 2),
    width,
    height,
  };
};

/** Narrow pictures get a wider angle, so a keyboard still fits. */
export const fieldFor = (width: number, height: number): number => {
  const aspect = width / Math.max(1, height);
  if (aspect >= 1.7) return FIELD_OF_VIEW;
  return (
    (2 *
      Math.atan(
        Math.tan((FIELD_OF_VIEW * RAD) / 2) * (1.7 / Math.max(0.45, aspect)),
      )) /
    RAD
  );
};

/** Screen position and scale of a point. `scale` is pixels for one centimetre there. */
export const project = (
  view: Projector,
  point: Vec3,
): { x: number; y: number; scale: number; depth: number } => {
  const v = sub(point, view.eye);
  const depth = Math.max(
    0.1,
    v[0] * view.forward[0] + v[1] * view.forward[1] + v[2] * view.forward[2],
  );
  const scale = view.focal / depth;
  return {
    x:
      view.width / 2 +
      (v[0] * view.right[0] + v[1] * view.right[1] + v[2] * view.right[2]) *
        scale,
    y:
      view.height / 2 -
      (v[0] * view.up[0] + v[1] * view.up[1] + v[2] * view.up[2]) * scale,
    scale,
    depth,
  };
};

export const blendOrbit = (from: Orbit, to: Orbit, share: number): Orbit => {
  const turn = ((((to.yaw - from.yaw) % 360) + 540) % 360) - 180;
  return {
    target: mix(from.target, to.target, share),
    yaw: from.yaw + turn * share,
    pitch: lerp(from.pitch, to.pitch, share),
    distance: lerp(from.distance, to.distance, share),
  };
};
export const isSameOrbit = (a: Orbit, b: Orbit): boolean =>
  Math.abs(a.yaw - b.yaw) < 0.02 &&
  Math.abs(a.pitch - b.pitch) < 0.02 &&
  Math.abs(a.distance - b.distance) < 0.01 &&
  Math.hypot(...sub(a.target, b.target)) < 0.005;
