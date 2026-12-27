import { has, type Dir, type InputMask, type RelEvent } from "@/types/input";
import type { ScenarioKind } from "@/types/technique";
import type { Mistake, MistakeCode, RepResult, Verdict } from "@/types/result";
import { FRAME_MS, TIMING } from "@/engine/timing/constants";
import type { FighterActor } from "@/engine/simulation/fighterActor";

export interface ScenarioSettings {
  /** Frames from the first sign of the attack to the hit. */
  windupFrames: number;
  minWaitFrames: number;
  maxWaitFrames: number;
}

export type ScenarioPhase = "wait" | "windup" | "answer" | "done";
export type ScenarioCue = "mid" | "low" | "1" | "2" | "1+2";

export interface ScenarioContext {
  me: FighterActor;
  opponent: FighterActor;
  mask: InputMask;
  dir: Dir;
  settings: ScenarioSettings;
  random: () => number;
  /** Lets the electric recogniser start and tells it when a round is over. */
  resetRunner: () => void;
  report: (result: RepResult) => void;
  sound: (name: "block" | "hit") => void;
}

const REST_FRAMES = 50;
const ANSWER_FRAMES: Partial<Record<ScenarioKind, number>> = {
  punish: 55,
  whiffPunish: 48,
};

/** A training partner that attacks on its own clock. It is a drill, not the game's own AI. */
export class ScenarioDirector {
  readonly kind: ScenarioKind;
  phase: ScenarioPhase = "wait";
  cue: ScenarioCue = "mid";
  /** Frames since the phase began. */
  frame = 0;
  private waitFrames = 60;
  private hasDashed = false;
  private phaseStartT = 0;
  private reactionMs: number | null = null;
  private answers = new Set<string>();
  private answerFrame = 0;
  private hasParried = false;

  constructor(kind: ScenarioKind) {
    this.kind = kind;
  }

  get needsRunner(): boolean {
    return this.kind === "punish" || this.kind === "whiffPunish";
  }

  get isAnswering(): boolean {
    return this.phase === "answer";
  }

  begin(context: ScenarioContext, t: number): void {
    const { minWaitFrames, maxWaitFrames } = context.settings;
    this.waitFrames = Math.round(
      minWaitFrames + context.random() * (maxWaitFrames - minWaitFrames),
    );
    this.hasDashed = false;
    this.hasParried = false;
    this.reactionMs = null;
    this.answers.clear();
    this.enter("wait", t);
    context.resetRunner();
  }

  input(event: RelEvent, context: ScenarioContext): void {
    if (!event.isDown) return;
    if (this.phase === "windup" || this.phase === "answer")
      this.reactionMs ??= event.t - this.phaseStartT;
    if (
      this.kind === "throwBreak" &&
      this.phase === "windup" &&
      ["1", "2"].includes(event.input)
    ) {
      if (this.answers.size === 0) this.answerFrame = this.frame;
      this.answers.add(event.input);
    }
    if (
      this.kind === "lowParry" &&
      this.phase === "windup" &&
      context.dir === "df" &&
      this.cue === "low"
    )
      this.hasParried = true;
  }

  tick(context: ScenarioContext, t: number): void {
    this.frame++;
    if (context.me.sim.action === "dash") this.hasDashed = true;
    if (this.phase === "wait" && this.frame >= this.waitFrames)
      this.attack(context, t);
    else if (this.phase === "windup") this.duringWindup(context, t);
    else if (
      this.phase === "answer" &&
      this.frame > (ANSWER_FRAMES[this.kind] ?? 50)
    )
      this.end(context, t, "noAnswer");
    else if (
      this.phase === "done" &&
      this.frame > REST_FRAMES &&
      context.mask === 0
    )
      this.begin(context, t);
  }

  /** Called when the electric recogniser finishes during the answer window. */
  runnerResult(result: RepResult, context: ScenarioContext): void {
    if (this.phase !== "answer") return;
    if (result.isOk) context.opponent.play("hurt");
    this.enter("done", result.t);
    context.report({
      ...result,
      ...(this.reactionMs !== null ? { reactionMs: this.reactionMs } : {}),
    });
  }

