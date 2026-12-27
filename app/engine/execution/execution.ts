import {
  ATTACK_BITS,
  BIT,
  DIRECTION_BITS,
  inputsIn,
  isAttack,
  type Dir,
  type InputMask,
  type RelInput,
  type Side,
  type SocdMode,
} from "@/types/input";
import type { Route } from "@/types/technique";
import type { DeviceDef, FingerMap } from "@/types/device";
import {
  COMBO_ACTIONS,
  partsOf,
  toAbsolute,
  type GameAction,
} from "@/engine/input/bindings";
import { DirectionResolver } from "@/engine/input/direction";
import type { Controls } from "@/engine/hands/fingerAssignment";
import type { FingerId } from "@/engine/hands/rig";
import { ReferenceTimeline } from "@/engine/recognition/reference";

/** One control held from one moment to another. Frames may be fractions when they come from a recording. */
export interface Press {
  control: string;
  finger: FingerId | null;
  start: number;
  end: number;
  inputs: RelInput[];
  /** Marked in a replay when this press or its release was the mistake. */
  isWrong?: boolean;
}

/** Where a d-pad, stick or lever points from this frame on. Right and up are positive. */
export interface PathPoint {
  frame: number;
  x: -1 | 0 | 1;
  y: -1 | 0 | 1;
}

export interface ExecutionStep {
  frame: number;
  end: number;
  mask: InputMask;
  index: number;
  rep: number;
}

/** A technique, or a recorded attempt, as real presses on one device. Everything that is drawn comes from here. */
export interface Execution {
  device: DeviceDef;
  side: Side;
  presses: Press[];
  path: PathPoint[];
  steps: ExecutionStep[];
  frames: number;
  /** First frame of the part that repeats, and how long it is. */
  loopStart: number;
  cycle: number;
  notes: string[];
}

export interface LogicalEvent {
  frame: number;
  input: RelInput;
  isDown: boolean;
  code?: string;
}

export interface Setup {
  device: DeviceDef;
  controls: Controls;
  fingers: FingerMap;
  side: Side;
  socd: SocdMode;
}

export const PAD_CODE = "pad/";
/** The control a recorded code belongs to, if this device has it. */
export const controlOfCode = (
  device: DeviceDef,
  code: string | undefined,
): string | null => {
  if (!code) return null;
  if (code.startsWith(PAD_CODE))
    return (
      device.controls.find((item) => item.id === code.slice(PAD_CODE.length))
        ?.id ?? null
    );
  return device.controls.find((item) => item.code === code)?.id ?? null;
};

/** The control that gives an input here. Directions on a d-pad, stick or lever all come from the same one. */
export const controlOfInput = (
  setup: Pick<Setup, "device" | "controls" | "side">,
  input: RelInput,
): string | null =>
  !isAttack(input) && setup.device.mover
    ? setup.device.mover
    : (setup.controls[toAbsolute(input, setup.side)]?.id ?? null);

const comboFor = (
  controls: Controls,
  attacks: RelInput[],
): GameAction | null => {
  if (attacks.length < 2) return null;
  const wanted = attacks.reduce((mask, input) => mask | BIT[input], 0);
  return (
    COMBO_ACTIONS.find(
      (action) =>
        controls[action] &&
        partsOf(action).reduce(
          (mask, part) => mask | BIT[part as RelInput],
          0,
        ) === wanted,
    ) ?? null
  );
};

const X_OF: Record<Dir, -1 | 0 | 1> = {
  n: 0,
  f: 1,
  b: -1,
  d: 0,
  u: 0,
  df: 1,
  db: -1,
  uf: 1,
  ub: -1,
};
const Y_OF: Record<Dir, -1 | 0 | 1> = {
  n: 0,
  f: 0,
  b: 0,
  d: -1,
  u: 1,
  df: -1,
  db: -1,
  uf: 1,
  ub: 1,
};
export const pointOfDir = (
  dir: Dir,
  side: Side,
): { x: -1 | 0 | 1; y: -1 | 0 | 1 } => {
  const x = side === "p1" ? X_OF[dir] : -X_OF[dir];
  return { x: (x === 0 ? 0 : x) as -1 | 0 | 1, y: Y_OF[dir] };
};

