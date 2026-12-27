import { DIRECTION_BITS, type InputMask, type RelInput } from "@/types/input";
import type { Mistake, RepResult } from "@/types/result";
import type { Route } from "@/types/technique";
import { FrameGrid } from "@/engine/timing/frameGrid";
import { RunnerGroup } from "@/engine/recognition/runnerGroup";
import type { RunnerSignal } from "@/engine/recognition/sequenceRunner";
import { ReferenceTimeline } from "@/engine/recognition/reference";
import {
  FighterActor,
  type FighterView,
} from "@/engine/simulation/fighterActor";
import { InputFeed } from "@/engine/simulation/inputFeed";
import { baseRouteId, possibleRoutes } from "@/techniques/library";
import { alignSequences, type AlignedRow, type Token } from "./alignment";
import type { Recording } from "./recording";

export interface ReplayInput {
  index: number;
  t: number;
  frame: number;
  input: RelInput;
  isDown: boolean;
  code: string;
  heldBefore: InputMask;
  heldAfter: InputMask;
  /** Held state that was correct after this input. */
  expectedMask: InputMask;
  stepIndex: number;
  mistake?: Mistake;
}

export interface ReplayFrame {
  frame: number;
  mask: InputMask;
  pressed: RelInput[];
  released: RelInput[];
  expectedMask: InputMask;
  referenceMask: InputMask;
  mine: FighterView;
  reference: FighterView;
}

export interface Replay {
  recording: Recording;
  route: Route;
  inputs: ReplayInput[];
  frames: ReplayFrame[];
  mistakes: { t: number; mistake: Mistake; inputIndex: number }[];
  successes: { t: number; result: RepResult }[];
  rows: AlignedRow[];
  frameMs: number;
  durationMs: number;
  /** Frame of the first correct input. The reference starts there. */
  startFrame: number;
  /** Repetitions of the reference, and the pause between them. */
  reps: number;
  rest: number;
}

const TAIL_FRAMES = 36;
const REST_FRAMES = 24;

/**
 * Rebuilds an attempt from its raw inputs with the settings it was recorded with.
 * Nothing here can reach the statistics: it only reads the recording.
 */
export const buildReplay = (recording: Recording): Replay => {
  const { technique } = recording;
  const routes =
    recording.routeId === "any"
      ? possibleRoutes(technique.routes, recording.canHoldOpposites)
      : technique.routes.filter(
          (route) => baseRouteId(route.id) === baseRouteId(recording.routeId),
        );
  const usable = routes.length ? routes : technique.routes;
  const grid = new FrameGrid(
    -recording.gridOffsetMs,
    recording.isTimed ? recording.speed : 1,
  );
  const simGrid = new FrameGrid(-recording.gridOffsetMs, recording.speed);
  const group = new RunnerGroup(usable, grid, recording, technique.electric);
  const inputs: ReplayInput[] = [];
  const mistakes: Replay["mistakes"] = [];
  const successes: Replay["successes"] = [];
  let firstStart: number | null = null;
  let lead = usable[0];

  const read = (signals: RunnerSignal[], inputIndex: number): void => {
    for (const signal of signals) {
      if (signal.type === "start") firstStart ??= signal.t;
      if (signal.type === "rep" && signal.result.isOk)
        successes.push({ t: signal.t, result: signal.result });
      const mistake =
        signal.type === "mistake"
          ? signal.mistake
          : signal.type === "rep"
            ? signal.result.mistake
            : undefined;
      if (!mistake) continue;
      const at = inputs.findLastIndex((item) => item.t <= mistake.t + 0.01);
      const index = at >= 0 ? at : inputIndex;
      mistakes.push({
        t: inputs[index]?.t ?? mistake.t,
        mistake,
        inputIndex: index,
      });
      if (inputs[index]) inputs[index].mistake = mistake;
    }
  };

  let mask: InputMask = 0;
  let frame = 0;
  recording.events.forEach((event, index) => {
    while (grid.timeOf(frame + 1) < event.t)
      read(group.tick(grid.timeOf(++frame)), index - 1);
    const heldBefore = mask;
    const expected = group.lead.expected;
    const signals = group.handle(event);
    mask = group.lead.mask;
    const didAccept = signals.some(
      (signal) =>
        signal.type === "step" ||
        signal.type === "start" ||
        signal.type === "rep",
    );
    inputs.push({
      index,
      t: event.t,
      frame: simGrid.frameOf(event.t),
      input: event.input,
      isDown: event.isDown,
      code: event.code,
      heldBefore,
      heldAfter: mask,
      expectedMask: didAccept ? mask : (expected?.mask ?? 0),
      stepIndex: group.lead.index,
    });
    read(signals, index);
    lead = group.lead.route;
  });
  for (let tail = 0; tail < TAIL_FRAMES; tail++)
    read(group.tick(grid.timeOf(++frame)), inputs.length - 1);

  const reps = Math.max(1, recording.marks.length + 1);
  const timeline = new ReferenceTimeline(lead, reps, REST_FRAMES);
  const startFrame = firstStart === null ? 0 : simGrid.frameOf(firstStart);
  const lastInput = inputs[inputs.length - 1];
  const frameCount = (lastInput?.frame ?? 0) + TAIL_FRAMES;
  const frames = simulate(recording, inputs, timeline, startFrame, frameCount);

  const actual: Token[] = inputs.map((item) => ({
    input: item.input,
    isDown: item.isDown,
    frame: item.frame,
  }));
  const expected: Token[] = timeline.events.map((item) => ({
    input: item.input,
    isDown: item.isDown,
    frame: item.frame + startFrame,
  }));
  return {
    recording,
    route: lead,
    inputs,
    frames,
    mistakes,
    successes,
    frameMs: simGrid.frameMs,
    rows: alignSequences(actual.slice(0, 400), expected.slice(0, 500)),
    durationMs: frameCount * simGrid.frameMs,
    startFrame,
    reps,
    rest: REST_FRAMES,
  };
};

