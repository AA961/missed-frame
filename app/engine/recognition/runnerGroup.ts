import type { RelEvent } from "@/types/input";
import type { ElectricRule, Route } from "@/types/technique";
import type { FrameGrid } from "@/engine/timing/frameGrid";
import {
  SequenceRunner,
  type RunnerOptions,
  type RunnerSignal,
} from "./sequenceRunner";

/**
 * Runs several routes of one technique side by side, so "any route" and optional steps work.
 * A rep counts as soon as one route completes. A mistake counts only when every route has failed.
 */
export class RunnerGroup {
  readonly runners: SequenceRunner[];
  private active: SequenceRunner;

  constructor(
    routes: Route[],
    grid: FrameGrid,
    options: RunnerOptions,
    electric?: ElectricRule,
  ) {
    if (routes.length === 0)
      throw new Error("A technique needs at least one route");
    this.runners = routes.map(
      (route) => new SequenceRunner(route, grid, options, electric),
    );
    this.active = this.runners[0];
  }

  /** The route that has come the furthest. The UI follows this one. */
  get lead(): SequenceRunner {
    return this.active;
  }

  reset(): void {
    this.runners.forEach((runner) => runner.reset());
    this.active = this.runners[0];
  }

  handle(event: RelEvent): RunnerSignal[] {
    return this.collect((runner) => runner.handle(event));
  }

  tick(t: number): RunnerSignal[] {
    return this.collect((runner) => runner.tick(t));
  }

  private collect(
    run: (runner: SequenceRunner) => RunnerSignal[],
  ): RunnerSignal[] {
    if (this.runners.length === 1) return run(this.active);
    const before = this.runners.map((runner) => ({
      index: runner.index,
      wasRunning: runner.phase === "running",
    }));
    const batches = this.runners.map(run);
    const winner = batches.findIndex((signals) =>
      signals.some((signal) => signal.type === "rep"),
    );
    if (winner >= 0) {
      const isFreshWin =
        before[winner].wasRunning || this.runners[winner].phase === "running";
      this.active = this.runners[winner];
      this.runners.forEach((runner, index) => {
        if (index !== winner && runner.phase !== "running") runner.reset();
      });
      return isFreshWin ? batches[winner] : [];
    }
    const stillRunning = this.runners.filter(
      (runner) => runner.phase === "running" || runner.phase === "fix",
    );
    const failures = batches.flatMap((signals, index) =>
      signals
        .filter((signal) => signal.type === "mistake")
        .map((signal) => ({ signal, depth: before[index].index, index })),
    );
    if (stillRunning.length > 0) {
      if (!stillRunning.includes(this.active))
        this.active = stillRunning.reduce((a, b) =>
          b.index > a.index ? b : a,
        );
      return batches[this.runners.indexOf(this.active)].filter(
        (signal) => signal.type !== "mistake",
      );
    }
    if (failures.length > 0) {
      const deepest = failures.reduce((a, b) => (b.depth > a.depth ? b : a));
      this.active = this.runners[deepest.index];

      return batches[deepest.index];
    }
    return batches[this.runners.indexOf(this.active)];
  }
}
