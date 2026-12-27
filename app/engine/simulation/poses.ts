import type { ActionName } from "./fighterSim";
import { FootPlant } from "./footPlant";
import {
  ANKLE,
  AT,
  BONE_NAMES,
  POSE_SIZE,
  solveBody,
  type Pose,
} from "./skeleton";
import { facing, rotate } from "./turn";

type Three = readonly [number, number, number];
/** Wrist x, y, z, then elbow out, palm down, wrist bent, hand open. */
type Arm = readonly [
  number,
  number,
  number,
  number?,
  number?,
  number?,
  number?,
];
/** A foot in the air: ankle x, y, z, toes to the left, toes down, knee out, follows the shin. */
type Leg = readonly number[];

interface Stance {
  hips: Three;
  hipTurn: Three;
  chest: Three;
  head: Three;
  /** Without a place of its own an arm keeps its guard in front of the chest. */
  armL?: Arm;
  armR?: Arm;
  legL: Leg;
  legR: Leg;
  gripL: number;
  gripR: number;
}

const RAD = Math.PI / 180;
const BALL_AHEAD = 0.149;
const BALL_BELOW = 0.044;
/** A foot on the floor. x and z are the ankle with a flat sole. The heel comes up around the ball of the foot. */
const floor = (x: number, z: number, toes: number, heel = 0, knee = 0): Leg => {
  const [c, s] = [Math.cos(heel * RAD), Math.sin(heel * RAD)];
  const back = BALL_AHEAD - (BALL_AHEAD * c - BALL_BELOW * s);
  return [
    x + back * Math.cos(toes * RAD),
    ANKLE - BALL_BELOW + BALL_AHEAD * s + BALL_BELOW * c,
    z - back * Math.sin(toes * RAD),
    toes,
    heel,
    knee,
    0,
  ];
};
const air = (
  x: number,
  y: number,
  z: number,
  toes: number,
  down: number,
  knee = 0,
  follow = 1,
): Leg => [x, y, z, toes, down, knee, follow];

/** From the chest to each fist, toward the opponent, up and to the right, then elbow out and palm down. */
const GUARD_ARMS = {
  L: [0.52, 0.2, -0.06, 10, 12],
  R: [0.33, 0.1, 0.1, 6, 10],
} as const;
const USUAL_YAW = -42;
const CHEST = BONE_NAMES.indexOf("spine5");
/**
 * The fists travel with the chest, so they stay in guard through every step, dash and crouch and never wave about.
 * They keep looking at the opponent and follow only a part of what the chest turns and leans.
 */
const guardArm = (pose: Pose, side: "L" | "R"): Arm => {
  const { at } = solveBody(pose)[CHEST];
  const turn = facing(
    (pose[AT.chestTurn] - USUAL_YAW) * 0.35,
    pose[AT.chestTurn + 1] * 0.6,
    pose[AT.chestTurn + 2],
  );
  const [ahead, up, aside, elbow, palm] = GUARD_ARMS[side];
  const [x, y, z] = rotate(turn, [ahead, up, aside]);
  return [at[0] + x, at[1] + y, at[2] + z, elbow, palm];
};

const pack = (stance: Stance): Pose => {
  const pose = new Array<number>(POSE_SIZE).fill(0);
  const put = (offset: number, values: readonly (number | undefined)[]): void =>
    values.forEach((value, index) => (pose[offset + index] = value ?? 0));
  put(AT.hips, stance.hips);
  put(AT.hipTurn, stance.hipTurn);
  put(AT.chestTurn, stance.chest);
  put(AT.headTurn, stance.head);
  put(AT.legL, stance.legL);
  put(AT.legR, stance.legR);
  put(AT.armL, stance.armL ?? guardArm(pose, "L"));
  put(AT.armR, stance.armR ?? guardArm(pose, "R"));
  pose[AT.gripL] = stance.gripL;
  pose[AT.gripR] = stance.gripR;
  return pose;
};

const STAND: Stance = {
  hips: [-0.03, 0.925, 0.02],
  hipTurn: [-46, 2, 0],
  chest: [-42, 9, 0],
  head: [-6, 5, 0],
  legL: floor(0.28, -0.1, -10),
  legR: floor(-0.42, 0.12, -30),
  gripL: 0,
  gripR: 0,
};
const from = (base: Stance, change: Partial<Stance>): Stance => ({
  ...base,
  ...change,
});
const stand = (change: Partial<Stance>): Stance => from(STAND, change);

