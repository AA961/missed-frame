import bind from "@/assets/hands/bind.json";
import {
  RAD,
  clamp,
  cross,
  dist,
  perpendicular,
  sub,
  unit,
  type Frame,
  type Vec3,
} from "./math3";

export const FINGER_NAMES = [
  "thumb",
  "index",
  "middle",
  "ring",
  "little",
] as const;
export type FingerName = (typeof FINGER_NAMES)[number];
export type HandSide = "left" | "right";
export type FingerId = `${HandSide}-${FingerName}`;

export const HAND_SIDES: readonly HandSide[] = ["left", "right"];
export const FINGERS: readonly FingerId[] = HAND_SIDES.flatMap((side) =>
  FINGER_NAMES.map((name) => `${side}-${name}` as FingerId),
);
export const sideOf = (finger: FingerId): HandSide =>
  finger.startsWith("left") ? "left" : "right";
export const nameOf = (finger: FingerId): FingerName =>
  finger.slice(finger.indexOf("-") + 1) as FingerName;
export const fingerId = (side: HandSide, name: FingerName): FingerId =>
  `${side}-${name}`;
export const isFinger = (value: unknown): value is FingerId =>
  (FINGERS as readonly unknown[]).includes(value);

/** Bones in the order used by the skin: the wrist, three for the thumb, then four for each finger. */
export const BONES = 20;
export const firstBone = (name: FingerName): number =>
  name === "thumb" ? 1 : 4 + (FINGER_NAMES.indexOf(name) - 1) * 4;

type BindKey = keyof typeof bind;
const point = (key: string): Vec3 => bind[key as BindKey].at as Vec3;
const upOf = (key: string): Vec3 => bind[key as BindKey].up as Vec3;
const FILE_NAMES: Record<FingerName, string> = {
  thumb: "thumb",
  index: "index-finger",
  middle: "middle-finger",
  ring: "ring-finger",
  little: "pinky-finger",
};

export interface FingerRig {
  name: FingerName;
  /** Where the finger leaves the palm, in palm space. */
  base: Vec3;
  /** Bone lengths up to the middle of the round fingertip. */
  lengths: [number, number, number];
  /** Radius of the fingertip. */
  radius: number;
  /** Radius at each joint, for the simple drawing and the collision tests. */
  widths: [number, number, number];
  /** Sideways angle at rest, positive toward the thumb side. */
  azimuth: number;
  limits: {
    spread: [number, number];
    knuckle: [number, number];
    middle: [number, number];
  };
  /** Relaxed curl in degrees: knuckle, middle joint. */
  relaxed: [number, number];
}

/** From the middle of the last joint to the middle of the round tip, measured on the mesh. */
const TIP_REACH: Record<FingerName, number> = {
  thumb: 1.68,
  index: 1.61,
  middle: 1.78,
  ring: 1.69,
  little: 1.57,
};
const TIP_RADIUS: Record<FingerName, number> = {
  thumb: 0.72,
  index: 0.62,
  middle: 0.66,
  ring: 0.62,
  little: 0.54,
};
const WIDTHS: Record<FingerName, [number, number, number]> = {
  thumb: [1.1, 0.95, 0.86],
  index: [0.9, 0.78, 0.7],
  middle: [0.92, 0.8, 0.72],
  ring: [0.86, 0.75, 0.66],
  little: [0.76, 0.66, 0.58],
};
const SPREAD: Record<FingerName, [number, number]> = {
  thumb: [-60, 60],
  index: [-14, 24],
  middle: [-16, 16],
  ring: [-20, 14],
  little: [-26, 14],
};
const RELAXED: Record<FingerName, [number, number]> = {
  thumb: [16, 22],
  index: [17, 40],
  middle: [19, 44],
  ring: [20, 44],
  little: [18, 40],
};

