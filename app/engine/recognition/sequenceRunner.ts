import {
  ATTACK_BITS,
  BIT,
  DIRECTION_BITS,
  has,
  inputsIn,
  isAttack,
  type InputMask,
  type RelEvent,
  type RelInput,
} from "@/types/input";
import type { ElectricRule, Route, Step } from "@/types/technique";
import type {
  Mistake,
  MistakeCategory,
  MistakeCode,
  RepResult,
  Segment,
} from "@/types/result";
import { dirOfMask } from "@/engine/input/direction";
import { TIMING } from "@/engine/timing/constants";
import type { FrameGrid } from "@/engine/timing/frameGrid";
import { judgeElectric } from "./electricJudge";
import { judgeTiming, toSegment } from "./timingJudge";

export interface RunnerOptions {
  isTimed: boolean;
  /** Frames a part may miss its range by and still count. */
  tolerance: number;
  /** Milliseconds two keys may overlap in the wrong order before it is a mistake. */
  overlapMs: number;
  /** Learning mode: stay on the step after a mistake instead of failing the rep. */
  shouldRetryStep: boolean;
}

export type RunnerPhase = "idle" | "running" | "fix" | "broken";

export type RunnerSignal =
  | { type: "start"; t: number }
  | { type: "step"; t: number; index: number; frames: number }
  | { type: "rep"; t: number; result: RepResult }
  | { type: "mistake"; t: number; mistake: Mistake; result: RepResult }
  | { type: "chainEnd"; t: number };

interface PendingSwap {
  event: RelEvent;
  /** The input that should have moved first. */
  index: number;
  maskBefore: InputMask;
}

interface PressStamp {
  t: number;
  frame: number;
}

const CATEGORY: Partial<Record<MistakeCode, MistakeCategory>> = {
  attackEarly: "sync",
  attackLate: "sync",
  timingEarly: "timing",
  timingLate: "timing",
  slowMotion: "timing",
  tooSlow: "timing",
  holdTooShort: "timing",
};

/** A snap tap keyboard drops the held key within a few milliseconds of the opposite press. */
const SNAP_TAP_MS = 6;
/** After this long at neutral, the first input of a loop starts a new chain. */
const RESTART_FRAMES = 20;

/**
 * Follows one route of one technique, event by event.
 * It knows held states only, so the same code covers every technique and both sides.
 */
export class SequenceRunner {
  readonly route: Route;
  readonly electric?: ElectricRule;
  private readonly steps: Step[];
  private readonly loopStart: number;
  private readonly completeAt: number;
  private readonly options: RunnerOptions;
  private readonly grid: FrameGrid;

  phase: RunnerPhase = "idle";
  /** Index of the state the player is in, or -1 before the first press. */
  index = -1;
  mask: InputMask = 0;
  chain = 0;
  /** Reps finished since the chain began, clean or not. */
  repsInChain = 0;
  lastMistake: Mistake | null = null;

  private stepStart: PressStamp = { t: 0, frame: 0 };
  private repStart: PressStamp = { t: 0, frame: 0 };
  private segments: Segment[] = [];
  private pressStamps = new Map<RelInput, PressStamp>();
  private motionStart: PressStamp = { t: 0, frame: 0 };
  private motionMasks: InputMask[] = [];
  private pending: PendingSwap | null = null;
  /** A dropped anchor waits a few milliseconds, in case a snap tap keyboard caused it. */
  private droppedAnchor: { event: RelEvent; maskBefore: InputMask } | null =
    null;
  private previous: RelEvent | null = null;
  private overlap = 0;
  private isArmed = true;
  private isHoldDone = false;
  private travelFrames: number | null = null;
  /** The last held states, so a chain can be picked up again after a mistake. */
  private recent: { mask: InputMask; at: PressStamp }[] = [];
  /** The opening came out of the inputs after a mistake, so it is not sure yet that the player meant it. */
  private wasPickedUp = false;

  constructor(
    route: Route,
    grid: FrameGrid,
    options: RunnerOptions,
    electric?: ElectricRule,
  ) {
    this.route = route;
    this.grid = grid;
    this.options = options;
    this.electric = electric;
    this.steps = [...route.opening, ...route.loop];
    this.loopStart = route.opening.length;
    this.completeAt = this.findCompletion();
  }