/**
 * As few poses as possible, like the first KBD trainer: one for each thing the fighter can do, and nothing on the way there.
 * The arms stay in guard unless the pose says otherwise.
 */
const CROUCH = stand({
  hips: [-0.12, 0.47, 0.02],
  hipTurn: [-46, 14, 0],
  chest: [-42, 26, 0],
  head: [-6, 6, 0],
  legL: floor(0.24, -0.12, -8),
  legR: floor(-0.44, 0.14, -30),
});
const BLOCK = stand({
  hips: [-0.08, 0.89, 0.02],
  chest: [-30, 2, 0],
  armL: [0.3, 1.46, -0.07, 0, -20],
  armR: [0.26, 1.36, 0.07, 0, -20],
  legR: floor(-0.48, 0.13, -30),
});

// A dash is one push and one glide. The feet only skim over the floor, so nothing has to step along.
const BACK_PUSH = stand({
  hips: [-0.05, 0.84, 0.02],
  hipTurn: [-46, -4, 0],
  chest: [-42, -5, 0],
  legL: air(0.4, 0.15, -0.1, -10, 0, 0, 0),
  legR: air(-0.62, 0.14, 0.13, -30, 0, 0, 0),
});
const BACK_GLIDE = stand({
  hips: [-0.04, 0.85, 0.02],
  hipTurn: [-46, -6, 0],
  chest: [-42, -9, 0],
  legL: air(0.47, 0.115, -0.1, -10, 0, 0, 0),
  legR: air(-0.48, 0.12, 0.13, -30, 0, 0, 0),
});
const DASH_PUSH = stand({
  hips: [0.05, 0.85, 0.02],
  hipTurn: [-46, 10, 0],
  chest: [-42, 20, 0],
  legL: air(0.54, 0.15, -0.1, -8, 0, 0, 0),
  legR: air(-0.54, 0.15, 0.12, -30, 0, 0, 0),
});
const DASH_GLIDE = stand({
  hips: [0.02, 0.85, 0.02],
  hipTurn: [-46, 7, 0],
  chest: [-42, 15, 0],
  legL: air(0.44, 0.115, -0.1, -10, 0, 0, 0),
  legR: air(-0.5, 0.12, 0.12, -30, 0, 0, 0),
});
const WAVE = stand({
  hips: [0.02, 0.56, 0.02],
  hipTurn: [-46, 18, 0],
  chest: [-42, 30, 0],
  head: [-6, 8, 0],
  legL: air(0.5, 0.115, -0.12, -8, 0, 0, 0),
  legR: air(-0.66, 0.12, 0.14, -30, 0, 0, 0),
});
const RUN = stand({
  hips: [0, 0.88, 0],
  hipTurn: [-10, 8, 0],
  chest: [-14, 17, 0],
  legL: floor(0.05, -0.09, 0),
  legR: floor(0.05, 0.09, 0),
});
const SIDE = stand({
  hips: [-0.02, 0.85, 0.02],
  legL: air(0.1, 0.12, -0.08, -10, 4, 4, 0),
  legR: floor(-0.16, 0.1, -30),
});
const HOP = stand({
  hips: [0, 1.2, 0.02],
  legL: air(0.24, 0.5, -0.1, -8, 6, 0, 0),
  legR: air(-0.24, 0.42, 0.12, -30, 0, 0, 0),
});

const JAB = stand({
  hips: [0.06, 0.89, 0.01],
  hipTurn: [-60, 5, 0],
  chest: [-80, 10, 0],
  armL: [0.85, 1.43, -0.06, 40, 92],
  legL: floor(0.32, -0.1, -10),
});
const STRAIGHT = stand({
  hips: [0.12, 0.88, 0],
  hipTurn: [0, 8, 0],
  chest: [34, 14, 0],
  armL: [0.3, 1.3, -0.16, 12, -10],
  armR: [0.9, 1.43, 0.02, 46, 92],
  legL: floor(0.34, -0.1, -8),
  legR: floor(-0.44, 0.13, -20, 14),
});
const BOTH = stand({
  hips: [0.12, 0.86, 0.01],
  hipTurn: [-10, 10, 0],
  chest: [-4, 18, 0],
  armL: [0.85, 1.32, -0.14, 30, 90],
  armR: [0.85, 1.28, 0.14, 30, 90],
  legL: floor(0.36, -0.1, -10),
  legR: floor(-0.44, 0.13, -30, 14),
});
const KICK_L = stand({
  hips: [-0.12, 0.94, 0.03],
  hipTurn: [-64, -22, 0],
  chest: [-60, -22, 0],
  legL: air(0.78, 1.14, -0.05, 0, 34, 6),
  legR: floor(-0.22, 0.1, -80, 10),
});
const KICK_R = stand({
  hips: [0.1, 0.97, -0.03],
  hipTurn: [56, -24, -20],
  chest: [16, -28, -10],
  head: [4, -8, -6],
  legL: floor(0.24, -0.1, 70, 18, 6),
  legR: air(0.88, 1.42, 0.08, 0, 42, 40),
});
const KICK_BOTH = stand({
  hips: [0.02, 1.12, 0.02],
  hipTurn: [-34, -40, 0],
  chest: [-30, -34, 0],
  legL: air(0.88, 1.28, -0.09, 0, 10, 6),
  legR: air(0.86, 1.12, 0.09, 0, 10, 6),
});