  private enter(phase: ScenarioPhase, t: number): void {
    this.phase = phase;
    this.frame = 0;
    this.phaseStartT = t;
  }

  private attack(context: ScenarioContext, t: number): void {
    const { random, opponent } = context;
    const pick = <T>(items: readonly T[]): T =>
      items[Math.floor(random() * items.length)];
    if (this.kind === "throwBreak") this.cue = pick(["1", "2", "1+2"] as const);
    else if (this.kind === "lowParry")
      this.cue = pick(["low", "low", "mid"] as const);
    else this.cue = "mid";
    if (this.kind === "throwBreak") opponent.play("reach");
    this.enter("windup", t);
  }

  private duringWindup(context: ScenarioContext, t: number): void {
    if (this.kind === "throwBreak") return this.duringThrow(context, t);
    const { windupFrames } = context.settings;
    // The swing itself takes 18 frames to land. Any extra time is a visible wind-up.
    if (this.frame === Math.max(1, windupFrames - 18))
      context.opponent.play(this.cue === "low" ? "swingLow" : "swingMid");
    if (this.frame < windupFrames) return;
    const { dir } = context;
    const isGuarding = dir === "b";
    if (this.kind === "whiffPunish") return this.enter("answer", t);
    if (this.kind === "punish") {
      if (!isGuarding) return this.end(context, t, "guardLate");
      context.me.play("block");
      context.sound("block");
      context.resetRunner();
      return this.enter("answer", t);
    }
    if (this.kind === "dashBlock") {
      if (!isGuarding) return this.end(context, t, "guardLate");
      return this.hasDashed
        ? this.end(context, t)
        : this.end(context, t, "noDash");
    }
    if (this.cue === "low")
      return this.hasParried
        ? this.end(context, t)
        : this.end(context, t, "noAnswer");
    const isStanding = dir === "n" || dir === "b";
    return isStanding
      ? this.end(context, t)
      : this.end(context, t, "wrongAnswer");
  }

  private duringThrow(context: ScenarioContext, t: number): void {
    const isSettled =
      this.answers.size > 0 && this.frame - this.answerFrame >= 2;
    if (isSettled) {
      const answer = [...this.answers].sort().join("+");
      return this.end(
        context,
        t,
        answer === this.cue ? undefined : "wrongAnswer",
      );
    }
    if (this.frame > TIMING.throwBreakFrames) this.end(context, t, "noAnswer");
  }

  private end(context: ScenarioContext, t: number, code?: MistakeCode): void {
    const isOk = code === undefined;
    const { me, opponent, mask } = context;
    if (isOk) {
      me.play(
        this.kind === "throwBreak"
          ? "breakThrow"
          : this.kind === "lowParry" && this.cue === "low"
            ? "parry"
            : "block",
      );
      if (
        this.kind === "throwBreak" ||
        (this.kind === "lowParry" && this.cue === "low")
      )
        opponent.play("hurt");
    } else if (this.kind !== "whiffPunish") me.play("hurt");
    context.sound(isOk ? "block" : "hit");
    const frames =
      this.reactionMs === null
        ? this.frame
        : Math.round(this.reactionMs / FRAME_MS);
    const verdict: Verdict = isOk ? "perfect" : "miss";
    const result: RepResult = {
      isOk,
      verdict,
      segments: [],
      t,
      startT: this.phaseStartT,
      frames,
      routeId: "main",
      ...(this.reactionMs !== null ? { reactionMs: this.reactionMs } : {}),
      ...(code ? { mistake: this.mistake(code, t, mask) } : {}),
    };
    this.enter("done", t);
    context.report(result);
  }

  private mistake(code: MistakeCode, t: number, mask: InputMask): Mistake {
    const isBackHeld = has(mask, "back");
    return {
      code,
      category: "reaction",
      t,
      frame: this.frame,
      stepIndex: 0,
      expectedPress: [],
      expectedRelease: [],
      expectedMask: 0,
      expectedDir: "n",
      actualDir: isBackHeld ? "b" : "n",
      heldBefore: mask,
      heldAfter: mask,
    };
  }
}