const makeFinger = (name: FingerName): FingerRig => {
  const file = FILE_NAMES[name];
  const isThumb = name === "thumb";
  const joints = isThumb
    ? ["metacarpal", "phalanx-proximal", "phalanx-distal"]
    : ["phalanx-proximal", "phalanx-intermediate", "phalanx-distal"];
  const [a, b, c] = joints.map((joint) => point(`${file}-${joint}`));
  const first = sub(b, a);
  const [low, high] = SPREAD[name];
  return {
    name,
    base: a,
    lengths: [dist(a, b), dist(b, c), TIP_REACH[name]],
    radius: TIP_RADIUS[name],
    widths: WIDTHS[name],
    azimuth: Math.atan2(first[0], -first[2]),
    limits: {
      spread: [low * RAD, high * RAD],
      knuckle: [-22 * RAD, 88 * RAD],
      middle: [4 * RAD, 108 * RAD],
    },
    relaxed: RELAXED[name],
  };
};
export const RIG = Object.fromEntries(
  FINGER_NAMES.map((name) => [name, makeFinger(name)]),
) as Record<FingerName, FingerRig>;

/** The last joint follows the middle one, as tendons make it do. */
export const LAST_JOINT_SHARE = 0.6;
/** Bending of the two outer thumb joints for a bend between 0 and 1. */
export const thumbBends = (bend: number): [number, number] => [
  (6 + 40 * bend) * RAD,
  (4 + 66 * bend) * RAD,
];

const frameOf = (o: Vec3, forward: Vec3, up: Vec3): Frame => {
  const z = unit([-forward[0], -forward[1], -forward[2]]);
  const y = perpendicular(up, z);
  return { o, x: cross(y, z), y, z };
};

/** Every bone as it is in the untouched mesh. The skin moves by the difference from here. */
export const BIND_FRAMES: readonly Frame[] = (() => {
  const palm: Frame = {
    o: [0, 0, 0],
    x: [1, 0, 0],
    y: [0, 1, 0],
    z: [0, 0, 1],
  };
  const frames: Frame[] = [palm];
  for (const name of FINGER_NAMES) {
    const file = FILE_NAMES[name];
    const isThumb = name === "thumb";
    const joints = isThumb
      ? ["metacarpal", "phalanx-proximal", "phalanx-distal", "tip"]
      : ["phalanx-proximal", "phalanx-intermediate", "phalanx-distal", "tip"];
    if (!isThumb) frames.push(palm);
    joints.slice(0, 3).forEach((joint, index) => {
      const from = point(`${file}-${joint}`);
      const to = point(`${file}-${joints[index + 1]}`);
      frames.push(
        frameOf(
          from,
          sub(to, from),
          isThumb ? upOf(`${file}-${joint}`) : [0, 1, 0],
        ),
      );
    });
  }
  return frames;
})();

/** Direction and nail side of the thumb at rest, in palm space. */
export const THUMB_REST = BIND_FRAMES[1];

export interface PalmAngles {
  /** Fingers turned toward the thumb side, in degrees. */
  yaw: number;
  /** Knuckles raised above the wrist. */
  pitch: number;
  /** Thumb side raised. */
  roll: number;
}

/** Palm axes in the world. For a right hand x is mirrored. */
export const palmFrame = (
  side: HandSide,
  wrist: Vec3,
  { yaw, pitch, roll }: PalmAngles,
): Frame => {
  const [cy, sy, cp, sp, cr, sr] = [
    Math.cos(yaw * RAD),
    Math.sin(yaw * RAD),
    Math.cos(pitch * RAD),
    Math.sin(pitch * RAD),
    Math.cos(roll * RAD),
    Math.sin(roll * RAD),
  ];
  // Forward (-z) turned toward +x by yaw and lifted by pitch.
  const forward: Vec3 = [sy * cp, sp, -cy * cp];
  const level: Vec3 = [cy, 0, sy];
  const up = cross(level, forward);
  const x: Vec3 = [
    level[0] * cr + up[0] * sr,
    level[1] * cr + up[1] * sr,
    level[2] * cr + up[2] * sr,
  ];
  const y: Vec3 = [
    up[0] * cr - level[0] * sr,
    up[1] * cr - level[1] * sr,
    up[2] * cr - level[2] * sr,
  ];
  const m = side === "left" ? 1 : -1;
  return {
    o: wrist,
    x: [x[0] * m, x[1], x[2]],
    y: [y[0] * m, y[1], y[2]],
    z: [-forward[0] * m, -forward[1], -forward[2]],
  };
};

export const limit = (value: number, [low, high]: [number, number]): number =>
  clamp(value, low, high);