const LOW_PUNCH_L = from(CROUCH, {
  hips: [0, 0.48, 0.02],
  hipTurn: [-60, 18, 0],
  chest: [-80, 26, 0],
  armL: [0.84, 0.9, -0.07, 40, 92],
});
const LOW_PUNCH_R = from(CROUCH, {
  hips: [0.04, 0.49, 0],
  hipTurn: [-4, 18, 0],
  chest: [32, 28, 0],
  armL: [0.28, 0.9, -0.16, 12, 0],
  armR: [0.88, 0.88, 0.02, 46, 92],
  legR: floor(-0.4, 0.14, -14, 14),
});
const LOW_KICK_L = from(CROUCH, {
  hips: [-0.16, 0.5, 0.03],
  hipTurn: [-64, -6, 0],
  chest: [-58, 4, 0],
  legL: air(0.7, 0.2, -0.08, 0, 42, 4),
  legR: floor(-0.4, 0.12, -30),
});
const LOW_KICK_R = from(CROUCH, {
  hips: [0.04, 0.5, 0],
  hipTurn: [34, -4, -8],
  chest: [6, 6, -6],
  legL: floor(0.02, -0.12, 20),
  legR: air(0.86, 0.2, 0.08, 0, 40, 4),
});

// The uppercut: down once, up once.
const LOAD = stand({
  hips: [0, 0.56, 0.02],
  hipTurn: [-52, 16, 0],
  chest: [-54, 28, 0],
  armR: [0.14, 0.74, 0.2, 6, -40],
  legL: floor(0.34, -0.12, -8, 0, 8),
  legR: floor(-0.5, 0.14, -30),
});
const UPPER_R = stand({
  hips: [0.12, 0.965, -0.01],
  hipTurn: [-6, 0, 0],
  chest: [8, -4, 0],
  armL: [0.3, 1.3, -0.18, 10, 0],
  armR: [0.52, 1.9, 0.04, 8, -86, 6],
  legL: floor(0.3, -0.1, -4),
  legR: floor(-0.36, 0.13, -20, 24),
});
const UPPER_L = stand({
  hips: [0.12, 0.965, 0.01],
  hipTurn: [-60, 0, 0],
  chest: [-74, -4, 0],
  armL: [0.52, 1.9, -0.04, 8, -86, 6],
  legL: floor(0.3, -0.1, -10),
  legR: floor(-0.36, 0.13, -30, 24),
});

const REACH = stand({
  hips: [0.08, 0.86, 0.01],
  hipTurn: [-26, 9, 0],
  chest: [-16, 18, 0],
  armL: [0.72, 1.36, -0.16, 30, 30, 0, 1],
  armR: [0.7, 1.3, 0.14, 30, 30, 0, 1],
  legL: floor(0.38, -0.1, -10),
  legR: floor(-0.46, 0.13, -30, 14),
});
const HURT = stand({
  hips: [-0.08, 0.86, 0.02],
  hipTurn: [-42, -6, 0],
  chest: [-34, -14, 0],
  head: [-10, -14, 0],
  legL: floor(0.24, -0.1, -10),
  legR: floor(-0.44, 0.14, -30),
});
const TEAR = stand({
  hips: [0.02, 0.87, 0.02],
  chest: [-22, 6, 0],
  armL: [0.42, 1.2, -0.4, 40, 20, 0, 0.3],
  armR: [0.4, 1.18, 0.42, 40, 20, 0, 0.3],
});
const PARRY = from(CROUCH, {
  hips: [0, 0.58, 0.02],
  armL: [0.5, 0.56, -0.1, 24, 60, 0, 1],
  armR: [0.44, 0.54, 0.16, 24, 60, 0, 1],
});
const SWING = stand({
  hips: [-0.06, 0.87, 0.02],
  hipTurn: [-58, 0, 0],
  chest: [-74, 2, 0],
  armR: [-0.24, 1.3, 0.2, 50, 30],
});
const SWING_MID = from(STRAIGHT, {
  hips: [0.14, 0.83, 0],
  chest: [36, 20, 0],
  armR: [0.9, 1.14, 0.02, 40, 60],
  legL: floor(0.42, -0.1, -8),
  legR: floor(-0.5, 0.13, -20, 14),
});

