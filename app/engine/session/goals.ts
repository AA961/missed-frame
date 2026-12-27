import type { Side } from "@/types/input";
import type { RepResult } from "@/types/result";
import type { Challenge } from "@/techniques/challenges";
import type { ModeStatus } from "@/techniques/modes";
import type { Plan, PlanBlock } from "@/techniques/plans";
import { deviation, median } from "@/engine/analytics/analytics";

export type GoalState = "ready" | "running" | "won" | "lost";

/** Follows one challenge from the first input to the verdict. */
export class ChallengeRun {
  readonly challenge: Challenge;
  state: GoalState = "ready";
  count = 0;
  best = 0;
  metres = 0;
  private perSide: Record<Side, number> = { p1: 0, p2: 0 };
  private startedAt = 0;
  private timeLeft: number | null;
  private readonly firstSide: Side;

  constructor(challenge: Challenge, side: Side) {
    this.challenge = challenge;
    this.firstSide = side;
    this.timeLeft = this.seconds;
  }

  /** For the both-sides goal: the side that is needed now. */
  get wantedSide(): Side | null {
    const { goal } = this.challenge;
    if (goal.kind !== "bothSides") return null;
    const other: Side = this.firstSide === "p1" ? "p2" : "p1";
    return this.perSide[this.firstSide] >= goal.count ? other : this.firstSide;
  }

  begin(now: number): void {
    if (this.state !== "ready") return;
    this.state = "running";
    this.startedAt = now;
  }

  rep(result: RepResult, side: Side): void {
    if (this.state !== "running") return;
    const { goal } = this.challenge;
    if (result.isOk) {
      this.count++;
      this.perSide[side]++;
    } else if (goal.kind === "streak") this.count = 0;
    else if (goal.kind === "noMistake") this.state = "lost";
    this.best = Math.max(this.best, this.count);
    if (
      (goal.kind === "streak" || goal.kind === "total") &&
      this.count >= goal.count
    )
      this.state = "won";
    if (
      goal.kind === "bothSides" &&
      this.perSide.p1 >= goal.count &&
      this.perSide.p2 >= goal.count
    )
      this.state = "won";
  }

  tick(now: number, metres: number): void {
    if (this.state !== "running" || this.seconds === null) return;
    this.metres = Math.max(this.metres, Math.abs(metres));
    this.timeLeft = Math.max(0, this.seconds - (now - this.startedAt) / 1000);
    if (this.timeLeft > 0) return;
    const { goal } = this.challenge;
    const didWin =
      (goal.kind === "noMistake" && this.count >= goal.minimum) ||
      (goal.kind === "mostReps" && this.count >= goal.target) ||
      (goal.kind === "distance" && this.metres >= goal.metres);
    this.state = didWin ? "won" : "lost";
  }

  /** The number a personal best is kept for. */
  get score(): number {
    const { kind } = this.challenge.goal;
    if (kind === "distance") return Math.round(this.metres * 10) / 10;
    return kind === "streak" ? this.best : this.count;
  }

  get status(): ModeStatus {
    const { goal, name } = this.challenge;
    const time =
      this.timeLeft === null ? "" : ` · ${this.timeLeft.toFixed(1)} s`;
    if (this.state === "won")
      return { label: name, value: `Done: ${this.score}`, progress: 1 };
    if (this.state === "lost")
      return {
        label: name,
        value: `Not this time: ${this.score}`,
        progress: 0,
        note: "Press start to try again.",
      };
    switch (goal.kind) {
      case "streak":
      case "total":
        return {
          label: name,
          value: `${this.count} of ${goal.count}`,
          progress: this.count / goal.count,
        };
      case "noMistake":
        return {
          label: name,
          value: `${this.count} clean, ${goal.minimum} needed${time}`,
          progress: this.count / goal.minimum,
        };
      case "mostReps":
        return {
          label: name,
          value: `${this.count} of ${goal.target}${time}`,
          progress: this.count / goal.target,
        };
      case "distance":
        return {
          label: name,
          value: `${this.metres.toFixed(1)} of ${goal.metres} m${time}`,
          progress: this.metres / goal.metres,
        };
      case "bothSides":
        return {
          label: name,
          value: `P1 ${this.perSide.p1}, P2 ${this.perSide.p2} of ${goal.count}`,
          progress:
            (Math.min(goal.count, this.perSide.p1) +
              Math.min(goal.count, this.perSide.p2)) /
            (goal.count * 2),
        };
    }
  }

  private get seconds(): number | null {
    const { goal } = this.challenge;
    return "seconds" in goal ? goal.seconds : null;
  }
}

