import type { ElectricMetrics, Verdict } from "@/types/result";
import type { ElectricRule } from "@/types/technique";
import { TIMING } from "@/engine/timing/constants";

export interface ElectricInput {
  rule: ElectricRule;
  /** Frame of the first forward press, or of the first step in a partial drill. */
  startFrame: number;
  /** Frame in which down-forward first exists. */
  diagonalFrame: number;
  /** Frame of the fresh punch. */
  punchFrame: number;
  syncMs: number;
  bestMotionFrames: number;
  isTimed: boolean;
  route: string;
}

export interface ElectricOutcome {
  isOk: boolean;
  verdict: Verdict;
  metrics: ElectricMetrics;
}

/** Last frame after the diagonal at which the crouch dash still turns into an attack. */
export const LAST_PUNCH_FRAME = TIMING.crouchDashFrames - 1;

export const judgeElectric = (input: ElectricInput): ElectricOutcome => {
  const { rule, isTimed } = input;
  const sync = input.punchFrame - input.diagonalFrame;
  const motionFrames = input.diagonalFrame - input.startFrame;
  const metrics: ElectricMetrics = {
    sync,
    syncMs: input.syncMs,
    diagonalFrame: input.diagonalFrame - input.startFrame + 1,
    punchFrame: input.punchFrame - input.startFrame + 1,
    motionFrames,
    bestMotionFrames: input.bestMotionFrames,
    startup: rule.startup + motionFrames + Math.max(0, sync),
    bestStartup: rule.startup + input.bestMotionFrames,
    route: input.route,
  };
  const result = (isOk: boolean, verdict: Verdict): ElectricOutcome => ({
    isOk,
    verdict,
    metrics,
  });
  const isSameFrame = sync === 0;
  const isInWindow = sync > 0 && sync <= LAST_PUNCH_FRAME;

  if (rule.goal === "cdMove") {
    if (!isTimed) return result(sync >= 0, sync >= 0 ? "correct" : "early");
    return result(
      isSameFrame || isInWindow,
      isSameFrame || isInWindow ? "perfect" : sync < 0 ? "early" : "late",
    );
  }
  if (rule.goal === "wgf") {
    if (isSameFrame) return result(true, "electric");
    if (sync < 0) return result(false, "early");
    if (isInWindow) return result(true, "wgf");
    return isTimed ? result(false, "late") : result(true, "correct");
  }
  if (!isTimed) return result(true, isSameFrame ? "electric" : "correct");
  if (!isSameFrame)
    return result(false, sync < 0 ? "early" : isInWindow ? "wgf" : "late");
  if (rule.goal === "electric") return result(true, "electric");
  const isPerfect = motionFrames === input.bestMotionFrames;
  return result(isPerfect, isPerfect ? "perfectElectric" : "electric");
};