const NAMED = {
  stand: STAND,
  crouch: CROUCH,
  block: BLOCK,
  backPush: BACK_PUSH,
  backGlide: BACK_GLIDE,
  dashPush: DASH_PUSH,
  dashGlide: DASH_GLIDE,
  wave: WAVE,
  run: RUN,
  side: SIDE,
  hop: HOP,
  jab: JAB,
  straight: STRAIGHT,
  both: BOTH,
  kickL: KICK_L,
  kickR: KICK_R,
  kickBoth: KICK_BOTH,
  lowPunchL: LOW_PUNCH_L,
  lowPunchR: LOW_PUNCH_R,
  lowKickL: LOW_KICK_L,
  lowKickR: LOW_KICK_R,
  load: LOAD,
  upperR: UPPER_R,
  upperL: UPPER_L,
  reach: REACH,
  hurt: HURT,
  tear: TEAR,
  parry: PARRY,
  swing: SWING,
  swingMid: SWING_MID,
} satisfies Record<string, Stance>;
type PoseName = keyof typeof NAMED;
export const POSES = Object.fromEntries(
  Object.entries(NAMED).map(([name, stance]) => [name, pack(stance)]),
) as Record<PoseName, Pose>;

type Keyframes = readonly (readonly [frame: number, pose: PoseName])[];

/** Each hit is fully stretched on its hit frame, so what you see matches what the trainer judges. */
export const KEYFRAMES: Partial<Record<ActionName, Keyframes>> = {
  crouch: [[0, "crouch"]],
  lowGuard: [[0, "crouch"]],
  rise: [[0, "stand"]],
  dash: [
    [0, "dashPush"],
    [8, "dashPush"],
    [16, "dashGlide"],
    [24, "stand"],
  ],
  backdash: [
    [0, "backPush"],
    [8, "backPush"],
    [16, "backGlide"],
    [26, "stand"],
  ],
  cancel: [[0, "crouch"]],
  crouchDash: [
    [0, "wave"],
    [16, "wave"],
    [24, "crouch"],
  ],
  dashCancel: [
    [0, "dashGlide"],
    [10, "stand"],
  ],
  sidestep: [
    [0, "side"],
    [10, "side"],
    [20, "stand"],
  ],
  hop: [
    [0, "crouch"],
    [5, "crouch"],
    [13, "hop"],
    [22, "crouch"],
    [28, "stand"],
  ],
  punchL: [
    [0, "stand"],
    [9, "jab"],
    [13, "jab"],
    [26, "stand"],
  ],
  punchR: [
    [0, "stand"],
    [10, "straight"],
    [15, "straight"],
    [30, "stand"],
  ],
  kickL: [
    [0, "stand"],
    [12, "kickL"],
    [17, "kickL"],
    [34, "stand"],
  ],
  kickR: [
    [0, "stand"],
    [13, "kickR"],
    [18, "kickR"],
    [38, "stand"],
  ],
  lowPunchL: [
    [0, "crouch"],
    [9, "lowPunchL"],
    [13, "lowPunchL"],
    [26, "crouch"],
  ],
  lowPunchR: [
    [0, "crouch"],
    [10, "lowPunchR"],
    [15, "lowPunchR"],
    [30, "crouch"],
  ],
  lowKickL: [
    [0, "crouch"],
    [12, "lowKickL"],
    [17, "lowKickL"],
    [32, "crouch"],
  ],
  lowKickR: [
    [0, "crouch"],
    [12, "lowKickR"],
    [17, "lowKickR"],
    [34, "crouch"],
  ],
  bothPunch: [
    [0, "stand"],
    [11, "both"],
    [17, "both"],
    [32, "stand"],
  ],
  bothKick: [
    [0, "crouch"],
    [15, "kickBoth"],
    [21, "kickBoth"],
    [42, "stand"],
  ],
  wgf: [
    [0, "wave"],
    [4, "load"],
    [12, "upperR"],
    [21, "upperR"],
    [40, "stand"],
  ],
  ewgf: [
    [0, "wave"],
    [3, "load"],
    [10, "upperR"],
    [20, "upperR"],
    [36, "stand"],
  ],
  riseR: [
    [0, "crouch"],
    [4, "load"],
    [13, "upperR"],
    [21, "upperR"],
    [42, "stand"],
  ],
  riseL: [
    [0, "crouch"],
    [5, "crouch"],
    [14, "upperL"],
    [23, "upperL"],
    [46, "stand"],
  ],
  sweep: [
    [0, "wave"],
    [7, "crouch"],
    [16, "lowKickR"],
    [24, "lowKickR"],
    [40, "crouch"],
    [49, "stand"],
  ],
  block: [
    [0, "block"],
    [10, "block"],
    [16, "stand"],
  ],
  hurt: [
    [0, "hurt"],
    [13, "hurt"],
    [26, "stand"],
  ],
  reach: [
    [0, "reach"],
    [28, "reach"],
    [34, "stand"],
  ],
  swingMid: [
    [0, "stand"],
    [9, "swing"],
    [16, "swingMid"],
    [21, "swingMid"],
    [38, "stand"],
  ],
  swingLow: [
    [0, "crouch"],
    [9, "crouch"],
    [16, "lowKickR"],
    [21, "lowKickR"],
    [38, "stand"],
  ],
  breakThrow: [
    [0, "block"],
    [11, "tear"],
    [17, "tear"],
    [30, "stand"],
  ],
  parry: [
    [0, "parry"],
    [15, "parry"],
    [28, "stand"],
  ],
};