  /** The state to reach next, or null when the sequence is finished. */
  get expected(): Step | null {
    if (this.phase === "fix") return this.steps[this.index] ?? null;
    if (this.phase !== "running") return this.steps[0];
    const next = this.nextIndex(this.index);
    return next === null ? this.steps[0] : this.steps[next];
  }

  get current(): Step | null {
    return this.index >= 0 ? this.steps[this.index] : null;
  }

  get expectedIndex(): number {
    if (this.phase === "fix") return this.index;
    if (this.phase !== "running") return 0;
    return this.nextIndex(this.index) ?? 0;
  }

  get stepCount(): number {
    return this.steps.length;
  }

  get elapsedStart(): number {
    return this.stepStart.t;
  }

  get isWaitingForHold(): boolean {
    const step = this.current;
    return this.phase === "running" && !!step?.minHold && !this.isHoldDone;
  }

  reset(): void {
    this.phase = "idle";
    this.index = -1;
    this.chain = 0;
    this.pending = null;
    this.droppedAnchor = null;
    this.segments = [];
    this.isArmed = this.mask === 0;
    this.isHoldDone = false;
  }

  handle(event: RelEvent): RunnerSignal[] {
    const signals = this.tick(event.t);
    if (this.droppedAnchor)
      this.failAnchor(
        event.isDown && event.input === "fwd" ? "snapTap" : "releasedAnchor",
        signals,
      );
    const before = this.mask;
    this.mask = event.isDown
      ? before | BIT[event.input]
      : before & ~BIT[event.input];
    if (event.isDown) this.pressStamps.set(event.input, this.stamp(event.t));
    this.recent = [
      ...this.recent.slice(1 - this.steps.length),
      { mask: this.mask, at: this.stamp(event.t) },
    ];
    if (this.phase === "running") this.whileRunning(event, before, signals);
    else if (this.phase === "fix") this.whileFixing(event, signals);
    else if (this.phase === "broken") this.whileBroken(event, signals);
    else this.whileIdle(event, before, signals);
    if (this.mask === 0) this.isArmed = true;
    this.previous = event;
    return signals;
  }

  /** Lets held steps finish and unresolved overlaps expire. Call it every frame. */
  tick(t: number): RunnerSignal[] {
    const signals: RunnerSignal[] = [];
    if (this.droppedAnchor && t - this.droppedAnchor.event.t > SNAP_TAP_MS)
      this.failAnchor("releasedAnchor", signals);
    if (
      this.pending &&
      t - this.pending.event.t > this.options.overlapMs &&
      this.grid.frameOf(t) !== this.grid.frameOf(this.pending.event.t)
    ) {
      const { event, maskBefore } = this.pending;
      this.pending = null;
      this.fail(event, maskBefore, signals);
    }
    const step = this.current;
    if (
      this.phase === "running" &&
      step?.minHold &&
      !this.isHoldDone &&
      t >= this.stepStart.t + step.minHold * this.grid.frameMs
    ) {
      this.isHoldDone = true;
      if (this.index === this.completeAt)
        this.completeRep(
          this.stepStart.t + step.minHold * this.grid.frameMs,
          signals,
        );
    }
    return signals;
  }

  /** After a mistake inside the loop, a player who still holds back can go on without the opening. */
  private get canResume(): boolean {
    const mistake = this.lastMistake;
    return (
      !!this.route.anchor &&
      this.route.loop.length > 0 &&
      has(this.mask, "back") &&
      mistake !== null &&
      mistake.code !== "releasedAnchor" &&
      mistake.stepIndex >= this.loopStart
    );
  }

  /** What to hold after a mistake before going on: only back when the chain can resume, otherwise nothing. */
  get recoveryMask(): InputMask {
    return this.phase === "broken" && this.canResume
      ? this.steps[this.steps.length - 1].mask
      : 0;
  }

