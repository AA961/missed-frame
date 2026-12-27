import {
  BIT,
  DIRECTION_BITS,
  isAttack,
  type InputMask,
  type RelEvent,
  type RelInput,
  type Side,
  type SocdMode,
} from "@/types/input";
import type { CharacterId, Route, Technique } from "@/types/technique";
import type { Mistake, RepResult } from "@/types/result";
import type { Bindings } from "@/engine/input/bindings";
import { InputRouter } from "@/engine/input/inputRouter";
import { FRAME_MS } from "@/engine/timing/constants";
import { FrameGrid } from "@/engine/timing/frameGrid";
import {
  FreeDetector,
  type Detection,
} from "@/engine/recognition/freeDetector";
import type { ReferenceStep } from "@/engine/recognition/reference";
import { RunnerGroup } from "@/engine/recognition/runnerGroup";
import type {
  RunnerOptions,
  RunnerSignal,
  SequenceRunner,
} from "@/engine/recognition/sequenceRunner";
import {
  backdashDistance,
  type ActionName,
  type StageLimits,
} from "@/engine/simulation/fighterSim";
import { FighterActor } from "@/engine/simulation/fighterActor";
import { InputFeed } from "@/engine/simulation/inputFeed";
import { STRIKES } from "@/engine/simulation/strikes";
import type { SoundName } from "@/engine/audio/soundEngine";
import type { RecordedSetup, Recording } from "@/engine/replay/recording";
import { baseRouteId, possibleRoutes, routesFor } from "@/techniques/library";
import type { ModeId, ModeStatus } from "@/techniques/modes";
import { Lane } from "./lane";
import { Recorder } from "./recorder";
import {
  ScenarioDirector,
  type ScenarioContext,
  type ScenarioSettings,
} from "./scenario";
import { TimelineActor } from "./timelineActor";

export const STAGE_MODES = ["walls", "reset", "wallToWall", "endless"] as const;
export type StageMode = (typeof STAGE_MODES)[number];

export interface MetronomeConfig {
  isOn: boolean;
  /** Follow the technique's own inputs, or tick at a fixed tempo. */
  source: "technique" | "steady";
  bpm: number;
  accentEvery: number;
  hasStereoCues: boolean;
  /** Off for a beat that is only seen. */
  hasSound: boolean;
}

export interface SessionConfig {
  technique: Technique;
  routeId: string;
  character: CharacterId;
  side: Side;
  bindings: Bindings;
  /** Kept with every recording. The session itself does not use it. */
  setup?: RecordedSetup;
  /** False on a lever or d-pad, where left and right are never held together. */
  canHoldOpposites?: boolean;
  socd: SocdMode;
  mode: ModeId;
  isTimed: boolean;
  speed: number;
  tolerance: number;
  overlapMs: number;
  cancelWindow: readonly [number, number];
  stage: { mode: StageMode; metres: number };
  hasOpponent: boolean;
  metronome: MetronomeConfig;
  hasCountdown: boolean;
  scenario: ScenarioSettings;
  reactionPool: Technique[];
  random?: () => number;
}

export interface SessionHooks {
  onChange: () => void;
  onRep: (result: RepResult, technique: Technique, route: Route) => void;
  onRecording: (recording: Recording) => void;
  /** `cue` comes with the beat of a technique and says which input it stands for. */
  onSound: (
    name: SoundName,
    atMs?: number,
    pan?: number,
    cue?: { mask: InputMask; isAccent: boolean },
  ) => void;
  /** The player got one step right. */
  onStep?: (mask: InputMask, isAccent: boolean) => void;
  onWall: (wall: "back" | "front") => void;
  /** Every press and release, exactly as the recognition gets it. */
  onInput?: (event: RelEvent) => void;
}

export interface InputEntry {
  id: number;
  input: RelInput;
  isDown: boolean;
  t: number;
  isWrong: boolean;
}

export type Outcome =
  | { type: "rep"; result: RepResult; at: number }
  | { type: "chainEnd"; at: number }
  | { type: "wall"; wall: "back" | "front"; at: number }
  | { type: "detection"; detection: Detection; at: number }
  | { type: "note"; title: string; text: string; at: number };

const RETREATS = new Set([
  "walkB",
  "backdash",
  "backdashBlock",
  "kbd",
  "kbdCancel",
  "backdashSidestep",
]);
const ADVANCES = new Set([
  "walkF",
  "forwardDash",
  "run",
  "instantRun",
  "dashBlock",
  "crouchDash",
  "mistStep",
  "wavedash",
  "waveGuard",
  "cdSidestep",
]);

