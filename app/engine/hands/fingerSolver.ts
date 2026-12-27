import {
  along,
  clamp,
  cross,
  dot,
  len,
  perpendicular,
  scale,
  spin,
  sub,
  swing,
  toLocal,
  toWorld,
  turnToLocal,
  turnToWorld,
  unit,
  type Frame,
  type Vec3,
} from "./math3";
import {
  LAST_JOINT_SHARE,
  RIG,
  THUMB_REST,
  limit,
  thumbBends,
  type FingerName,
} from "./rig";

/** One solved finger in the world. */
export interface FingerPose {
  /** Knuckle, middle joint, last joint and the middle of the round tip. */
  joints: [Vec3, Vec3, Vec3, Vec3];
  /** Frames of the three bones, for the skin. */
  bones: [Frame, Frame, Frame];
  /** Sideways, knuckle, middle and last joint, in radians. For the thumb: roll, swing, two bends. */
  angles: [number, number, number, number];
  /** How far the tip stayed from its target, in centimetres. Above zero means out of reach. */
  miss: number;
}

const bone = (o: Vec3, forward: Vec3, up: Vec3): Frame => {
  const z = scale(forward, -1);
  return { o, x: cross(up, z), y: up, z };
};

/** Places the palm-space bone in the world. The cross product must follow the hand, not the mirror. */
const place = (palm: Frame, local: Frame): Frame => ({
  o: toWorld(palm, local.o),
  x: turnToWorld(palm, local.x),
  y: turnToWorld(palm, local.y),
  z: turnToWorld(palm, local.z),
});

/** Forward kinematics of a finger from its joint angles. */
export const bendFinger = (
  name: Exclude<FingerName, "thumb">,
  palm: Frame,
  spread: number,
  knuckle: number,
  middle: number,
  last = middle * LAST_JOINT_SHARE,
  miss = 0,
): FingerPose => {
  const { base, lengths, azimuth } = RIG[name];
  const heading = azimuth + spread;
  const level: Vec3 = [Math.sin(heading), 0, -Math.cos(heading)];
  const joints: Vec3[] = [base];
  const bones: Frame[] = [];
  let angle = 0;
  [knuckle, middle, last].forEach((bend, index) => {
    angle += bend;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const forward: Vec3 = [level[0] * c, -s, level[2] * c];
    const up: Vec3 = [level[0] * s, c, level[2] * s];
    bones.push(place(palm, bone(joints[index], forward, up)));
    joints.push(along(joints[index], forward, lengths[index]));
  });
  return {
    joints: joints.map((joint) => toWorld(palm, joint)) as FingerPose["joints"],
    bones: bones as FingerPose["bones"],
    angles: [spread, knuckle, middle, last],
    miss,
  };
};

const reachOf = (
  [a, b, c]: [number, number, number],
  middle: number,
): { size: number; angle: number } => {
  const outer = middle * (1 + LAST_JOINT_SHARE);
  const x = a + b * Math.cos(middle) + c * Math.cos(outer);
  const y = b * Math.sin(middle) + c * Math.sin(outer);
  return { size: Math.hypot(x, y), angle: Math.atan2(y, x) };
};

/** Finds the bend that gives a chain the wanted length. The length only ever shrinks as the bend grows. */
const bendFor = (
  size: number,
  low: number,
  high: number,
  sizeAt: (bend: number) => number,
): number => {
  if (sizeAt(low) <= size) return low;
  if (sizeAt(high) >= size) return high;
  let [from, to] = [low, high];
  for (let i = 0; i < 26; i++) {
    const half = (from + to) / 2;
    if (sizeAt(half) > size) from = half;
    else to = half;
  }
  return (from + to) / 2;
};

/** Joint angles that bring the middle of the fingertip to a point in the world, inside the limits of a real finger. */
export const reachWith = (
  name: FingerName,
  palm: Frame,
  target: Vec3,
  size = 1,
  padNormal?: Vec3,
): FingerPose => {
  if (name === "thumb") return reachWithThumb(palm, target, size, padNormal);
  const { base, lengths, azimuth, limits } = RIG[name];
  const goal = scale(toLocal(palm, target), 1 / size);
  const v = sub(goal, base);
  const spread = limit(Math.atan2(v[0], -v[2]) - azimuth, limits.spread);
  const heading = azimuth + spread;
  const flat = v[0] * Math.sin(heading) - v[2] * Math.cos(heading);
  const middle = bendFor(
    Math.hypot(flat, v[1]),
    limits.middle[0],
    limits.middle[1],
    (bend) => reachOf(lengths, bend).size,
  );
  const knuckle = limit(
    Math.atan2(-v[1], flat) - reachOf(lengths, middle).angle,
    limits.knuckle,
  );
  const pose = bendFinger(name, scaled(palm, size), spread, knuckle, middle);
  pose.miss = len(sub(pose.joints[3], target));
  return pose;
};