  /**
   * After a mistake the opening may already be in the last inputs. Back, neutral, back is a backdash in the game too,
   * whatever came before it, so a player who just goes on in the rhythm is back in the chain.
   */
  private pickUp(event: RelEvent, signals: RunnerSignal[]): boolean {
    const { opening, loop, anchor } = this.route;
    if (
      anchor ||
      opening.length < 2 ||
      !loop.length ||
      !this.lastMistake ||
      this.lastMistake.code === "wrongStart"
    )
      return false;
    for (let count = opening.length; count > 0; count--) {
      const states = this.recent.slice(-count);
      const isMatch =
        states.length === count &&
        states.every(({ mask, at }, index) => {
          const isLast = index === count - 1;
          return (
            mask === opening[index].mask &&
            (isLast ||
              states[index + 1].at.frame - at.frame <=
                (opening[index].limit ?? RESTART_FRAMES))
          );
        });
      if (!isMatch) continue;
      this.phase = "running";
      this.index = count - 1;
      this.stepStart = this.stamp(event.t);
      this.repStart = states[0].at;
      this.segments = [];
      this.pending = null;
      this.overlap = 0;
      this.chain = 0;
      this.repsInChain = 0;
      this.isHoldDone = false;
      this.travelFrames = null;
      this.wasPickedUp = true;
      signals.push({ type: "start", t: event.t });
      if (count > 1)
        signals.push({
          type: "step",
          t: event.t,
          index: this.index,
          frames: this.stepStart.frame - states[count - 2].at.frame,
        });
      return true;
    }
    return false;
  }

  // Phases

  private whileIdle(
    event: RelEvent,
    before: InputMask,
    signals: RunnerSignal[],
  ): void {
    if (event.isDown && this.pickUp(event, signals)) return;
    if (this.canStart(event)) return this.start(event, signals);
    if (!event.isDown || !this.isArmed) return;
    const isPartOfFirst = (this.mask & ~this.steps[0].mask) === 0;
    if (isPartOfFirst) return;
    this.isArmed = false;
    this.index = -1;
    this.reportMistake(
      this.describe("wrongStart", event, before, this.steps[0], 0),
      signals,
    );
  }

  private whileRunning(
    event: RelEvent,
    before: InputMask,
    signals: RunnerSignal[],
  ): void {
    const nextIndex = this.nextIndex(this.index);
    const isHoldingLast =
      nextIndex === null &&
      !!this.steps[this.index].minHold &&
      !this.isHoldDone;
    if (isHoldingLast)
      return this.fail(
        event,
        before,
        signals,
        event.isDown ? "extraKey" : "holdTooShort",
      );
    if (nextIndex === null) {
      // Finished. Extra releases are free, and a fresh first press starts over.
      this.phase = "idle";
      this.isArmed = false;
      if (this.canStart(event)) this.start(event, signals);
      return;
    }
    if (this.resolvePending(event, nextIndex, signals)) return;
    const here = this.steps[this.index];
    const isNewOpening =
      this.wasPickedUp &&
      here.mask === 0 &&
      this.canStart(event) &&
      this.grid.frameOf(event.t) - this.stepStart.frame >
        (here.limit ?? RESTART_FRAMES);
    if (isNewOpening) return this.start(event, signals);
    const next = this.steps[nextIndex];
    if (this.mask === next.mask) {
      if (here.minHold && !this.isHoldDone)
        return this.fail(event, before, signals, "holdTooShort");
      return this.advance(nextIndex, event.t, signals);
    }
    const isOnTheWay =
      ((this.mask ^ here.mask) & ~(here.mask ^ next.mask)) === 0;
    const isUndo = isOnTheWay && !event.isDown && has(next.mask, event.input);
    if (isOnTheWay && !isUndo) {
      const isRestart =
        this.repsInChain > 0 && this.mask === here.mask && this.canStart(event);
      if (isRestart) return this.start(event, signals);
      if (here.minHold && !this.isHoldDone && !event.isDown)
        this.fail(event, before, signals, "holdTooShort");
      return;
    }
    if (this.endsChain(event, signals)) return;
    // Picked up by the first tap of a new double tap. The second tap is still to come.
    if (
      this.wasPickedUp &&
      this.mask === 0 &&
      this.index === this.loopStart - 1 &&
      this.steps[this.index - 1]?.mask === 0
    ) {
      this.index--;
      this.stepStart = this.stamp(event.t);
      this.segments = [];
      return;
    }
    const isAnchorLost =
      this.route.anchor === "back" &&
      !event.isDown &&
      event.input === "back" &&
      this.index >= this.loopStart - 1;
    if (isAnchorLost) {
      this.droppedAnchor = { event, maskBefore: before };
      return;
    }
    if (this.startSwap(event, before, nextIndex)) return;
    this.fail(event, before, signals);
  }

