import { describe, expect, it } from "vitest";
import type { Vec3 } from "@/engine/hands/math3";
import type { Attack, Dir } from "@/types/input";
import { FighterActor } from "@/engine/simulation/fighterActor";
import type { ActionName } from "@/engine/simulation/fighterSim";
import { KEYFRAMES, POSES, keyedPose } from "@/engine/simulation/poses";
import {
  ANKLE,
  POSE_SIZE,
  jointsOf,
  solveBody,
  type Joint,
} from "@/engine/simulation/skeleton";
import {
  LIMB_JOINTS,
  STRIKES,
  strikePath,
  strikePower,
  type LimbId,
} from "@/engine/simulation/strikes";

const jointsAt = (action: ActionName, frame: number): Record<Joint, Vec3> =>
  jointsOf(solveBody(keyedPose(action, frame)!));
const far = (a: Vec3, b: Vec3): number =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
type Script = Record<number, [Dir[], Attack[]]>;
const play = (
  script: Script,
  frames: number,
): { actor: FighterActor; seen: ActionName[] } => {
  const actor = new FighterActor({
    character: "kazuya",
    isTimed: false,
    limits: null,
  });
  const seen: ActionName[] = [];
  for (let frame = 0; frame < frames; frame++) {
    actor.step(...(script[frame] ?? [[], []]));
    if (seen.at(-1) !== actor.sim.action) seen.push(actor.sim.action);
  }
  return { actor, seen };
};

describe("the attack buttons", () => {
  const cases: [Attack, ActionName, LimbId][] = [
    ["1", "punchL", "handL"],
    ["2", "punchR", "handR"],
    ["3", "kickL", "legL"],
    ["4", "kickR", "legR"],
  ];

  it.each(cases)(
    "%s plays its own attack with its own limb",
    (button, action, limb) => {
      expect(play({ 10: [[], [button]] }, 20).seen).toContain(action);
      expect(STRIKES[action]).toMatchObject({ button, limbs: [limb] });
    },
  );

  it.each(cases)("%s stretches the right limb furthest", (_, action, limb) => {
    const { hit } = STRIKES[action]!;
    const joints = jointsAt(action, hit);
    const reach = Object.fromEntries(
      (Object.keys(LIMB_JOINTS) as LimbId[]).map((id) => [
        id,
        joints[LIMB_JOINTS[id].tip][0],
      ]),
    ) as Record<LimbId, number>;
    for (const other of Object.keys(reach) as LimbId[])
      if (other !== limb)
        expect(reach[limb], `${limb} against ${other}`).toBeGreaterThan(
          reach[other] + 0.25,
        );
  });

  it("plays both together for 1+2 and 3+4, also when one finger is a little late", () => {
    expect(play({ 10: [[], ["1", "2"]] }, 16).seen).toContain("bothPunch");
    expect(play({ 10: [[], ["3"]], 12: [[], ["4"]] }, 18).seen).toContain(
      "bothKick",
    );
  });

  it("names the limb of every attack and nothing else", () => {
    const names: Record<string, RegExp> = {
      "1": /left/i,
      "2": /right/i,
      "3": /left/i,
      "4": /right/i,
    };
    for (const strike of Object.values(STRIKES))
      if (names[strike.button])
        expect(strike.name).toMatch(names[strike.button]);
    expect(
      ["stand", "backdash", "crouchDash", "walkB"].filter(
        (action) => STRIKES[action as ActionName],
      ),
    ).toEqual([]);
  });

  it("leaves a trail only while the limb is on its way", () => {
    const { from, hit, until } = STRIKES.punchR!;
    expect(strikePath("punchR", from, "handR")).toHaveLength(0);
    const path = strikePath("punchR", hit, "handR");
    expect(path.at(-1)!.tip[0] - path[0].tip[0]).toBeGreaterThan(0.2);
    expect(strikePower(STRIKES.punchR!, hit)).toBe(1);
    expect(strikePower(STRIKES.punchR!, until)).toBe(0);
  });
});

