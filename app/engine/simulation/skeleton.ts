import meta from "@/assets/fighter/fighter.json";
import {
  add,
  along,
  clamp,
  cross,
  dist,
  dot,
  len,
  perpendicular,
  scale,
  spin,
  sub,
  unit,
  type Vec3,
} from "@/engine/hands/math3";
import {
  aim,
  between,
  facing,
  join,
  rotate,
  turnAround,
  twistOf,
  undo,
  type Turn,
} from "./turn";

/**
 * How the fighter stands, as plain numbers, so two poses can be mixed. Metres and degrees.
 * x points at the opponent, y up and z to the fighter's right. The feet stand on y = 0.
 */
export type Pose = number[];
export const LIMBS = ["L", "R"] as const;
export type LimbSide = (typeof LIMBS)[number];

export const AT = {
  /** Middle between the hip joints. */
  hips: 0,
  hipTurn: 3,
  chestTurn: 6,
  headTurn: 9,
  /** Wrist x, y, z, elbow out, palm turned down, wrist bent, hand open. */
  armL: 12,
  armR: 19,
  /** Ankle x, y, z, toes to the left, toes down, knee out, foot follows the shin. */
  legL: 26,
  legR: 33,
  /** 1 while the foot stays where it is on the floor and the body moves on. */
  gripL: 40,
  gripR: 41,
} as const;
export const POSE_SIZE = 42;

const RAD = Math.PI / 180;
const rest = meta.joints as unknown as Record<string, Vec3>;
export const BONE_NAMES: readonly string[] = meta.bones;
const boneIndex = Object.fromEntries(
  BONE_NAMES.map((name, index) => [name, index]),
) as Record<string, number>;
export const HIP_HEIGHT = rest.thigh1L[1];
const HIPS: Vec3 = [0, HIP_HEIGHT, 0];
/** Height of the ankle over the floor while the sole is flat. */
export const ANKLE = rest.footL[1];
/** From the ankle to the ball of the foot and to the heel, with a flat sole. */
const BALL: Record<LimbSide, Vec3> = {
  L: sub(rest.toesL, rest.footL),
  R: sub(rest.toesR, rest.footR),
};

export interface BoneFrame {
  /** Where the joint is. */
  at: Vec3;
  /** Turned from the rest pose. */
  turn: Turn;
}
/** Every bone in the order of the model, in the fighter's own space. */
export type Body = BoneFrame[];

const outward = { L: -1, R: 1 } as const;

interface Bend {
  middle: Vec3;
  end: Vec3;
  upper: Vec3;
  lower: Vec3;
  hinge: Vec3;
}
/** Two straight parts that reach from `from` to `to`, bent toward `pole`. */
const reach = (
  from: Vec3,
  to: Vec3,
  a: number,
  b: number,
  pole: Vec3,
): Bend => {
  const line = sub(to, from);
  const size = clamp(len(line), Math.abs(a - b) + 0.02, (a + b) * 0.9985);
  const axis = unit(line);
  const side = perpendicular(pole, axis);
  const cos = clamp((a * a + size * size - b * b) / (2 * a * size), -1, 1);
  const sin = Math.sqrt(1 - cos * cos);
  const middle = add(from, add(scale(axis, a * cos), scale(side, a * sin)));
  const end = along(from, axis, size);
  return {
    middle,
    end,
    upper: unit(sub(middle, from)),
    lower: unit(sub(end, middle)),
    hinge: cross(side, axis),
  };
};

interface Limb {
  upperLength: number;
  lowerLength: number;
  upper: Vec3;
  lower: Vec3;
  hinge: Vec3;
}
const restLimb = (
  top: string,
  middle: string,
  end: string,
  hinge?: Vec3,
): Limb => {
  const [a, b, c] = [rest[top], rest[middle], rest[end]];
  const upper = unit(sub(b, a));
  const lower = unit(sub(c, b));
  return {
    upperLength: dist(a, b),
    lowerLength: dist(b, c),
    upper,
    lower,
    hinge: hinge ?? unit(cross(upper, lower)),
  };
};
const ARM = {
  L: restLimb("upperArm1L", "foreArm1L", "handL"),
  R: restLimb("upperArm1R", "foreArm1R", "handR"),
};
const LEG = {
  L: restLimb("thigh1L", "shin1L", "footL", [0, 0, -1]),
  R: restLimb("thigh1R", "shin1R", "footR", [0, 0, -1]),
};
export const ARM_LENGTH = ARM.L.upperLength + ARM.L.lowerLength;
export const LEG_LENGTH = LEG.L.upperLength + LEG.L.lowerLength;
/** Where the palm looks in the rest pose, square to the forearm. */
const PALM = {
  L: perpendicular(rest.palmL, ARM.L.lower),
  R: perpendicular(rest.palmR, ARM.R.lower),
};

const SPINE_SHARE = [0.12, 0.34, 0.6, 0.82, 1];
const angleAround = (from: Vec3, to: Vec3, axis: Vec3): number =>
  Math.atan2(dot(cross(from, to), axis), dot(from, to));