/** Which way a technique travels, so a stage starts with the room on the right side. */
export const travelOf = (technique: Technique): "back" | "front" | "none" => {
  if (RETREATS.has(technique.id)) return "back";
  if (
    ADVANCES.has(technique.id) ||
    technique.category === "electric" ||
    technique.category === "advanced"
  )
    return "front";
  return "none";
};

const soundFor = (result: RepResult): SoundName => {
  if (!result.isOk) return "wrong";
  if (result.verdict === "perfectElectric" || result.verdict === "electric")
    return result.verdict;
  return result.electric ? "uppercut" : "correct";
};

const COUNTDOWN_BEATS = 3;
const COUNTDOWN_MS = 600;
const PERSONAL_SPACE = 1.25;
const OPPONENT_AWAY = 1.6;
/** Metres in one frame. A little more than a good Korean backdash, so the opponent never falls far behind. */
const OPPONENT_SPEED = 0.036;
/** Long, calm steps. */
const OPPONENT_STRIDE = 1.5;
const SOUND_LOOKAHEAD_MS = 110;
const SHADOW_DEMO_REPS = 2;
const SHADOW_TRIES = 3;
const HISTORY_LENGTH = 24;

/** Applies the player's own cancel window to every backdash travel step. */
export const withCancelWindow = (
  route: Route,
  [from, to]: readonly [number, number],
): Route => {
  const isTravel = (mask: InputMask, ideal: number, min: number): boolean =>
    mask === 4 && min === 10 && ideal === 11;
  const adjust = (steps: Route["opening"]): Route["opening"] =>
    steps.map((step) =>
      isTravel(step.mask, step.ideal, step.min)
        ? {
            ...step,
            min: from - 1,
            max: to - 1,
            ideal: Math.round((from + to) / 2) - 1,
          }
        : step,
    );
  return { ...route, opening: adjust(route.opening), loop: adjust(route.loop) };
};

/**
 * One practice run: input in, judgement and movement out.
 * It knows nothing about Vue or the canvas. Call `update` once per rendered frame.
 */
export class PracticeSession {
  readonly config: SessionConfig;
  readonly me: FighterActor;
  readonly opponent: FighterActor;
  readonly limits: StageLimits | null;
  technique: Technique;
  route: Route;
  group: RunnerGroup | null = null;
  lane: Lane;
  ghost: TimelineActor | null = null;
  scenario: ScenarioDirector | null = null;
  isRunning = false;

  outcome: Outcome | null = null;
  detections: Detection[] = [];
  results: RepResult[] = [];
  /** The last inputs, newest last, for the on-screen history. */
  history: InputEntry[] = [];
  attempts = 0;
  successes = 0;
  streak = 0;
  bestStreak = 0;
  laps = 0;
  countdownLeft = 0;
  areGuidesHidden = false;
  status: ModeStatus | null = null;
  /** Average distance from the demo in follow mode, in frames. */
  offsets: number[] = [];

  private readonly hooks: SessionHooks;
  private readonly random: () => number;
  private router: InputRouter;
  private grid: FrameGrid;
  private simGrid: FrameGrid;
  private feed: InputFeed;
  private recorder: Recorder;
  private detector: FreeDetector | null = null;
  private simFrame = 0;
  private lastUpdate = 0;
  private startT = 0;
  private playFrom = 0;
  private lastTick = -1;
  private lastAction: ActionName = "stand";
  private wallTouched: "back" | "front" | null = null;
  private wallAt = 0;
  private idleFrames = 0;
  private opponentPace = 0;
  private readonly startX: number;
  private shadow: {
    phase: "watch" | "recall" | "review";
    tries: number;
    clean: number;
    until: number;
  } | null = null;
  private reaction: {
    phase: "wait" | "go" | "rest";
    at: number;
    reactionMs: number | null;
  } | null = null;

  constructor(config: SessionConfig, hooks: SessionHooks, now: number) {
    this.config = config;
    this.hooks = hooks;
    this.random = config.random ?? Math.random;
    this.technique = config.technique;
    this.limits = this.buildLimits();
    this.startX = 0;
    const simOptions = {
      character: config.character,
      isTimed: config.isTimed,
      limits: this.limits,
    };
    this.me = new FighterActor(simOptions);
    this.opponent = new FighterActor({
      ...simOptions,
      isTimed: false,
      limits: null,
    });
    this.opponent.animator.stride = OPPONENT_STRIDE;
    this.putOpponent(OPPONENT_AWAY);
    this.router = new InputRouter(config.bindings, config.side);
    this.grid = new FrameGrid(now, config.isTimed ? config.speed : 1);
    this.simGrid = new FrameGrid(now, config.speed);
    this.feed = new InputFeed(config.socd, config.isTimed);
    this.route = this.routes()[0];
    this.lane = this.buildLane();
    this.recorder = this.buildRecorder();
    this.lastUpdate = now;
    if (config.mode === "free")
      this.detector = new FreeDetector(config.character);
    else this.group = this.buildGroup();
    if (config.technique.scenario)
      this.scenario = new ScenarioDirector(config.technique.scenario);
    this.showDemo();
  }