  /** Letting go between two reps of a chain is a stop, not a mistake. */
  private endsChain(event: RelEvent, signals: RunnerSignal[]): boolean {
    const hasReps = this.repsInChain > 0;
    const isResting =
      this.index === this.steps.length - 1 && this.route.loop.length > 0;
    if (hasReps && isResting && !event.isDown && this.mask === 0) {
      signals.push({ type: "chainEnd", t: event.t });
      this.phase = this.mask === 0 ? "idle" : "broken";
      this.index = -1;
      this.lastMistake = null;
      return true;
    }
    const isFreshStart =
      hasReps &&
      this.steps[this.index].mask === 0 &&
      this.canStart(event) &&
      event.t - this.stepStart.t > RESTART_FRAMES * this.grid.frameMs;
    if (isFreshStart && this.nextIndex(this.index) !== 0) {
      this.start(event, signals);
      return true;
    }
    return false;
  }

  private whileFixing(event: RelEvent, signals: RunnerSignal[]): void {
    if (this.mask === this.steps[this.index].mask) {
      this.phase = "running";
      this.stepStart = this.stamp(event.t);
      return;
    }
    if (this.canStart(event)) this.start(event, signals);
  }

  private whileBroken(event: RelEvent, signals: RunnerSignal[]): void {
    if (this.canResume && this.mask === this.recoveryMask) {
      this.phase = "running";
      this.index = this.steps.length - 1;
      this.stepStart = this.stamp(event.t);
      this.repStart = this.stepStart;
      this.segments = [];
      this.travelFrames = null;
      this.overlap = 0;
      return;
    }
    if (this.pickUp(event, signals)) return;
    if (this.canStart(event)) return this.start(event, signals);
    if (this.mask === 0) {
      this.phase = "idle";
      this.index = -1;
    }
  }

  // Transitions

  private canStart(event: RelEvent): boolean {
    return event.isDown && this.mask === this.steps[0].mask;
  }

  private start(event: RelEvent, signals: RunnerSignal[]): void {
    this.phase = "running";
    this.index = 0;
    this.chain = 0;
    this.repsInChain = 0;
    this.pending = null;
    this.segments = [];
    this.overlap = 0;
    this.isHoldDone = false;
    this.wasPickedUp = false;
    this.travelFrames = null;
    this.stepStart = this.stamp(event.t);
    this.repStart = this.stepStart;
    this.motionStart = this.stepStart;
    this.motionMasks = [this.steps[0].mask];
    this.pressStamps = new Map([[event.input, this.stepStart]]);
    signals.push({ type: "start", t: event.t });
    if (this.completeAt === 0 && !this.steps[0].minHold)
      this.completeRep(event.t, signals);
  }

  private advance(nextIndex: number, t: number, signals: RunnerSignal[]): void {
    const here = this.steps[this.index];
    const next = this.steps[nextIndex];
    const now = this.stamp(t);
    const enteredAt = this.entryStamp(here, next, now);
    const segment = toSegment(
      here,
      enteredAt.frame - this.stepStart.frame,
      enteredAt.t - this.stepStart.t,
    );
    this.segments.push(segment);
    if (this.route.anchor || this.isBackdashTravel(here))
      this.noteTravel(here, segment);
    signals.push({ type: "step", t, index: nextIndex, frames: segment.frames });
    this.index = nextIndex;
    if (nextIndex >= this.loopStart) this.wasPickedUp = false;
    this.stepStart = enteredAt;
    this.isHoldDone = false;
    // A forward on its own opens a new crouch dash motion.
    if (next.mask === BIT.fwd || nextIndex === 0) {
      this.motionStart = enteredAt;
      this.motionMasks = [];
    }
    this.motionMasks.push(next.mask);
    if (this.options.isTimed && here.limit && segment.frames > here.limit) {
      return this.reportMistake(
        this.timingMistake("tooSlow", segment, t, segment.frames - here.limit),
        signals,
      );
    }
    if (nextIndex === this.completeAt && !next.minHold)
      this.completeRep(t, signals);
  }