/** Turns numbers into bones. The hands and feet end exactly where the pose says, as far as arms and legs reach. */
export const solveBody = (pose: Pose): Body => {
  const body: Body = Array.from({ length: BONE_NAMES.length }, () => ({
    at: [0, 0, 0],
    turn: [0, 0, 0, 1],
  }));
  const set = (name: string, at: Vec3, turn: Turn): BoneFrame =>
    (body[boneIndex[name]] = { at, turn });
  /** Where a joint of the rest pose is carried by a bone. */
  const carried = (by: BoneFrame, from: string, joint: string): Vec3 =>
    add(by.at, rotate(by.turn, sub(rest[joint], rest[from])));
  const vecAt = (offset: number): Vec3 => [
    pose[offset],
    pose[offset + 1],
    pose[offset + 2],
  ];

  const hips = vecAt(AT.hips);
  const hipTurn = facing(...vecAt(AT.hipTurn));
  const chestTurn = facing(...vecAt(AT.chestTurn));
  const headTurn = facing(...vecAt(AT.headTurn));
  const root = set(
    "root",
    add(hips, rotate(hipTurn, sub(rest.root, HIPS))),
    hipTurn,
  );
  let below: [BoneFrame, string] = [root, "root"];
  SPINE_SHARE.forEach((share, index) => {
    const name = `spine${index + 1}`;
    below = [
      set(
        name,
        carried(below[0], below[1], name),
        between(hipTurn, chestTurn, share),
      ),
      name,
    ];
  });
  const [chest] = below;
  const neck = set(
    "neck1",
    carried(chest, "spine5", "neck1"),
    between(chestTurn, headTurn, 0.35),
  );
  const nape = set(
    "neck2",
    carried(neck, "neck1", "neck2"),
    between(chestTurn, headTurn, 0.7),
  );
  set("head", carried(nape, "neck2", "head"), headTurn);

  for (const side of LIMBS) {
    const arm = side === "L" ? AT.armL : AT.armR;
    const out = outward[side];
    const goal = vecAt(arm);
    const [elbowOut, palmDown, wristBend] = [
      pose[arm + 3],
      pose[arm + 4],
      pose[arm + 5],
    ];
    const collarAt = carried(chest, "spine5", `clavicle${side}`);
    const plain = add(
      collarAt,
      rotate(chestTurn, sub(rest[`upperArm1${side}`], rest[`clavicle${side}`])),
    );
    const toGoal = rotate(undo(chestTurn), sub(goal, plain));
    // The collar bone helps when the hand goes up or far forward.
    const lift = clamp(toGoal[1] / 0.5, -0.15, 1) * 24 * RAD;
    const push = clamp(toGoal[0] / 0.55, -0.6, 1) * 15 * RAD;
    const collarTurn = join(
      chestTurn,
      join(
        turnAround([0, 1, 0], -out * -push),
        turnAround([1, 0, 0], -out * lift),
      ),
    );
    const collar = set(`clavicle${side}`, collarAt, collarTurn);
    const shoulder = carried(collar, `clavicle${side}`, `upperArm1${side}`);
    const own = ARM[side];
    const axis = unit(sub(goal, shoulder));
    const pole = spin(
      perpendicular(rotate(chestTurn, [-0.4, -1, out * 0.5]), axis),
      axis,
      -out * elbowOut * RAD,
    );
    const bend = reach(shoulder, goal, own.upperLength, own.lowerLength, pole);
    const upperTurn = aim(own.upper, own.hinge, bend.upper, bend.hinge);
    const lowerTurn = aim(own.lower, own.hinge, bend.lower, bend.hinge);
    // The shoulder takes only part of the spin, so the skin does not wring.
    const local = join(undo(collarTurn), upperTurn);
    const spinPart = twistOf(local, own.upper);
    const calm = join(
      collarTurn,
      join(join(local, undo(spinPart)), between([0, 0, 0, 1], spinPart, 0.45)),
    );
    set(
      `shoulder${side}`,
      carried(collar, `clavicle${side}`, `shoulder${side}`),
      between(collarTurn, calm, 0.45),
    );
    const upper = set(`upperArm1${side}`, shoulder, calm);
    set(
      `upperArm2${side}`,
      carried(upper, `upperArm1${side}`, `upperArm2${side}`),
      upperTurn,
    );

    const restPalm = rotate(lowerTurn, PALM[side]);
    const inner = scale(bend.hinge, -out);
    const palmGoal = spin(inner, bend.lower, -out * palmDown * RAD);
    const roll = angleAround(restPalm, palmGoal, bend.lower);
    const rolled = (share: number): Turn =>
      join(turnAround(bend.lower, roll * share), lowerTurn);
    const fore = set(`foreArm1${side}`, bend.middle, rolled(0.15));
    set(
      `foreArm2${side}`,
      carried(
        { ...fore, turn: lowerTurn },
        `foreArm1${side}`,
        `foreArm2${side}`,
      ),
      rolled(0.6),
    );
    set(
      `hand${side}`,
      bend.end,
      join(
        turnAround(unit(cross(bend.lower, palmGoal)), wristBend * RAD),
        rolled(1),
      ),
    );

    const leg = side === "L" ? AT.legL : AT.legR;
    const [toesOut, toesDown, kneeOut, follow] = [
      pose[leg + 3],
      pose[leg + 4],
      pose[leg + 5],
      clamp(pose[leg + 6], 0, 1),
    ];
    const flat = join(
      turnAround([0, 1, 0], toesOut * RAD),
      turnAround([0, 0, 1], -toesDown * RAD),
    );
    let ankle = vecAt(leg);
    if (follow < 0.5) {
      // A sole never sinks into the floor.
      const ball =
        add(ankle, rotate(flat, BALL[side]))[1] - rest[`toes${side}`][1];
      const heel = add(ankle, rotate(flat, [-0.055, -ANKLE, 0]))[1];
      ankle = [
        ankle[0],
        ankle[1] - Math.min(0, ball, heel) * (1 - follow * 2),
        ankle[2],
      ];
    }
    const hip = carried(root, "root", `thigh1${side}`);
    const line = unit(sub(ankle, hip));
    const yaw = (pose[AT.hipTurn] * 0.45 + toesOut * 0.55) * RAD;
    const kneePole = spin(
      perpendicular([Math.cos(yaw), 0.25, -Math.sin(yaw)], line),
      line,
      -out * kneeOut * RAD,
    );
    const limb = LEG[side];
    const legBend = reach(
      hip,
      ankle,
      limb.upperLength,
      limb.lowerLength,
      kneePole,
    );
    const thighTurn = aim(limb.upper, limb.hinge, legBend.upper, legBend.hinge);
    const shinTurn = aim(limb.lower, limb.hinge, legBend.lower, legBend.hinge);
    const thighLocal = join(undo(hipTurn), thighTurn);
    const thighSpin = twistOf(thighLocal, limb.upper);
    const thigh = set(
      `thigh1${side}`,
      hip,
      join(
        hipTurn,
        join(
          join(thighLocal, undo(thighSpin)),
          between([0, 0, 0, 1], thighSpin, 0.5),
        ),
      ),
    );
    set(
      `thigh2${side}`,
      carried(thigh, `thigh1${side}`, `thigh2${side}`),
      thighTurn,
    );
    const shin = set(`shin1${side}`, legBend.middle, shinTurn);
    set(
      `shin2${side}`,
      carried(shin, `shin1${side}`, `shin2${side}`),
      shinTurn,
    );
    const footTurn = between(
      flat,
      join(shinTurn, turnAround([0, 0, 1], -toesDown * RAD)),
      follow,
    );
    const foot = set(`foot${side}`, legBend.end, footTurn);
    const toesAt = carried(foot, `foot${side}`, `toes${side}`);
    // On the ball of the foot the toes stay on the floor.
    const isOnFloor =
      follow < 0.5 && toesDown > 0
        ? clamp(1 - (toesAt[1] - rest[`toes${side}`][1]) / 0.05, 0, 1)
        : 0;
    set(
      `toes${side}`,
      toesAt,
      between(footTurn, turnAround([0, 1, 0], toesOut * RAD), isOnFloor),
    );
  }
  // The belt ends hang from the hips until the cloth moves them.
  for (const name of BONE_NAMES)
    if (name.startsWith("tail"))
      set(name, carried(root, "root", name), hipTurn);
  return body;
};