  // Lifecycle

  start(now: number): void {
    this.isRunning = true;
    this.startT = now;
    this.playFrom =
      now + (this.config.hasCountdown ? COUNTDOWN_BEATS * COUNTDOWN_MS : 0);
    if (this.config.hasCountdown) this.scheduleCountdown(now);
    this.ghost = null;
    this.me.placeAt(this.startX);
    this.me.play("stand");
    this.group?.reset();
    if (this.config.mode === "follow") this.startFollowing();
    if (this.config.mode === "shadow") this.startWatching();
    if (this.config.mode === "reaction") this.queueReaction(this.playFrom);
    if (this.scenario)
      this.scenario.begin(this.scenarioContext(), this.playFrom);
    this.hooks.onChange();
  }

  stop(now: number): void {
    for (const event of this.router.releaseAll(now)) this.apply(event);
    this.recorder.finish();
    this.isRunning = false;
    this.group?.reset();
    this.lane = this.buildLane();
    this.status = null;
    this.showDemo();
    this.hooks.onChange();
  }

  /** Lets go of everything, for example when the window loses focus. */
  releaseAll(now: number): void {
    const events = this.router.releaseAll(now);
    events.forEach((event) => this.apply(event));
    if (events.length) this.hooks.onChange();
  }

  /** Drops the current attempt without a trace, for example when a controller is unplugged. */
  abandon(now: number): void {
    this.recorder.discard();
    this.group?.reset();
    this.releaseAll(now);
    this.recorder.discard();
    this.group?.reset();
    this.lane = this.buildLane();
    this.hooks.onChange();
  }

  restartAttempt(): void {
    this.group?.reset();
    this.recorder.finish();
    this.lane = this.buildLane();
    this.outcome = null;
    this.resetPosition();
  }

  resetPosition(): void {
    this.me.placeAt(this.startX);
    this.putOpponent(this.startX + OPPONENT_AWAY);
    this.wallTouched = null;
    this.hooks.onChange();
  }

  // Input

  isGameKey(code: string): boolean {
    return this.router.isGameKey(code);
  }

  keyDown(code: string, t: number): void {
    const events = this.router.keyDown(code, t);
    events.forEach((event) => this.apply(event));
    if (events.length) {
      this.hooks.onSound("keyDown");
      this.hooks.onChange();
    }
  }

  keyUp(code: string, t: number): void {
    const events = this.router.keyUp(code, t);
    events.forEach((event) => this.apply(event));
    if (events.length) {
      this.hooks.onSound("keyUp");
      this.hooks.onChange();
    }
  }

  get heldCodes(): ReadonlySet<string> {
    return this.router.codes;
  }

  get mask(): InputMask {
    return this.feed.mask;
  }

  get dir(): InputFeed["dir"] {
    return this.feed.dir;
  }

  get runner(): SequenceRunner | null {
    return this.group?.lead ?? null;
  }

  get demoMask(): InputMask {
    return this.ghost?.mask ?? 0;
  }

  get accuracy(): number | null {
    return this.attempts ? this.successes / this.attempts : null;
  }

  get travelled(): number {
    return this.me.sim.x - this.startX;
  }

  /** What the player should be holding next, or null when nothing is expected. */
  get expectedMask(): InputMask | null {
    if (!this.runner || (this.scenario && !this.scenario.isAnswering))
      return null;
    // A finished or broken motion starts again from open hands, or from held back in a Korean backdash.
    const isBetweenReps =
      this.runner.phase === "idle" || this.runner.phase === "broken";
    if (isBetweenReps && this.mask !== 0) return this.runner.recoveryMask;
    return this.runner.expected?.mask ?? null;
  }