/** Turns logical presses and releases into what the hands do on this device. */
export const mapInputs = (
  events: readonly LogicalEvent[],
  setup: Setup,
  end: number,
): Pick<Execution, "presses" | "path"> => {
  const { device, controls, fingers, side, socd } = setup;
  const presses: Press[] = [];
  const path: PathPoint[] = [];
  const open = new Map<string, Press>();
  const holderOf = new Map<RelInput, string>();
  const resolver = new DirectionResolver(socd);

  const close = (input: RelInput, frame: number): void => {
    const id = holderOf.get(input);
    holderOf.delete(input);
    const press = id === undefined ? undefined : open.get(id);
    if (!press || !id || [...holderOf.values()].includes(id)) return;
    press.end = frame;
    open.delete(id);
  };
  const openPress = (
    control: string,
    inputs: RelInput[],
    frame: number,
  ): void => {
    const press: Press = {
      control,
      finger: fingers[control] ?? null,
      start: frame,
      end,
      inputs,
    };
    presses.push(press);
    open.set(control, press);
    for (const input of inputs) holderOf.set(input, control);
  };

  let index = 0;
  while (index < events.length) {
    const { frame } = events[index];
    const now: LogicalEvent[] = [];
    while (index < events.length && events[index].frame === frame)
      now.push(events[index++]);
    let hasMoved = false;
    for (const event of now) {
      if (!isAttack(event.input) && device.mover) {
        resolver.apply(event);
        hasMoved = true;
      } else if (!event.isDown) close(event.input, frame);
    }
    if (hasMoved) {
      const point = { frame, ...pointOfDir(resolver.dir, side) };
      const last = path[path.length - 1];
      if (last && last.frame === frame) path[path.length - 1] = point;
      else if (!last || last.x !== point.x || last.y !== point.y)
        path.push(point);
    }
    const downs = now.filter(
      (event) => event.isDown && (isAttack(event.input) || !device.mover),
    );
    // A recorded key is shown as the key that was really used.
    const rest: RelInput[] = [];
    const byControl = new Map<string, RelInput[]>();
    for (const event of downs) {
      const known = controlOfCode(device, event.code);
      if (known)
        byControl.set(known, [...(byControl.get(known) ?? []), event.input]);
      else rest.push(event.input);
    }
    for (const [control, inputs] of byControl)
      openPress(control, inputs, frame);
    const attacks = rest.filter(isAttack);
    const combo = comboFor(controls, attacks);
    if (combo) openPress(controls[combo]!.id, attacks, frame);
    for (const input of combo ? rest.filter((item) => !isAttack(item)) : rest) {
      const control = controls[toAbsolute(input, side)];
      if (control) openPress(control.id, [input], frame);
    }
  }
  return { presses, path };
};

export interface ReferenceInput extends Setup {
  route: Route;
  reps: number;
  /** Pause between separate repetitions, in frames. */
  rest?: number;
  /** Quiet frames before the first input. */
  lead?: number;
}

/** The correct execution on this device, built from the technique itself. */
export const buildReference = (input: ReferenceInput): Execution => {
  const { route, reps, rest = 26, lead = 14 } = input;
  const timeline = new ReferenceTimeline(route, reps, rest);
  const events = timeline.events.map((event) => ({
    frame: event.frame + lead,
    input: event.input,
    isDown: event.isDown,
  }));
  const tail = route.loop.length ? 16 : 0;
  const frames = lead + timeline.length + tail;
  const { presses, path } = mapInputs(events, input, frames);
  const hasLoop = route.loop.length > 0;
  return {
    device: input.device,
    side: input.side,
    presses,
    path,
    frames,
    steps: timeline.steps.map((step) => ({
      frame: step.start + lead,
      end: step.end + lead,
      mask: step.mask,
      index: step.index,
      rep: step.rep,
    })),
    loopStart:
      lead +
      (hasLoop
        ? (timeline.steps.find((step) => step.index === timeline.loopStart)
            ?.start ?? 0)
        : 0),
    cycle: timeline.cycle,
    notes: missingControls(input, route),
  };
};

/** Actions the technique needs that this device has no control for. */
export const missingControls = (setup: Setup, route: Route): string[] => {
  const mask = [...route.opening, ...route.loop].reduce(
    (sum, step) => sum | step.mask,
    0,
  );
  const needed = inputsIn(setup.device.mover ? mask & ATTACK_BITS : mask);
  return needed
    .filter((input) => !setup.controls[toAbsolute(input, setup.side)])
    .map((input) => toAbsolute(input, setup.side));
};

export const hasBothDirections = (route: Route): boolean =>
  [...route.opening, ...route.loop].some(
    (step) => (step.mask & (BIT.back | BIT.fwd)) === (BIT.back | BIT.fwd),
  );

/** Whether two opposite directions can be held at once, and count as neutral. */
export const canHoldOpposites = (device: DeviceDef, socd: SocdMode): boolean =>
  device.mover === null && socd === "neutral";

/** Some routes only exist on some devices. Falls back to one that the device can really do. */
export const routeForDevice = (
  routes: readonly Route[],
  wanted: Route,
  device: DeviceDef,
  socd: SocdMode,
): { route: Route; reason: "opposites" | "socd" | null } => {
  if (!wanted.needsNeutralSocd || canHoldOpposites(device, socd))
    return { route: wanted, reason: null };
  const other = routes.find((route) => !route.needsNeutralSocd);
  if (!other) return { route: wanted, reason: null };
  return { route: other, reason: device.mover ? "opposites" : "socd" };
};

/** Last step that has begun. */
export const stepAt = (
  execution: Execution,
  frame: number,
): ExecutionStep | null => {
  const step = execution.steps.findLast((item) => item.frame <= frame + 1e-6);
  return step && frame < step.end ? step : null;
};
export const maskAt = (execution: Execution, frame: number): InputMask =>
  stepAt(execution, frame)?.mask ?? 0;
export const pressedAt = (execution: Execution, frame: number): Press[] =>
  execution.presses.filter(
    (press) => press.start <= frame + 1e-6 && press.end > frame + 1e-6,
  );
export const pointAt = (
  execution: Execution,
  frame: number,
): PathPoint | null =>
  execution.path.findLast((point) => point.frame <= frame + 1e-6) ?? null;
export const directionOf = (mask: InputMask): InputMask =>
  mask & DIRECTION_BITS;