  /** With several inputs in one step, the direction decides when the step began. */
  private entryStamp(here: Step, next: Step, now: PressStamp): PressStamp {
    const pressed = inputsIn(next.mask & ~here.mask).filter(
      (input) => !isAttack(input),
    );
    const hasPunch = (next.mask & ~here.mask & ATTACK_BITS) !== 0;
    if (!hasPunch || pressed.length === 0) return now;
    return pressed
      .map((input) => this.pressStamps.get(input) ?? now)
      .reduce((a, b) => (b.t > a.t ? b : a));
  }

  private startSwap(
    event: RelEvent,
    before: InputMask,
    nextIndex: number,
  ): boolean {
    const afterIndex = this.nextIndex(nextIndex);
    if (afterIndex === null) return false;
    const here = this.steps[this.index];
    const next = this.steps[nextIndex];
    const after = this.steps[afterIndex];
    const changed = this.mask ^ here.mask;
    const isNextButOne =
      changed !== 0 && (changed & ~(next.mask ^ after.mask)) === 0;
    if (!isNextButOne || here.minHold || next.minHold) return false;
    this.pending = { event, index: afterIndex, maskBefore: before };
    return true;
  }

  private resolvePending(
    event: RelEvent,
    nextIndex: number,
    signals: RunnerSignal[],
  ): boolean {
    if (!this.pending) return false;
    const { index, event: first, maskBefore } = this.pending;
    this.pending = null;
    if (this.mask !== this.steps[index].mask) {
      const isStillOverlapping = this.mask !== this.steps[this.index].mask;
      if (isStillOverlapping) {
        this.fail(first, maskBefore, signals);
        return true;
      }
      // The early key was taken back. Carry on from the same step.
      return true;
    }
    this.overlap += event.t - first.t;
    this.advance(nextIndex, event.t, signals);
    if (this.phase === "running") this.advance(index, event.t, signals);
    return true;
  }

  // Results

  private completeRep(t: number, signals: RunnerSignal[]): void {
    const now = this.stamp(t);
    const skipped = this.segments.find((segment) => segment.frames === 0);
    const { isTimed, tolerance } = this.options;
    const timing = isTimed
      ? judgeTiming(this.segments, tolerance)
      : { verdict: "correct" as const, isOk: true, worst: null };
    const result: RepResult = {
      isOk: timing.isOk,
      verdict: timing.verdict,
      segments: this.segments,
      t,
      startT: this.repStart.t,
      frames: now.frame - this.repStart.frame,
      routeId: this.route.id,
      ...(this.overlap > 0 ? { overlapMs: this.overlap } : {}),
      ...(skipped ? { skippedMask: skipped.mask } : {}),
      ...(this.travelFrames !== null
        ? { cancelFrame: this.travelFrames + 1 }
        : {}),
    };
    const attackMistake =
      this.electric && this.steps[this.completeAt].mask & ATTACK_BITS
        ? this.applyElectric(result, t)
        : null;
    if (attackMistake) result.mistake = attackMistake;
    else if (!result.isOk && timing.worst) {
      result.mistake = this.timingMistake(
        timing.worst.off < 0 ? "timingEarly" : "timingLate",
        timing.worst,
        t,
        timing.worst.off,
      );
    }
    if (result.mistake) this.lastMistake = result.mistake;
    this.chain = result.isOk ? this.chain + 1 : 0;
    this.repsInChain++;
    this.segments = [];
    this.overlap = 0;
    this.travelFrames = null;
    this.repStart = now;
    signals.push({ type: "rep", t, result });
  }