const simulate = (
  recording: Recording,
  inputs: ReplayInput[],
  timeline: ReferenceTimeline,
  startFrame: number,
  count: number,
): ReplayFrame[] => {
  const options = {
    character: recording.character,
    isTimed: recording.isTimed,
    limits: recording.limits,
  };
  const mine = new FighterActor(options);
  const reference = new FighterActor({ ...options, isTimed: false });
  mine.placeAt(recording.startX);
  reference.placeAt(recording.startX);
  const myFeed = new InputFeed(recording.socd, recording.isTimed);
  const referenceFeed = new InputFeed("neutral", false);
  const frames: ReplayFrame[] = [];
  let cursor = 0;
  let expectedMask = inputs[0]?.expectedMask ?? 0;
  for (let frame = 0; frame < count; frame++) {
    const pressed: RelInput[] = [];
    const released: RelInput[] = [];
    while (cursor < inputs.length && inputs[cursor].frame <= frame) {
      const item = inputs[cursor++];
      myFeed.apply(item.input, item.isDown);
      (item.isDown ? pressed : released).push(item.input);
      expectedMask = item.expectedMask;
    }
    for (const event of timeline.events)
      if (event.frame + startFrame === frame)
        referenceFeed.apply(event.input, event.isDown);
    const mineTurn = myFeed.take();
    const referenceTurn = referenceFeed.take();
    mine.step(mineTurn.changes, mineTurn.presses);
    reference.step(referenceTurn.changes, referenceTurn.presses);
    frames.push({
      frame,
      mask: myFeed.mask,
      pressed,
      released,
      expectedMask,
      referenceMask: referenceFeed.mask,
      mine: mine.view(),
      reference: reference.view(),
    });
  }
  return frames;
};

export const directionPart = (mask: InputMask): InputMask =>
  mask & DIRECTION_BITS;

/** Playback position over a replay. It owns time only, so pausing and stepping are exact. */
export class ReplayPlayer {
  readonly replay: Replay;
  t = 0;
  rate = 0.1;
  isPlaying = false;
  isLooping = false;
  shouldPauseOnMistake = true;
  /** Section to loop, in milliseconds. */
  section: [number, number] | null = null;
  /** The mistake that is played again and again, by its place in the list. */
  repeated: number | null = null;

