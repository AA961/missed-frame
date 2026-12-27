import { deviceById } from "@/controllers/registry";
import { buildSetup, type LabSetup } from "@/controllers/setup";
import { mapInputs, type Execution } from "@/engine/execution/execution";
import {
  defaultProfiles,
  keyFor,
  type Bindings,
} from "@/engine/input/bindings";
import { notationOf } from "@/engine/input/direction";
import { explain } from "@/engine/coaching/explain";
import { RunnerGroup } from "@/engine/recognition/runnerGroup";
import {
  FighterActor,
  type FighterView,
} from "@/engine/simulation/fighterActor";
import { InputFeed } from "@/engine/simulation/inputFeed";
import { FrameGrid } from "@/engine/timing/frameGrid";
import { FRAME_MS } from "@/engine/timing/constants";
import { methodsFor, techniqueById } from "@/techniques/library";
import type { Dir, InputMask, RelInput, Side, SocdMode } from "@/types/input";
import type { RepResult } from "@/types/result";
import type { Pose } from "@/engine/simulation/skeleton";

export interface TimedInput {
  frame: number;
  input: RelInput;
  isDown: boolean;
}
const NAMES: Record<string, RelInput> = {
  u: "up",
  d: "down",
  b: "back",
  f: "fwd",
  "1": "1",
  "2": "2",
  "3": "3",
  "4": "4",
};

/** Inputs as text. "+f@8 -f@9 +f+2@12" presses forward on frame 8, lets go on 9, and presses forward and 2 on 12. */
export const inputsFrom = (script: string): TimedInput[] =>
  script
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((token) => {
      const [keys, at] = token.split("@");
      return [...keys.matchAll(/([+-])(\w)/g)].map(([, sign, key]) => ({
        frame: Number(at),
        input: NAMES[key],
        isDown: sign === "+",
      }));
    });

export interface PerformanceSpec {
  script: string;
  frames: number;
  device?: string;
  side?: Side;
  socd?: SocdMode;
  bindings?: Bindings;
  /** Technique the attempt is judged as. Without it there is no verdict. */
  technique?: string;
  route?: string;
  /** The fighter reads a double tap only inside its usual window. */
  isTimed?: boolean;
}

export interface HeldBar {
  input: RelInput;
  from: number;
  to: number;
}
/** A stretch of frames with the same inputs held. */
export interface HeldState {
  from: number;
  to: number;
  /** What the keys report. */
  mask: InputMask;
  /** What the game reads after opposite directions are resolved. */
  dir: Dir;
  notation: string;
}

/** One attempt, run once through the app: its movement, its judge and its hands. Nothing in it changes afterwards. */
export interface Performance {
  inputs: readonly TimedInput[];
  frames: number;
  setup: LabSetup;
  execution: Execution;
  bars: readonly HeldBar[];
  states: readonly HeldState[];
  results: readonly RepResult[];
  /** What the coach of the app says about the first mistake. */
  advice: { title: string; what: string; fix: string } | null;
  view: (frame: number) => FighterView;
  keyOf: (input: RelInput) => string;
}

const LEAD_IN = 30;

export const perform = ({
  script,
  frames,
  device = "keyboard-tkl",
  side = "p1",
  socd = "neutral",
  bindings = defaultProfiles()[0].bindings,
  technique: techniqueId,
  route,
  isTimed = true,
}: PerformanceSpec): Performance => {
  const inputs = inputsFrom(script);
  const setup = buildSetup({
    device: deviceById(device),
    bindings,
    side,
    socd,
  });
  const { presses, path } = mapInputs(inputs, setup, frames);
  const execution: Execution = {
    device: setup.device,
    side,
    presses,
    path,
    steps: [],
    frames,
    loopStart: 0,
    cycle: 0,
    notes: [],
  };

  const actor = new FighterActor({
    character: "kazuya",
    isTimed,
    limits: null,
  });
  const feed = new InputFeed(socd, true);
  const views: FighterView[] = [];
  const states: HeldState[] = [];
  for (let frame = -LEAD_IN; frame <= frames; frame++) {
    for (const item of inputs)
      if (item.frame === frame) feed.apply(item.input, item.isDown);
    const { changes, presses: attacks } = feed.take();
    actor.step(changes, attacks);
    views.push(actor.view());
    if (frame < 0) continue;
    const last = states[states.length - 1];
    // The judge sees the resolved direction, so left and right together are written as neutral.
    if (!last || last.mask !== feed.mask)
      states.push({
        from: frame,
        to: frame + 1,
        mask: feed.mask,
        dir: feed.dir,
        notation: notationOf(feed.mask),
      });
    else last.to = frame + 1;
  }

  const bars: HeldBar[] = [];
  for (const item of inputs) {
    if (item.isDown)
      bars.push({ input: item.input, from: item.frame, to: frames });
    else {
      const open = bars.findLast(
        (bar) => bar.input === item.input && bar.to === frames,
      );
      if (open) open.to = item.frame;
    }
  }

  const results: RepResult[] = [];
  const technique = techniqueId ? techniqueById(techniqueId) : undefined;
  if (technique) {
    const methods = methodsFor(technique, "kazuya");
    const wanted = methods.filter((item) => item.id === route);
    const group = new RunnerGroup(
      wanted.length ? wanted : [methods[0]],
      new FrameGrid(0),
      { isTimed, tolerance: 1, overlapMs: 0, shouldRetryStep: false },
      technique.electric,
    );
    const collect = (signals: ReturnType<RunnerGroup["tick"]>): void =>
      signals.forEach(
        (signal) =>
          (signal.type === "rep" || signal.type === "mistake") &&
          results.push(signal.result),
      );
    let now = 0;
    for (const { frame, input, isDown } of inputs) {
      // A little after the frame begins, as a real press does.
      const t = frame * FRAME_MS + 5;
      while ((now + 1) * FRAME_MS < t) collect(group.tick(++now * FRAME_MS));
      collect(group.handle({ t, input, isDown, code: input }));
    }
    while (now < frames) collect(group.tick(++now * FRAME_MS));
  }
  const mistake = results.find((result) => result.mistake)?.mistake;
  return {
    inputs,
    frames,
    setup,
    execution,
    bars,
    states,
    results,
    advice: mistake ? explain(mistake, { bindings, side, technique }) : null,
    keyOf: (input) => keyFor(bindings, input, side),
    view: (frame) => {
      const place = Math.max(0, Math.min(views.length - 1, frame + LEAD_IN));
      const index = Math.floor(place + 1e-6);
      const now = views[index];
      const next = views[Math.min(views.length - 1, index + 1)];
      const part = Math.max(0, place - index);
      if (part < 1e-3 || now === next) return now;
      const mixed = now.pose.map(
        (value, slot) => value + (next.pose[slot] - value) * part,
      ) as Pose;
      return {
        ...now,
        x: now.x + (next.x - now.x) * part,
        z: now.z + (next.z - now.z) * part,
        pose: mixed,
        actionFrame: now.actionFrame + (next.action === now.action ? part : 0),
      };
    },
  };
};

/** The same attempt on another controller, side or key layout. */
export const onDevice = (spec: PerformanceSpec, device: string): Performance =>
  perform({ ...spec, device });