  private applyElectric(result: RepResult, t: number): Mistake | null {
    const rule = this.electric as ElectricRule;
    const directions = this.steps[this.completeAt].mask & DIRECTION_BITS;
    const stamps = inputsIn(directions).map(
      (input) => this.pressStamps.get(input) ?? this.repStart,
    );
    const diagonal = stamps.reduce((a, b) => (b.t > a.t ? b : a), stamps[0]);
    const punch = this.pressStamps.get(rule.button) ?? diagonal;
    const detected = this.detectRoute(diagonal);
    const outcome = judgeElectric({
      rule,
      startFrame: this.motionStart.frame,
      diagonalFrame: diagonal.frame,
      punchFrame: punch.frame,
      syncMs: punch.t - diagonal.t,
      bestMotionFrames: this.route.opening.length === 3 ? 2 : 3,
      isTimed: this.options.isTimed,
      route: detected,
    });
    result.electric = outcome.metrics;
    result.verdict = outcome.verdict;
    result.isOk = outcome.isOk;
    if (outcome.isOk) return null;
    const { sync } = outcome.metrics;
    const step = this.steps[this.completeAt];
    if (sync === 0) {
      const extra =
        outcome.metrics.motionFrames - outcome.metrics.bestMotionFrames;
      const slowest = this.segments.reduce(
        (a, b) => (b.frames > a.frames ? b : a),
        this.segments[0],
      );
      return { ...this.timingMistake("slowMotion", slowest, t, extra) };
    }
    const code: MistakeCode = sync < 0 ? "attackEarly" : "attackLate";
    return {
      ...this.describe(
        code,
        { t, input: rule.button, isDown: true, code: "" },
        this.mask,
        step,
        this.completeAt,
      ),
      deltaFrames: sync,
      deltaMs: outcome.metrics.syncMs,
    };
  }

  /** Names the motion that really came out, frame by frame. */
  private detectRoute(diagonal: PressStamp): string {
    const down = this.pressStamps.get("down");
    const lead = down ? diagonal.frame - down.frame : 0;
    const masks = this.motionMasks.slice(0, -1);
    if (masks[0] !== BIT.fwd) return "d, df";
    const hasNeutral = masks.includes(0);
    if (hasNeutral && lead > 0) return "f, n, d, df";
    if (hasNeutral) return "f, n, df";
    return "f, d, df";
  }

  private fail(
    event: RelEvent,
    before: InputMask,
    signals: RunnerSignal[],
    forced?: MistakeCode,
  ): void {
    const nextIndex = this.nextIndex(this.index) ?? this.index;
    const next = this.steps[nextIndex];
    const code = forced ?? this.classify(event, before, next);
    const mistake = this.describe(code, event, before, next, nextIndex);
    if (code === "holdTooShort") {
      const step = this.steps[this.index];
      const held = this.grid.frameOf(event.t) - this.stepStart.frame;
      mistake.deltaFrames = held - (step.minHold ?? 0);
      mistake.segmentMask = step.mask;
    }
    this.reportMistake(mistake, signals);
  }

  private failAnchor(code: MistakeCode, signals: RunnerSignal[]): void {
    const dropped = this.droppedAnchor;
    this.droppedAnchor = null;
    this.isArmed = false;
    if (dropped) this.fail(dropped.event, dropped.maskBefore, signals, code);
  }

  private classify(
    event: RelEvent,
    before: InputMask,
    next: Step,
  ): MistakeCode {
    const here = this.steps[this.index];
    if (event.isDown) {
      if (isAttack(event.input)) {
        const isUpcoming = this.steps.some(
          (step, index) => index > this.index && has(step.mask, event.input),
        );
        return isUpcoming ? "attackEarly" : "wrongAttack";
      }
      const mustReleaseFirst = here.mask & ~next.mask & before;
      const comesSoon =
        has(
          this.steps[this.nextIndex(this.nextIndex(this.index) ?? 0) ?? 0].mask,
          event.input,
        ) || has(next.mask, event.input);
      return mustReleaseFirst && comesSoon ? "overlap" : "extraKey";
    }
    const needsDiagonal =
      has(next.mask, "down") && has(next.mask, "fwd") && event.input === "down";
    if (needsDiagonal) return "missingDiagonal";
    if (isAttack(event.input) && has(next.mask, event.input))
      return "attackEarly";
    return "releasedEarly";
  }