  private apply(event: RelEvent): void {
    this.advance(event.t);
    this.hooks.onInput?.(event);
    this.feed.apply(event.input, event.isDown);
    const id = (this.history[this.history.length - 1]?.id ?? 0) + 1;
    this.history = [
      ...this.history.slice(1 - HISTORY_LENGTH),
      {
        id,
        input: event.input,
        isDown: event.isDown,
        t: event.t,
        isWrong: false,
      },
    ];
    if (!this.isRunning || event.t < this.playFrom) return;
    if (!this.scenario || this.scenario.needsRunner)
      this.recorder.input(event, this.me.sim.x);
    this.lane.press(event.input, event.isDown);
    this.scenario?.input(event, this.scenarioContext());
    if (this.detector) return this.detect(event);
    if (this.shadow?.phase === "watch" || this.shadow?.phase === "review")
      return;
    if (this.reaction && !this.allowReaction(event)) return;
    if (this.scenario && !this.scenario.isAnswering) return;
    if (this.group) this.read(this.group.handle(event));
  }

  private detect(event: RelEvent): void {
    if (!this.detector) return;
    const frame = this.grid.frameOf(event.t);
    const { input } = event;
    const attack =
      isAttack(input) && event.isDown ? this.detector.attack(input, frame) : [];
    const found = isAttack(input)
      ? attack
      : this.detector.direction(this.feed.dir, frame);
    for (const detection of found) {
      this.detections = [detection, ...this.detections].slice(0, 12);
      this.outcome = { type: "detection", detection, at: event.t };
    }
  }

  // Clock

  update(now: number): void {
    this.advance(now);
    if (this.isRunning) {
      const left = Math.max(0, Math.ceil((this.playFrom - now) / COUNTDOWN_MS));
      if (left !== this.countdownLeft) {
        this.countdownLeft = left;
        this.hooks.onChange();
      }
      if (
        this.group &&
        now >= this.playFrom &&
        !(this.scenario && !this.scenario.isAnswering)
      )
        this.read(this.group.tick(now));
      this.recorder.tick(now);
      this.updateShadow(now);
      this.updateReaction(now);
      this.scheduleMetronome(now);
    }
    if (this.config.mode === "follow" && this.isRunning)
      this.lane.shown = Math.max(
        0,
        (now - this.playFrom) / this.simGrid.frameMs,
      );
    else this.lane.update(now, now - this.lastUpdate);
    this.lastUpdate = now;
  }

  /** How far the clock is between two simulated frames, for smooth drawing. */
  fraction(now: number): number {
    return Math.max(
      0,
      Math.min(
        1,
        (now - this.simGrid.timeOf(this.simFrame)) / this.simGrid.frameMs,
      ),
    );
  }

  private advance(now: number): void {
    const target = this.simGrid.frameOf(now);
    // After a long pause there is no point in replaying every missed frame.
    if (target - this.simFrame > 240) this.simFrame = target - 1;
    while (this.simFrame < target) {
      this.simFrame++;
      this.stepFrame(this.simGrid.timeOf(this.simFrame));
    }
  }

  private stepFrame(t: number): void {
    const { changes, presses } = this.feed.take();
    const isDemo = !this.isRunning;
    if (isDemo) {
      this.stepDemo();
      return;
    }
    this.me.step(changes, presses);
    if (this.ghost && t >= this.playFrom) this.ghost.step();
    if (this.scenario && t >= this.playFrom)
      this.scenario.tick(this.scenarioContext(), t);
    this.stepOpponent(this.me);
    this.playActionSounds();
    this.checkWalls(t);
  }

  private stepDemo(): void {
    if (!this.ghost) return;
    this.ghost.step();
    if (this.ghost.isDone) {
      this.ghost.restart();
      this.putOpponent(OPPONENT_AWAY);
    }
    this.stepOpponent(this.ghost.actor);
  }

  // Results

  private read(signals: RunnerSignal[]): void {
    for (const signal of signals) {
      if (signal.type === "start") {
        this.lane.start(signal.t);
        this.tellStep();
      } else if (signal.type === "step") {
        this.lane.reach(signal.index, signal.t);
        this.tellStep();
        if (this.config.mode === "follow")
          this.compareWithGhost(signal.index, signal.t);
      } else if (signal.type === "rep") this.finishRep(signal.result);
      else if (signal.type === "mistake")
        this.finishMistake(signal.mistake, signal.result);
      else this.endChain(signal.t);
    }
  }

  private tellStep(): void {
    const step = this.lane.timeline.steps[this.lane.position];
    if (step) this.hooks.onStep?.(step.mask, this.isAccent(step));
  }

  /** The input a round lands on: an attack, or the longest part of a movement. */
  private isAccent({ mask, step }: ReferenceStep): boolean {
    return mask > DIRECTION_BITS || step.ideal === this.lane.accentLength;
  }

