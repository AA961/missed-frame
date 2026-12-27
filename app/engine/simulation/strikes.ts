import type { Vec3 } from "@/engine/hands/math3";
import type { ActionName } from "./fighterSim";
import { jointsOf, solveBody, type Joint } from "./skeleton";
import { keyedPose } from "./poses";

export type LimbId = "handL" | "handR" | "legL" | "legR";

export interface Strike {
  /** The attack button or buttons, as in the game: 1 left punch, 2 right punch, 3 left kick, 4 right kick. */
  button: string;
  name: string;
  limbs: readonly LimbId[];
  /** Frames: the limb starts to move, is fully stretched, and is on its way back. */
  from: number;
  hit: number;
  until: number;
}

const strike = (
  button: string,
  name: string,
  from: number,
  hit: number,
  until: number,
): Strike => ({
  button,
  name,
  from,
  hit,
  until,
  limbs: button
    .split("+")
    .map(
      (item) =>
        ({ "1": "handL", "2": "handR", "3": "legL", "4": "legR" })[
          item
        ] as LimbId,
    ),
});

/** Which hand or leg does the work in each attack. The colour, the trail and the label all come from here. */
export const STRIKES: Partial<Record<ActionName, Strike>> = {
  punchL: strike("1", "Left punch", 4, 9, 18),
  punchR: strike("2", "Right punch", 4, 10, 20),
  kickL: strike("3", "Left kick", 3, 12, 23),
  kickR: strike("4", "Right kick", 3, 13, 25),
  lowPunchL: strike("1", "Low left punch", 4, 9, 18),
  lowPunchR: strike("2", "Low right punch", 4, 10, 20),
  lowKickL: strike("3", "Low left kick", 6, 12, 22),
  lowKickR: strike("4", "Low right kick", 3, 12, 22),
  bothPunch: strike("1+2", "Both hands", 5, 11, 22),
  bothKick: strike("3+4", "Both legs", 8, 15, 27),
  wgf: strike("2", "Right uppercut", 3, 12, 26),
  ewgf: strike("2", "Right uppercut", 2, 10, 25),
  riseR: strike("2", "Right uppercut", 3, 13, 26),
  riseL: strike("1", "Left uppercut", 5, 14, 28),
  sweep: strike("4", "Right sweep", 7, 16, 27),
};

export const LIMB_JOINTS: Record<LimbId, { tip: Joint; inner: Joint }> = {
  handL: { tip: "fistL", inner: "elbowL" },
  handR: { tip: "fistR", inner: "elbowR" },
  legL: { tip: "toesL", inner: "kneeL" },
  legR: { tip: "toesR", inner: "kneeR" },
};

/** 0 to 1: how much the limb stands out in this frame. */
export const strikePower = (
  { from, hit, until }: Strike,
  frame: number,
): number => {
  if (frame <= from || frame >= until) return 0;
  if (frame < hit) return ((frame - from) / (hit - from)) ** 1.4;
  const hold = hit + 3;
  return frame < hold ? 1 : 1 - (frame - hold) / (until - hold);
};

const TRAIL_FRAMES = 7;
/** The way the limb came, oldest first, in the fighter's own space. Worked out from the pose, so a paused replay shows it too. */
export const strikePath = (
  action: ActionName,
  frame: number,
  limb: LimbId,
): { tip: Vec3; inner: Vec3 }[] => {
  const info = STRIKES[action];
  if (!info || frame <= info.from || frame > info.hit + TRAIL_FRAMES) return [];
  const start = Math.max(info.from, frame - TRAIL_FRAMES);
  const end = Math.min(frame, info.hit);
  const path: { tip: Vec3; inner: Vec3 }[] = [];
  const { tip, inner } = LIMB_JOINTS[limb];
  for (let at = start; at <= end; at += 0.5) {
    const pose = keyedPose(action, at);
    if (!pose) return [];
    const joints = jointsOf(solveBody(pose));
    path.push({ tip: joints[tip], inner: joints[inner] });
  }
  return path;
};