  private describe(
    code: MistakeCode,
    event: RelEvent,
    before: InputMask,
    next: Step,
    stepIndex: number,
  ): Mistake {
    return {
      code,
      category: CATEGORY[code] ?? "order",
      t: event.t,
      frame: this.grid.frameOf(event.t) - this.repStart.frame,
      stepIndex,
      input: event.input,
      isDown: event.isDown,
      expectedPress: inputsIn(next.mask & ~before),
      expectedRelease: inputsIn(before & ~next.mask),
      expectedMask: next.mask,
      expectedDir: dirOfMask(next.mask),
      actualDir: dirOfMask(this.mask),
      heldBefore: before,
      heldAfter: this.mask,
      ...(this.previous
        ? {
            previousInput: {
              input: this.previous.input,
              isDown: this.previous.isDown,
            },
          }
        : {}),
    };
  }

  private timingMistake(
    code: MistakeCode,
    segment: Segment,
    t: number,
    deltaFrames: number,
  ): Mistake {
    const step = this.steps[this.expectedIndex];
    return {
      code,
      category: "timing",
      t,
      frame: this.grid.frameOf(t) - this.repStart.frame,
      stepIndex: this.index,
      expectedPress: [],
      expectedRelease: [],
      expectedMask: step.mask,
      expectedDir: dirOfMask(step.mask),
      actualDir: dirOfMask(this.mask),
      heldBefore: segment.mask,
      heldAfter: this.mask,
      deltaFrames,
      deltaMs: deltaFrames * this.grid.frameMs,
      segmentMask: segment.mask,
    };
  }

  private reportMistake(mistake: Mistake, signals: RunnerSignal[]): void {
    this.lastMistake = mistake;
    const result: RepResult = {
      isOk: false,
      verdict: "miss",
      segments: this.segments,
      t: mistake.t,
      startT: this.repStart.t,
      frames: this.grid.frameOf(mistake.t) - this.repStart.frame,
      mistake,
      routeId: this.route.id,
    };
    signals.push({ type: "mistake", t: mistake.t, mistake, result });
    const didChainEnd =
      mistake.code === "releasedAnchor" || mistake.code === "snapTap";
    if (didChainEnd) signals.push({ type: "chainEnd", t: mistake.t });
    this.segments = [];
    this.pending = null;
    this.overlap = 0;
    this.chain = 0;
    if (mistake.code === "wrongStart") {
      this.phase = "idle";
      return;
    }
    const canRetry =
      this.options.shouldRetryStep && !didChainEnd && this.index >= 0;
    this.phase = canRetry ? "fix" : "broken";
    if (!canRetry && this.mask === 0) {
      this.phase = "idle";
      this.index = -1;
    }
  }

  // Helpers

  private isBackdashTravel(step: Step): boolean {
    return (
      step.mask === BIT.back && step.max - step.min <= 4 && step.ideal >= 8
    );
  }

  private noteTravel(step: Step, segment: Segment): void {
    if (this.isBackdashTravel(step)) this.travelFrames = segment.frames;
  }

  private stamp(t: number): PressStamp {
    return { t, frame: this.grid.frameOf(t) };
  }

  private nextIndex(index: number): number | null {
    if (index + 1 < this.steps.length) return index + 1;
    return this.route.loop.length ? this.loopStart : null;
  }

  private findCompletion(): number {
    if (this.electric && this.route.loop.length) {
      const attackStep = this.steps.findLastIndex(
        (step) => (step.mask & ATTACK_BITS) !== 0,
      );
      if (attackStep >= this.loopStart) return attackStep;
    }
    return this.steps.length - 1;
  }
}

/** Efficiency of a backdash cancel compared with the speed graded as very fast. */
export const backdashEfficiency = (metres: number, seconds: number): number =>
  seconds <= 0
    ? 0
    : Math.min(1.5, metres / seconds / TIMING.fastBackdashMetresPerSecond);