export interface EnduranceSlice {
  attempts: number;
  clean: number;
  medianFrames: number | null;
  spread: number | null;
}

/** Splits a long set into slices to show whether form drops as you tire. */
export class EnduranceRun {
  readonly seconds: number;
  readonly slices = 6;
  isOver = false;
  private readonly startedAt: number;
  private readonly log: { at: number; isOk: boolean; frames: number }[] = [];
  private left: number;

  constructor(seconds: number, now: number) {
    this.seconds = seconds;
    this.startedAt = now;
    this.left = seconds;
  }

  rep(result: RepResult): void {
    if (!this.isOver)
      this.log.push({
        at: (result.t - this.startedAt) / 1000,
        isOk: result.isOk,
        frames: result.frames,
      });
  }

  tick(now: number): void {
    this.left = Math.max(0, this.seconds - (now - this.startedAt) / 1000);
    if (this.left === 0) this.isOver = true;
  }

  get summary(): EnduranceSlice[] {
    const size = this.seconds / this.slices;
    return Array.from({ length: this.slices }, (_, index) => {
      const items = this.log.filter(
        (item) =>
          Math.min(this.slices - 1, Math.floor(item.at / size)) === index,
      );
      const lengths = items
        .filter((item) => item.isOk && item.frames > 0)
        .map((item) => item.frames);
      return {
        attempts: items.length,
        clean: items.filter((item) => item.isOk).length,
        medianFrames: median(lengths),
        spread: deviation(lengths),
      };
    });
  }

  get status(): ModeStatus {
    const minutes = Math.floor(this.left / 60);
    const seconds = Math.ceil(this.left % 60);
    const clean = this.log.filter((item) => item.isOk).length;
    if (!this.isOver)
      return {
        label: "Endurance",
        value: `${minutes}:${String(seconds % 60).padStart(2, "0")} left`,
        progress: 1 - this.left / this.seconds,
        note: `${clean} clean of ${this.log.length}`,
      };
    return {
      label: "Endurance",
      value: `${clean} clean of ${this.log.length}`,
      progress: 1,
      note: this.verdict,
    };
  }

  private get verdict(): string {
    const active = this.summary.filter((slice) => slice.attempts > 0);
    if (active.length < 2)
      return "Not enough reps to compare the start with the end.";
    const rate = (slice: EnduranceSlice): number =>
      slice.clean / slice.attempts;
    const drop = rate(active[0]) - rate(active[active.length - 1]);
    if (drop > 0.1)
      return `Accuracy fell ${Math.round(drop * 100)} points from start to end.`;
    if (drop < -0.1)
      return `Accuracy rose ${Math.round(-drop * 100)} points from start to end.`;
    return "Your accuracy held steady to the end.";
  }
}

/** Walks through the blocks of a plan. */
export class PlanRun {
  readonly plan: Plan;
  index = 0;
  isOver = false;
  round = 1;
  private clean = 0;
  private startedAt: number;
  private left: number | null = null;

  constructor(plan: Plan, now: number) {
    this.plan = plan;
    this.startedAt = now;
  }

  get block(): PlanBlock {
    return this.plan.blocks[this.index];
  }

  rep(result: RepResult): boolean {
    if (this.isOver || this.block.isRest) return false;
    if (result.isOk) this.clean++;
    return !!this.block.reps && this.clean >= this.block.reps;
  }

  tick(now: number): boolean {
    if (this.isOver || !this.block.seconds) return false;
    this.left = Math.max(0, this.block.seconds - (now - this.startedAt) / 1000);
    return this.left === 0;
  }

  next(now: number): void {
    this.index++;
    this.clean = 0;
    this.left = null;
    this.startedAt = now;
    if (this.index < this.plan.blocks.length) return;
    if (this.plan.isRepeating) {
      this.index = 0;
      this.round++;
    } else {
      this.index = this.plan.blocks.length - 1;
      this.isOver = true;
    }
  }

  get status(): ModeStatus {
    const { blocks, name } = this.plan;
    if (this.isOver) return { label: name, value: "Session done", progress: 1 };
    const { reps } = this.block;
    const amount = reps
      ? `${this.clean} of ${reps}`
      : `${Math.ceil(this.left ?? this.block.seconds ?? 0)} s left`;
    return {
      label: `${name}: part ${this.index + 1} of ${blocks.length}`,
      value: this.block.isRest ? `Rest, ${amount}` : amount,
      progress: reps
        ? this.clean / reps
        : 1 - (this.left ?? 0) / (this.block.seconds ?? 1),
    };
  }
}