/** The same palm with longer axes, for a bigger or smaller hand. */
export const scaled = (palm: Frame, size: number): Frame =>
  size === 1
    ? palm
    : {
        o: palm.o,
        x: scale(palm.x, size),
        y: scale(palm.y, size),
        z: scale(palm.z, size),
      };

const THUMB_ROLL = 0.75;

/** The thumb turns at its root and bends at the two outer joints. */
const reachWithThumb = (
  palm: Frame,
  target: Vec3,
  size: number,
  padNormal?: Vec3,
): FingerPose => {
  const { base, lengths } = RIG.thumb;
  const goal = scale(toLocal(palm, target), 1 / size);
  const v = sub(goal, base);
  const wanted = len(v);
  const tipOf = (bend: number): { x: number; y: number } => {
    const [first, second] = thumbBends(bend);
    return {
      x:
        lengths[0] +
        lengths[1] * Math.cos(first) +
        lengths[2] * Math.cos(first + second),
      y: -lengths[1] * Math.sin(first) - lengths[2] * Math.sin(first + second),
    };
  };
  const bend = bendFor(wanted, 0, 1, (value) =>
    Math.hypot(tipOf(value).x, tipOf(value).y),
  );
  const tip = tipOf(bend);
  const restForward = scale(THUMB_REST.z, -1);
  const from = unit([
    restForward[0] * tip.x + THUMB_REST.y[0] * tip.y,
    restForward[1] * tip.x + THUMB_REST.y[1] * tip.y,
    restForward[2] * tip.x + THUMB_REST.y[2] * tip.y,
  ]);
  const to = unit(v);
  let forward = swing(restForward, from, to);
  let up = swing(THUMB_REST.y, from, to);
  let roll = 0;
  if (padNormal) {
    // Turn the thumb around its own reach until the pad faces the surface, as far as a thumb can roll.
    const goalUp = perpendicular(turnToLocal(palm, padNormal), to);
    const nowUp = perpendicular(up, to);
    roll = clamp(
      Math.atan2(dot(cross(nowUp, goalUp), to), dot(nowUp, goalUp)),
      -THUMB_ROLL,
      THUMB_ROLL,
    );
    forward = spin(forward, to, roll);
    up = spin(up, to, roll);
  }
  return bendThumb(
    scaled(palm, size),
    forward,
    up,
    bend,
    [roll, Math.acos(clamp(dot(from, to), -1, 1))],
    target,
  );
};

const bendThumb = (
  palm: Frame,
  forward: Vec3,
  up: Vec3,
  bend: number,
  [roll, turn]: [number, number],
  target?: Vec3,
): FingerPose => {
  const { base, lengths } = RIG.thumb;
  const [first, second] = thumbBends(bend);
  const joints: Vec3[] = [base];
  const bones: Frame[] = [];
  [0, first, first + second].forEach((angle, index) => {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const f: Vec3 = [
      forward[0] * c - up[0] * s,
      forward[1] * c - up[1] * s,
      forward[2] * c - up[2] * s,
    ];
    const u: Vec3 = [
      up[0] * c + forward[0] * s,
      up[1] * c + forward[1] * s,
      up[2] * c + forward[2] * s,
    ];
    bones.push(place(palm, bone(joints[index], f, u)));
    joints.push(along(joints[index], f, lengths[index]));
  });
  const placed = joints.map((joint) =>
    toWorld(palm, joint),
  ) as FingerPose["joints"];
  return {
    joints: placed,
    bones: bones as FingerPose["bones"],
    angles: [roll, turn, first, second],
    miss: target ? len(sub(placed[3], target)) : 0,
  };
};

/** A thumb that rests against the hand without touching a control. */
export const relaxThumb = (palm: Frame, size: number): FingerPose =>
  bendThumb(
    scaled(palm, size),
    scale(THUMB_REST.z, -1),
    THUMB_REST.y,
    0.3,
    [0, 0],
  );