describe("the body", () => {
  const frames = (Object.keys(KEYFRAMES) as ActionName[])
    .flatMap((action) =>
      Array.from({ length: 40 }, (_, frame) => [action, frame] as const),
    )
    .filter(([action, frame]) => keyedPose(action, frame));

  it("has complete poses", () => {
    for (const [name, pose] of Object.entries(POSES)) {
      expect(pose, name).toHaveLength(POSE_SIZE);
      expect(pose.every(Number.isFinite), name).toBe(true);
    }
  });

  it("keeps its arms and legs the same length in every frame", () => {
    const lengths = (joints: Record<Joint, Vec3>): number[] =>
      (["L", "R"] as const).flatMap((side) => [
        far(joints[`shoulder${side}`], joints[`elbow${side}`]),
        far(joints[`elbow${side}`], joints[`wrist${side}`]),
        far(joints[`hip${side}`], joints[`knee${side}`]),
        far(joints[`knee${side}`], joints[`ankle${side}`]),
      ]);
    const usual = lengths(
      jointsOf(solveBody(POSES[Object.keys(POSES)[0] as keyof typeof POSES])),
    );
    for (const [action, frame] of frames)
      lengths(jointsAt(action, frame)).forEach((length, index) =>
        expect(
          Math.abs(length - usual[index]),
          `${action} ${frame}`,
        ).toBeLessThan(0.02),
      );
  });

  it("never puts a foot through the floor", () => {
    for (const [action, frame] of frames) {
      const joints = jointsAt(action, frame);
      for (const side of ["L", "R"] as const) {
        expect(
          joints[`ankle${side}`][1],
          `${action} ${frame} ankle ${side}`,
        ).toBeGreaterThan(ANKLE - 0.03);
        expect(
          joints[`toes${side}`][1],
          `${action} ${frame} toes ${side}`,
        ).toBeGreaterThan(-0.03);
      }
    }
  });

  it("has its left side away from the camera when it faces right", () => {
    const joints = jointsAt("punchL", 0);
    expect(joints.shoulderL[2]).toBeLessThan(joints.shoulderR[2] + 0.5);
    expect(joints.hipL[2]).toBeLessThan(joints.hipR[2]);
  });
});

describe("the animation", () => {
  const kbd: Script = {
    20: [["b"], []],
    24: [["n"], []],
    27: [["b"], []],
    40: [["db"], []],
    43: [["b"], []],
    46: [["n"], []],
    49: [["b"], []],
    62: [["db"], []],
    65: [["b"], []],
    68: [["n"], []],
    71: [["b"], []],
  };
  const wave: Script = {
    20: [["f"], []],
    23: [["n"], []],
    25: [["d"], []],
    27: [["df"], []],
    39: [["f"], []],
    42: [["n"], []],
    45: [["d"], []],
    47: [["df"], ["2"]],
  };
  const attacks: Script = {
    20: [[], ["1"]],
    34: [[], ["2"]],
    70: [[], ["3"]],
    110: [[], ["4"]],
  };

  it.each([
    ["Korean backdash", kbd],
    ["wavedash", wave],
    ["punches and kicks", attacks],
  ] as const)("%s moves without jumps", (_, script) => {
    const actor = new FighterActor({
      character: "kazuya",
      isTimed: false,
      limits: null,
    });
    let before: Record<Joint, Vec3> | null = null;
    for (let frame = 0; frame < 150; frame++) {
      actor.step(...((script as Script)[frame] ?? [[], []]));
      const joints = jointsOf(solveBody(actor.view().pose));
      // The trunk is heavy. A fist or foot may be fast, but never faster than a real one.
      if (before) {
        expect(far(joints.hips, before.hips), `hips at ${frame}`).toBeLessThan(
          0.12,
        );
        for (const joint of ["fistL", "fistR", "toesL", "toesR"] as const)
          expect(
            far(joints[joint], before[joint]),
            `${joint} at ${frame}`,
          ).toBeLessThan(0.5);
      }
      before = joints;
    }
  });

  it("stands still again after everything", () => {
    const { actor } = play(attacks, 220);
    const rest = play({}, 220).actor;
    const [a, b] = [actor, rest].map((item) =>
      jointsOf(solveBody(item.view().pose)),
    );
    expect(far(a.fistR, b.fistR)).toBeLessThan(0.05);
    expect(far(a.toesL, b.toesL)).toBeLessThan(0.05);
  });
});