/** Smooth through every key without swinging past it, so a held pose really holds. */
const fromKeyframes = (keys: Keyframes, at: number): Pose => {
  const last = keys.length - 1;
  if (at <= keys[0][0]) return POSES[keys[0][1]];
  if (at >= keys[last][0]) return POSES[keys[last][1]];
  const index = keys.findIndex(([frame]) => frame > at) - 1;
  const [t0, name0] = keys[index];
  const [t1, name1] = keys[index + 1];
  const [p0, p1] = [POSES[name0], POSES[name1]];
  const before = index > 0 ? keys[index - 1] : null;
  const after = index + 1 < last ? keys[index + 2] : null;
  const h = t1 - t0;
  const t = (at - t0) / h;
  const slopeAt = (
    left: number,
    right: number,
    hl: number,
    hr: number,
  ): number =>
    left * right <= 0
      ? 0
      : ((hl + hr) * 3) / ((2 * hr + hl) / left + (hr + 2 * hl) / right);
  return p0.map((value, slot) => {
    const slope = (p1[slot] - value) / h;
    const m0 = before
      ? slopeAt(
          (value - POSES[before[1]][slot]) / (t0 - before[0]),
          slope,
          t0 - before[0],
          h,
        )
      : 0;
    const m1 = after
      ? slopeAt(
          slope,
          (POSES[after[1]][slot] - p1[slot]) / (after[0] - t1),
          h,
          after[0] - t1,
        )
      : 0;
    const [t2, t3] = [t * t, t * t * t];
    return (
      value * (2 * t3 - 3 * t2 + 1) +
      m0 * h * (t3 - 2 * t2 + t) +
      p1[slot] * (3 * t2 - 2 * t3) +
      m1 * h * (t3 - t2)
    );
  });
};

/** The pose of an action at one of its frames, before anything is mixed in. */
export const keyedPose = (action: ActionName, at: number): Pose | null => {
  const keys = KEYFRAMES[action];
  return keys ? fromKeyframes(keys, at) : null;
};