  constructor(replay: Replay) {
    this.replay = replay;
  }

  get frameIndex(): number {
    return Math.max(
      0,
      Math.min(
        this.replay.frames.length - 1,
        Math.floor(
          (this.t + this.replay.recording.gridOffsetMs) / this.replay.frameMs +
            1e-6,
        ),
      ),
    );
  }

  /** The same place with its fraction, so pictures between two frames can be drawn. */
  get position(): number {
    if (!this.isPlaying) return this.frameIndex;
    const exact =
      (this.t + this.replay.recording.gridOffsetMs) / this.replay.frameMs;
    return Math.max(this.frameIndex, Math.min(this.frameIndex + 0.999, exact));
  }

  get frame(): ReplayFrame {
    return this.replay.frames[this.frameIndex];
  }

  /** Index of the last input that has happened, or -1. */
  get inputIndex(): number {
    return this.replay.inputs.findLastIndex((item) => item.t <= this.t + 0.001);
  }

  get activeMistake(): Replay["mistakes"][number] | null {
    const current = this.inputIndex;
    return (
      this.replay.mistakes.find((item) => item.inputIndex === current) ?? null
    );
  }

  /** Advances by real time. Returns true when it stopped on a mistake. */
  advance(realMs: number): boolean {
    if (!this.isPlaying) return false;
    const from = this.t;
    const [start, end] = this.section ?? [0, this.replay.durationMs];
    this.t = from + realMs * this.rate;
    if (this.shouldPauseOnMistake && this.repeated === null) {
      const next = this.replay.mistakes.find(
        (item) => item.t > from + 0.001 && item.t <= this.t,
      );
      if (next) {
        this.t = next.t;
        this.isPlaying = false;
        return true;
      }
    }
    if (this.t >= end) {
      this.t = this.isLooping ? start : end;
      this.isPlaying = this.isLooping;
    }
    return false;
  }

  toggle(): void {
    if (!this.isPlaying && this.t >= this.replay.durationMs) this.t = 0;
    this.isPlaying = !this.isPlaying;
  }

  seek(t: number): void {
    this.isPlaying = false;
    this.t = Math.max(0, Math.min(this.replay.durationMs, t));
  }

  stepInput(direction: 1 | -1): void {
    const { inputs } = this.replay;
    const target =
      direction === 1
        ? inputs.find((item) => item.t > this.t + 0.001)
        : inputs.findLast((item) => item.t < this.t - 0.001);
    this.seek(target ? target.t : direction === 1 ? this.replay.durationMs : 0);
  }

  stepFrame(direction: 1 | -1): void {
    this.seekFrame(this.frameIndex + direction);
  }

  /** A frame shows its last instant, so every input inside it is included. */
  seekFrame(index: number): void {
    this.seek(
      (index + 1) * this.replay.frameMs -
        this.replay.recording.gridOffsetMs -
        0.01,
    );
  }

  jumpToMistake(direction: 1 | -1 | "first"): void {
    const { mistakes } = this.replay;
    const target =
      direction === "first"
        ? mistakes[0]
        : direction === 1
          ? mistakes.find((item) => item.t > this.t + 0.001)
          : mistakes.findLast((item) => item.t < this.t - 0.001);
    if (target) this.seek(target.t);
  }

  /** Plays the frames around one mistake in a loop. The recording itself never changes. */
  repeatMistake(index: number, frames: number): void {
    const target = this.replay.mistakes[index];
    if (!target) return;
    const reach = frames * this.replay.frameMs;
    this.section = [
      Math.max(0, target.t - reach),
      Math.min(this.replay.durationMs, target.t + reach),
    ];
    this.repeated = index;
    this.t = this.section[0];
    this.isLooping = true;
    this.isPlaying = true;
  }

  stopRepeating(): void {
    if (this.repeated === null) return;
    this.section = null;
    this.repeated = null;
    this.isLooping = false;
    this.isPlaying = false;
  }

  jumpToSuccess(): void {
    const { successes } = this.replay;
    const target =
      successes.find((item) => item.t > this.t + 0.001) ?? successes[0];
    if (target) this.seek(target.t);
  }
}