  private finishRep(result: RepResult): void {
    const { route } = this.group?.lead ?? { route: this.route };
    if (this.config.mode !== "follow") this.lane.completeRep(result.t);
    if (result.electric) this.me.sim.strike(result.verdict);
    if (result.cancelFrame !== undefined)
      result.distance = this.me.sim.isAtBackWall
        ? 0
        : backdashDistance(result.cancelFrame - 1);
    if (this.reaction?.reactionMs != null)
      result.reactionMs = this.reaction.reactionMs;
    this.recorder.mark("rep", result);
    if (!route.loop.length) this.recorder.closeSoon(result.t);
    if (this.scenario)
      return this.scenario.runnerResult(result, this.scenarioContext());
    if (result.mistake?.input) this.markWrong(result.mistake.input);
    this.count(result, route);
  }

  private markWrong(input: RelInput): void {
    this.lane.markWrong(input);
    const index = this.history.findLastIndex((item) => item.input === input);
    this.history = this.history.map((item, position) =>
      position === index ? { ...item, isWrong: true } : item,
    );
  }

  private finishMistake(mistake: Mistake, result: RepResult): void {
    const route = this.group?.lead.route ?? this.route;
    if (mistake.input) this.markWrong(mistake.input);
    const isLearning = this.config.mode === "learn";
    const canResume =
      !!route.anchor &&
      mistake.code !== "releasedAnchor" &&
      mistake.code !== "snapTap";
    if (
      !isLearning ||
      mistake.code === "releasedAnchor" ||
      mistake.code === "snapTap"
    )
      this.lane.halt(canResume);
    this.recorder.mark("mistake", result);
    if (!isLearning) this.recorder.closeSoon(result.t);
    if (this.scenario)
      return this.scenario.runnerResult(result, this.scenarioContext());
    if (this.reaction?.reactionMs != null)
      result.reactionMs = this.reaction.reactionMs;
    this.count(result, route);
  }

  private endChain(t: number): void {
    this.lane.halt(false);
    this.recorder.closeSoon(t);
    const isAfterMistake =
      this.outcome?.type === "rep" && this.outcome.at === t;
    if (!isAfterMistake) this.outcome = { type: "chainEnd", at: t };
  }

  private count(result: RepResult, route: Route): void {
    this.attempts++;
    if (result.isOk) {
      this.successes++;
      this.streak++;
      this.bestStreak = Math.max(this.bestStreak, this.streak);
    } else this.streak = 0;
    this.results = [...this.results.slice(-49), result];
    this.outcome = { type: "rep", result, at: result.t };
    this.hooks.onSound(soundFor(result));
    if (this.reaction) this.finishReaction(result.t);
    if (this.shadow?.phase === "recall") this.countShadow(result);
    this.hooks.onRep(result, this.technique, route);
    this.hooks.onChange();
  }

  // Building blocks

  private routes(): Route[] {
    const all = routesFor(this.technique, this.config.character).map((route) =>
      withCancelWindow(route, this.config.cancelWindow),
    );
    const { routeId } = this.config;
    if (routeId === "any")
      return possibleRoutes(all, this.config.canHoldOpposites);
    const chosen = all.filter((route) => baseRouteId(route.id) === routeId);
    if (chosen.length) return chosen;
    return all.filter(
      (route) => baseRouteId(route.id) === baseRouteId(all[0].id),
    );
  }

  private buildGroup(): RunnerGroup {
    const options: RunnerOptions = {
      isTimed: this.config.isTimed,
      tolerance: this.config.tolerance,
      overlapMs: this.config.overlapMs,
      shouldRetryStep: this.config.mode === "learn",
    };
    return new RunnerGroup(
      this.routes(),
      this.grid,
      options,
      this.technique.electric,
    );
  }

  private buildLane(): Lane {
    const isWaiting = !this.config.isTimed && !this.config.metronome.isOn;
    return new Lane(
      this.route,
      this.simGrid.frameMs,
      isWaiting || this.config.mode === "learn",
    );
  }

  private buildRecorder(): Recorder {
    const { config } = this;
    return new Recorder(
      this.grid,
      {
        techniqueId: this.technique.id,
        technique: this.technique,
        routeId: config.routeId === "any" ? "any" : this.route.id,
        character: config.character,
        side: config.side,
        mode: config.mode,
        isTimed: config.isTimed,
        speed: config.speed,
        tolerance: config.tolerance,
        overlapMs: config.overlapMs,
        shouldRetryStep: config.mode === "learn",
        socd: config.socd,
        bindings: config.bindings,
        limits: this.limits,
        ...(config.setup ? { setup: config.setup } : {}),
        ...(config.canHoldOpposites === false
          ? { canHoldOpposites: false }
          : {}),
      },
      this.hooks.onRecording,
    );
  }