interface Gait {
  base: PoseName;
  /** Metres for a left and a right step together. */
  cycle: number;
  lift: number;
  /** Part of the time that each foot is on the floor. */
  duty: number;
}
const GAITS: Record<"walkF" | "walkB" | "run", Gait> = {
  walkF: { base: "stand", cycle: 0.6, lift: 0.05, duty: 0.6 },
  walkB: { base: "stand", cycle: 0.6, lift: 0.05, duty: 0.6 },
  run: { base: "run", cycle: 1.9, lift: 0.36, duty: 0.38 },
};
/** Only the legs walk. The feet follow the distance, so a foot on the floor stays exactly where it is. */
const walk = (
  kind: keyof typeof GAITS,
  travelled: number,
  stride: number,
): Pose => {
  const { base, lift, duty } = GAITS[kind];
  const cycle = GAITS[kind].cycle * stride;
  const pose = [...POSES[base]];
  const step = (offset: number, shift: number): void => {
    const phase = (((travelled / cycle + shift) % 1) + 1) % 1;
    const reach = (cycle * duty) / 2;
    if (phase < duty) {
      pose[offset] += reach - phase * cycle;
      if (kind === "run")
        pose[offset + 4] += Math.max(0, phase / duty - 0.6) * 90;
      return;
    }
    const t = (phase - duty) / (1 - duty);
    pose[offset] += -reach + (3 * t * t - 2 * t * t * t) * reach * 2;
    pose[offset + 1] +=
      Math.sin(Math.PI * Math.min(1, t * 1.05)) *
      lift *
      (kind === "run" ? 1.35 - t * 0.6 : 1);
    pose[offset + 4] += Math.sin(Math.PI * t) * (kind === "run" ? 55 : 12);
  };
  step(AT.legL, 0);
  step(AT.legR, 0.5);
  return pose;
};

const targetPose = (
  action: ActionName,
  actionFrame: number,
  frame: number,
  x: number,
  z: number,
  stride: number,
): Pose => {
  if (action === "walkF" || action === "walkB" || action === "run")
    return walk(action, x, stride);
  if (action === "sidewalk")
    return fromKeyframes(
      [
        [0, "stand"],
        [1, "side"],
        [2, "stand"],
      ],
      Math.abs(z * 6 + actionFrame / 9) % 2,
    );
  const keyframes = KEYFRAMES[action];
  if (keyframes) return fromKeyframes(keyframes, actionFrame);
  // Standing: only a slow breath.
  const pose = [...POSES.stand];
  const breath = Math.sin(frame * 0.06) * 0.006 - 0.004;
  for (const part of [AT.hips, AT.armL, AT.armR]) pose[part + 1] += breath;
  return pose;
};

/** Frames until a new action has fully taken over. Attacks must be sharp, everything else flows. */
const TAKEOVER: Partial<Record<ActionName, number>> = {
  ewgf: 4,
  wgf: 4,
  riseR: 4,
  riseL: 5,
  punchL: 4,
  punchR: 4,
  kickL: 5,
  kickR: 5,
  lowPunchL: 4,
  lowPunchR: 4,
  lowKickL: 5,
  lowKickR: 5,
  bothPunch: 5,
  sweep: 6,
  crouchDash: 7,
  cancel: 7,
  backdash: 6,
  dash: 6,
  rise: 9,
  hurt: 5,
  block: 5,
  reach: 7,
  parry: 6,
  swingMid: 6,
  swingLow: 6,
  stand: 10,
  walkF: 9,
  walkB: 9,
};

/** Keeps the pose continuous when one action cuts into another, without softening the action itself. */
export class Animator {
  pose: Pose = [...POSES.stand];
  previous: Pose = [...POSES.stand];
  /** Longer steps for a fighter that has to keep up. */
  stride = 1;
  private offset: Pose = new Array<number>(POSE_SIZE).fill(0);
  private length = 1;
  private age = 1;
  private action: ActionName = "stand";
  private actionFrame = 0;
  private x = 0;
  /** The pose before the feet are put on the floor. A new action takes over from here. */
  private free: Pose = [...POSES.stand];
  private readonly feet = new FootPlant();

  step(
    action: ActionName,
    actionFrame: number,
    frame: number,
    x: number,
    z: number,
  ): void {
    this.previous = this.pose;
    const target = targetPose(action, actionFrame, frame, x, z, this.stride);
    const moved = x - this.x;
    this.x = x;
    if (action !== this.action || actionFrame < this.actionFrame) {
      // What is left of the old movement fades out from here.
      this.offset = this.free.map((value, index) => value - target[index]);
      this.length = TAKEOVER[action] ?? 7;
      this.age = 0;
    }
    this.action = action;
    this.actionFrame = actionFrame;
    this.age++;
    const t = Math.min(1, this.age / this.length);
    const left = 1 - t * t * (3 - 2 * t);
    this.free =
      left > 0
        ? target.map((value, index) => value + this.offset[index] * left)
        : target;
    this.pose = this.feet.apply(this.free, x, moved);
  }

  /** Pose between two frames, for displays faster than 60 Hz. */
  at(fraction: number): Pose {
    return this.pose.map(
      (value, index) =>
        this.previous[index] + (value - this.previous[index]) * fraction,
    );
  }
}
