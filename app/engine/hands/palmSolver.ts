import { RAD, clamp, dot, type Frame, type Vec3 } from "./math3";
import { bendFinger, relaxThumb } from "./fingerSolver";
import {
  RIG,
  palmFrame,
  type FingerName,
  type HandSide,
  type PalmAngles,
} from "./rig";

export interface PalmHome {
  finger: Exclude<FingerName, "thumb">;
  /** Where the middle of the fingertip should be. */
  at: Vec3;
  weight?: number;
}

export interface PalmPose {
  wrist: Vec3;
  angles: PalmAngles;
}

/** Knuckles above the wrist and a slight roll to the little finger, as in a relaxed hand on a desk. */
const DESK = { pitch: 17, roll: -5, yaw: 9 };

const ORIGIN: Vec3 = [0, 0, 0];
/** Tip of a relaxed finger, seen from the wrist, for a palm that points straight ahead. */
const relaxedTip = (
  name: PalmHome["finger"],
  size: number,
  pitch: number,
  roll: number,
): Vec3 => {
  const palm = palmFrame("left", ORIGIN, { yaw: 0, pitch, roll });
  const [knuckle, middle] = RIG[name].relaxed;
  const tip = bendFinger(name, palm, 0, knuckle * RAD, middle * RAD).joints[3];
  return [tip[0] * size, tip[1] * size, tip[2] * size];
};

/**
 * Puts the palm where all home keys are reached with relaxed fingers.
 * Two dimensions are fitted by turning and moving the hand, the height follows from the curl.
 */
export const fitPalm = (
  side: HandSide,
  homes: readonly PalmHome[],
  size: number,
  tilt: Partial<typeof DESK> = {},
): PalmPose => {
  const { pitch, roll, yaw } = { ...DESK, ...tilt };
  const m = side === "left" ? 1 : -1;
  const points = homes.map((home) => ({
    rest: relaxedTip(home.finger, size, pitch, roll),
    goal: [home.at[0] * m, home.at[1], home.at[2]] as Vec3,
    weight: home.weight ?? 1,
  }));
  const total = points.reduce((sum, item) => sum + item.weight, 0) || 1;
  const mean = (pick: (item: (typeof points)[number]) => number): number =>
    points.reduce((sum, item) => sum + pick(item) * item.weight, 0) / total;
  const [rx, ry, rz] = [
    mean((item) => item.rest[0]),
    mean((item) => item.rest[1]),
    mean((item) => item.rest[2]),
  ];
  const [gx, gy, gz] = [
    mean((item) => item.goal[0]),
    mean((item) => item.goal[1]),
    mean((item) => item.goal[2]),
  ];
  // Yaw turns -z toward +x: x' = x cos - z sin, z' = x sin + z cos.
  let c = 6 * Math.cos(yaw * RAD);
  let s = 6 * Math.sin(yaw * RAD);
  for (const { rest, goal, weight } of points) {
    const [x, z] = [rest[0] - rx, rest[2] - rz];
    const [u, w] = [goal[0] - gx, goal[2] - gz];
    c += weight * (x * u + z * w);
    s += weight * (x * w - z * u);
  }
  const turn = clamp(Math.atan2(s, c), -34 * RAD, 40 * RAD);
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const wrist: Vec3 = [
    (gx - (rx * cos - rz * sin)) * m,
    gy - ry,
    gz - (rx * sin + rz * cos),
  ];
  return { wrist, angles: { yaw: turn / RAD, pitch, roll } };
};

/** A hand that lies beside a flat d-pad with only the thumb on it. The other fingertips rest at the same height. */
export const palmForThumb = (
  side: HandSide,
  at: Vec3,
  size: number,
): PalmPose => {
  const { pitch, roll, yaw } = DESK;
  const thumb = relaxThumb(
    palmFrame("left", ORIGIN, { yaw, pitch, roll }),
    size,
  ).joints[3];
  const m = side === "left" ? 1 : -1;
  return {
    wrist: [
      at[0] - thumb[0] * m,
      at[1] - relaxedTip("middle", size, pitch, roll)[1],
      at[2] - thumb[2],
    ],
    angles: { yaw, pitch, roll },
  };
};

/** Resting tip of a finger that has nothing to do, for a palm that is already placed. */
export const idleTip = (
  name: Exclude<FingerName, "thumb">,
  palm: Frame,
  size: number,
): Vec3 => {
  const [knuckle, middle] = RIG[name].relaxed;
  const wide: Frame = {
    o: palm.o,
    x: [palm.x[0] * size, palm.x[1] * size, palm.x[2] * size],
    y: [palm.y[0] * size, palm.y[1] * size, palm.y[2] * size],
    z: [palm.z[0] * size, palm.z[1] * size, palm.z[2] * size],
  };
  return bendFinger(name, wide, 0, knuckle * RAD, middle * RAD).joints[3];
};

/** True when the back of the hand faces up, which is what a hand on a desk looks like. */
export const isPalmDown = (palm: Frame): boolean => dot(palm.y, [0, 1, 0]) > 0;