  private buildLimits(): StageLimits | null {
    const { mode, metres } = this.config.stage;
    if (mode === "endless") return null;
    const travel = travelOf(this.config.technique);
    if (mode === "wallToWall")
      return travel === "front"
        ? { back: 0, front: metres }
        : { back: -metres, front: 0 };
    if (travel === "back") return { back: 2 - metres, front: 2 };
    if (travel === "front") return { back: -2, front: metres - 2 };
    return { back: -metres / 2, front: metres / 2 };
  }

  private showDemo(): void {
    if (this.scenario) return;
    this.ghost = new TimelineActor(
      this.route,
      this.route.loop.length ? 5 : 1,
      this.config.character,
    );
    this.putOpponent(OPPONENT_AWAY);
  }

  // Stage

  private get showsOpponent(): boolean {
    return this.config.hasOpponent && this.config.stage.mode !== "wallToWall";
  }

  /** Metres from the start of the stage, on the same line as the player. */
  get opponentX(): number {
    return -this.opponent.sim.x;
  }

  private putOpponent(x: number): void {
    this.opponentPace = 0;
    this.opponent.placeAt(-x);
  }

  /** The opponent only walks: after a player who backs off, and out of the way of one who comes closer. */
  private stepOpponent(player: FighterActor): void {
    const { opponent, limits } = this;
    if (!this.showsOpponent) return;
    const { sim } = player;
    const gap = this.opponentX - sim.x;
    const strike = STRIKES[sim.action];
    const reach =
      strike?.button === "4" || sim.action === "ewgf" || sim.action === "wgf"
        ? 1.9
        : 1.5;
    if (
      !this.scenario &&
      strike &&
      sim.actionFrame === strike.hit + 1 &&
      gap < reach
    )
      opponent.play("hurt");
    const isFollowing =
      this.opponentPace > 0
        ? gap > OPPONENT_AWAY + 0.05
        : gap > OPPONENT_AWAY + 0.5;
    const isFree = !this.scenario && !opponent.sim.isBusy;
    const wanted = !isFree
      ? 0
      : isFollowing
        ? Math.min(OPPONENT_SPEED, (gap - OPPONENT_AWAY) * 0.06)
        : 0;
    this.opponentPace += Math.max(
      -0.003,
      Math.min(0.0016, wanted - this.opponentPace),
    );
    if (this.opponentPace < 0.001 && !isFollowing) this.opponentPace = 0;
    const next = Math.max(
      this.opponentX - this.opponentPace,
      sim.x + PERSONAL_SPACE,
    );
    opponent.follow(
      -(limits ? Math.min(next, limits.front + PERSONAL_SPACE) : next),
    );
  }

  private checkWalls(t: number): void {
    const { sim } = this.me;
    const { mode } = this.config.stage;
    const wall = sim.isAtBackWall ? "back" : sim.isAtFrontWall ? "front" : null;
    const isStartWall =
      mode === "wallToWall" &&
      this.wallTouched === null &&
      Math.abs(sim.x - this.startX) < 0.01;
    if (
      wall &&
      wall !== this.wallTouched &&
      !isStartWall &&
      (mode !== "wallToWall" || this.attempts > 0 || Math.abs(sim.x) > 1)
    ) {
      const isReturn =
        mode === "wallToWall" && Math.abs(sim.x - this.startX) < 0.01;
      if (isReturn) this.laps++;
      this.wallTouched = wall;
      this.wallAt = t;
      this.outcome = { type: "wall", wall, at: t };
      this.group?.reset();
      this.lane.halt(false);
      this.recorder.closeSoon(t);
      this.hooks.onWall(wall);
      this.hooks.onChange();
    }
    const isAway =
      Math.abs(
        sim.x -
          (this.wallTouched === "back"
            ? (this.limits?.back ?? 0)
            : (this.limits?.front ?? 0)),
      ) > 1;
    if (this.wallTouched && isAway && mode !== "reset") this.wallTouched = null;
    if (
      mode === "reset" &&
      this.wallTouched &&
      t - this.wallAt > 45 * this.simGrid.frameMs
    )
      this.resetPosition();
    this.idleFrames =
      this.feed.mask === 0 && sim.action === "stand" ? this.idleFrames + 1 : 0;
    const isOneShot =
      this.route.loop.length === 0 &&
      mode !== "wallToWall" &&
      this.config.mode !== "free";
    if (isOneShot && this.idleFrames > 40 && Math.abs(sim.x - this.startX) > 3)
      this.resetPosition();
    if (this.scenario?.phase === "wait" && this.scenario.frame === 1)
      this.resetPosition();
  }