/** Where a point of the rest pose ends up. */
export const pointOn = (body: Body, bone: string, joint: string): Vec3 => {
  const frame = body[boneIndex[bone]];
  return add(frame.at, rotate(frame.turn, sub(rest[joint], rest[bone])));
};
export type Joint =
  | "head"
  | "crown"
  | "neck"
  | "hips"
  | `${"shoulder" | "elbow" | "wrist" | "fist" | "hip" | "knee" | "ankle" | "toes"}${LimbSide}`;
/** The joints that the flat drawing, the labels and the tests need. */
export const jointsOf = (body: Body): Record<Joint, Vec3> => {
  const at = (bone: string): Vec3 => body[boneIndex[bone]].at;
  const sides = LIMBS.map((side) => ({
    [`shoulder${side}`]: at(`upperArm1${side}`),
    [`elbow${side}`]: at(`foreArm1${side}`),
    [`wrist${side}`]: at(`hand${side}`),
    [`fist${side}`]: along(
      at(`hand${side}`),
      unit(
        sub(pointOn(body, `hand${side}`, `handEnd${side}`), at(`hand${side}`)),
      ),
      0.075,
    ),
    [`hip${side}`]: at(`thigh1${side}`),
    [`knee${side}`]: at(`shin1${side}`),
    [`ankle${side}`]: at(`foot${side}`),
    [`toes${side}`]: pointOn(body, `toes${side}`, `toeEnd${side}`),
  }));
  const hips = scale(add(at("thigh1L"), at("thigh1R")), 0.5);
  return {
    head: pointOn(body, "head", "eyeMiddle"),
    crown: pointOn(body, "head", "crown"),
    neck: at("neck1"),
    hips,
    ...sides[0],
    ...sides[1],
  } as Record<Joint, Vec3>;
};