  private playActionSounds(): void {
    const { action, actionFrame } = this.me.sim;
    if (
      action !== this.lastAction ||
      (actionFrame === 0 && (action === "backdash" || action === "crouchDash"))
    ) {
      const names: Partial<Record<ActionName, SoundName>> = {
        backdash: "backdash",
        dash: "dash",
        crouchDash: "wave",
        sidestep: "step",
        ...Object.fromEntries(
          Object.keys(STRIKES)
            .filter((item) => item !== "ewgf" && item !== "wgf")
            .map((item) => [item, "step"]),
        ),
      };
      const name = names[action];
      if (name) this.hooks.onSound(name);
      this.lastAction = action;
    }
    if ((action === "walkF" || action === "walkB") && actionFrame % 26 === 25)
      this.hooks.onSound("step");
    if (action === "run" && actionFrame % 14 === 13) this.hooks.onSound("step");
  }

  // Metronome

  private scheduleCountdown(now: number): void {
    for (let beat = 0; beat < COUNTDOWN_BEATS; beat++)
      this.hooks.onSound("countdown", now + beat * COUNTDOWN_MS);
    this.hooks.onSound("go", this.playFrom);
  }

  private scheduleMetronome(now: number): void {
    const { metronome } = this.config;
    if (
      !metronome.isOn ||
      !metronome.hasSound ||
      now < this.playFrom - SOUND_LOOKAHEAD_MS
    )
      return;
    if (metronome.source === "steady") {
      const beatMs = 60000 / metronome.bpm;
      let beat = Math.max(
        this.lastTick + 1,
        Math.ceil((now - this.playFrom) / beatMs),
      );
      for (; this.playFrom + beat * beatMs < now + SOUND_LOOKAHEAD_MS; beat++) {
        this.hooks.onSound(
          beat % metronome.accentEvery === 0 ? "accent" : "tick",
          this.playFrom + beat * beatMs,
        );
        this.lastTick = beat;
      }
      return;
    }
    const { lane } = this;
    const isFollowing = this.config.mode === "follow";
    if (!isFollowing && lane.isStalled(now)) {
      this.lastTick = -1;
      return;
    }
    const { steps } = lane.timeline;
    const timeOf = (frame: number): number =>
      isFollowing
        ? this.playFrom + frame * this.simGrid.frameMs
        : lane.timeOfFrame(frame);
    const from = Math.max(this.lastTick + 1, isFollowing ? 0 : lane.position);
    for (
      let position = from;
      position < steps.length &&
      timeOf(steps[position].start) < now + SOUND_LOOKAHEAD_MS;
      position++
    ) {
      const step = steps[position];
      const isAccent = this.isAccent(step);
      const isPress = step.mask !== 0;
      this.hooks.onSound(
        isAccent ? "accent" : isPress ? "tick" : "soft",
        timeOf(step.start),
        this.panOf(step.mask),
        { mask: step.mask, isAccent },
      );
      this.lastTick = position;
    }
  }

  /** Optional stereo: forward and back sound from the side they point to. */
  private panOf(mask: InputMask): number {
    if (!this.config.metronome.hasStereoCues) return 0;
    const facing = this.config.side === "p1" ? 0.7 : -0.7;
    if (mask & BIT.fwd) return facing;
    return mask & BIT.back && !(mask & BIT.down) ? -facing : 0;
  }

  // Follow

  private startFollowing(): void {
    this.ghost = new TimelineActor(
      this.route,
      200,
      this.config.character,
      this.startX,
    );
    this.offsets = [];
  }

  private compareWithGhost(stepIndex: number, t: number): void {
    const frame = (t - this.playFrom) / this.simGrid.frameMs;
    const nearest = this.ghost?.timeline.steps.reduce<number | null>(
      (best, step) => {
        if (step.index !== stepIndex) return best;
        const offset = frame - step.start;
        return best === null || Math.abs(offset) < Math.abs(best)
          ? offset
          : best;
      },
      null,
    );
    if (nearest === null || nearest === undefined) return;
    this.offsets = [...this.offsets.slice(-23), nearest];
    const average =
      this.offsets.reduce((sum, value) => sum + value, 0) / this.offsets.length;
    const word =
      Math.abs(average) < 1.5
        ? "Together with the demo"
        : average > 0
          ? `${average.toFixed(1)} frames behind`
          : `${(-average).toFixed(1)} frames ahead`;
    this.status = { label: "Against the demo", value: word, progress: null };
  }

  // Shadow

  private startWatching(): void {
    this.shadow = { phase: "watch", tries: 0, clean: 0, until: 0 };
    this.areGuidesHidden = false;
    this.ghost = new TimelineActor(
      this.route,
      SHADOW_DEMO_REPS,
      this.config.character,
      this.startX,
      20,
    );
    this.status = {
      label: "Shadow",
      value: "Watch",
      progress: 0,
      note: "Hands off the keys. You repeat it in a moment.",
    };
  }

  private updateShadow(now: number): void {
    if (!this.shadow) return;
    if (this.shadow.phase === "watch" && this.ghost?.isDone) {
      this.shadow.phase = "recall";
      this.ghost = null;
      this.areGuidesHidden = true;
      this.group?.reset();
      this.status = {
        label: "Shadow",
        value: "Your turn",
        progress: 0,
        note: "Do it from memory.",
      };
      this.hooks.onSound("go");
      this.hooks.onChange();
    } else if (
      this.shadow.phase === "review" &&
      now >= this.shadow.until &&
      this.feed.mask === 0
    ) {
      this.startWatching();
      this.hooks.onChange();
    }
  }

  private countShadow(result: RepResult): void {
    if (!this.shadow) return;
    this.shadow.tries++;
    if (result.isOk) this.shadow.clean++;
    const isOver = this.shadow.tries >= SHADOW_TRIES;
    this.status = {
      label: "Shadow",
      value: `${this.shadow.clean} of ${this.shadow.tries} right`,
      progress: this.shadow.tries / SHADOW_TRIES,
      note: isOver
        ? "Look at the comparison below. Next round soon."
        : "Again, from memory.",
    };
    if (!isOver) return;
    this.shadow.phase = "review";
    this.shadow.until = result.t + 3500;
    this.areGuidesHidden = false;
  }

  // Reaction

  private queueReaction(from: number): void {
    this.reaction = {
      phase: "wait",
      at: from + 900 + this.random() * 1800,
      reactionMs: null,
    };
    this.areGuidesHidden = true;
    this.status = { label: "Reaction", value: "Wait for it", progress: null };
  }

  private updateReaction(now: number): void {
    if (!this.reaction || now < this.reaction.at) return;
    if (this.reaction.phase === "rest" && this.feed.mask === 0) {
      this.queueReaction(now);
      this.hooks.onChange();
    } else if (this.reaction.phase === "wait") {
      const pool = this.config.reactionPool.length
        ? this.config.reactionPool
        : [this.config.technique];
      this.technique = pool[Math.floor(this.random() * pool.length)];
      this.route = this.routes()[0];
      this.group = this.buildGroup();
      this.lane = this.buildLane();
      this.recorder = this.buildRecorder();
      this.reaction = { phase: "go", at: now, reactionMs: null };
      this.status = { label: "Go", value: this.technique.name, progress: null };
      this.hooks.onSound("go");
      this.hooks.onChange();
    }
  }

  private allowReaction(event: RelEvent): boolean {
    if (!this.reaction) return true;
    if (this.reaction.phase === "wait" && event.isDown) {
      this.outcome = {
        type: "note",
        title: "Too soon",
        text: "Wait until the move is called.",
        at: event.t,
      };
      this.reaction = { ...this.reaction, at: event.t + 1400 };
      return false;
    }
    if (this.reaction.phase !== "go") return false;
    if (event.isDown) this.reaction.reactionMs ??= event.t - this.reaction.at;
    return true;
  }

  private finishReaction(t: number): void {
    const reactionMs = this.reaction?.reactionMs ?? null;
    this.reaction = { phase: "rest", at: t + 1100, reactionMs: null };
    this.status = {
      label: this.technique.name,
      value:
        reactionMs === null
          ? "Done"
          : `Reacted in ${Math.round(reactionMs)} ms`,
      progress: null,
    };
  }

  private scenarioContext(): ScenarioContext {
    return {
      me: this.me,
      opponent: this.opponent,
      mask: this.feed.mask,
      dir: this.feed.dir,
      settings: this.config.scenario,
      random: this.random,
      resetRunner: () => {
        this.group?.reset();
        this.recorder.finish();
      },
      report: (result) => {
        this.count(result, this.route);
      },
      sound: (name) => this.hooks.onSound(name),
    };
  }

  /** Seconds since the run began, not counting the countdown. */
  elapsedSeconds(now: number): number {
    return this.isRunning
      ? Math.max(0, (now - Math.max(this.startT, this.playFrom)) / 1000)
      : 0;
  }

  get frameMs(): number {
    return this.config.isTimed ? FRAME_MS / this.config.speed : FRAME_MS;
  }
}
