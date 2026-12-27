import type { Replay } from "@/engine/replay/replay";
import type { LabSetup } from "@/controllers/setup";
import {
  buildReference,
  mapInputs,
  type Execution,
  type LogicalEvent,
} from "./execution";

/** A recorded attempt beside the correct execution, both on the player's own controller. */
export interface Attempt {
  replay: Replay;
  mine: Execution;
  correct: Execution;
  /** Frame of my recording to the matching moment of the correct execution. */
  toCorrect: (frame: number) => number;
  toMine: (frame: number) => number;
  /** For every input that has a partner: frames since the last such input, mine and correct. */
  gaps: ReadonlyMap<number, { mine: number; correct: number }>;
}

/** Exact position on the 60 Hz grid of the recording. Whole numbers are frame borders. */
export const frameOfTime = (replay: Replay, t: number): number =>
  (t + replay.recording.gridOffsetMs) / replay.frameMs;
export const timeOfFrame = (replay: Replay, frame: number): number =>
  frame * replay.frameMs - replay.recording.gridOffsetMs;

const lineThrough =
  (points: [number, number][]) =>
  (value: number): number => {
    if (!points.length) return value;
    const next = points.findIndex(([x]) => x > value);
    if (next === 0) return value + points[0][1] - points[0][0];
    if (next === -1)
      return (
        value + points[points.length - 1][1] - points[points.length - 1][0]
      );
    const [[x0, y0], [x1, y1]] = [points[next - 1], points[next]];
    return x1 - x0 < 1e-6 ? y1 : y0 + ((value - x0) / (x1 - x0)) * (y1 - y0);
  };

const gapsOf = (replay: Replay): Attempt["gaps"] => {
  const gaps = new Map<number, { mine: number; correct: number }>();
  let cursor = 0;
  let last: { mine: number; correct: number } | null = null;
  for (const row of replay.rows) {
    if (row.type === "missing") continue;
    const input = replay.inputs[cursor++];
    if (row.type !== "match" || !input) continue;
    const now = { mine: input.frame, correct: row.expected.frame };
    if (last)
      gaps.set(input.index, {
        mine: now.mine - last.mine,
        correct: now.correct - last.correct,
      });
    last = now;
  }
  return gaps;
};

/** Pairs of equal inputs, kept in order so that time never runs backwards on either side. */
const anchors = (replay: Replay): [number, number][] => {
  const points: [number, number][] = [];
  let cursor = 0;
  for (const row of replay.rows) {
    if (row.type === "missing") continue;
    const input = replay.inputs[cursor++];
    if (row.type !== "match" || !input) continue;
    const point: [number, number] = [
      frameOfTime(replay, input.t),
      row.expected.frame,
    ];
    const last = points[points.length - 1];
    if (!last || (point[0] > last[0] + 1e-6 && point[1] > last[1]))
      points.push(point);
  }
  return points;
};

export const buildAttempt = (replay: Replay, setup: LabSetup): Attempt => {
  const events: LogicalEvent[] = replay.inputs.map((item) => ({
    frame: frameOfTime(replay, item.t),
    input: item.input,
    isDown: item.isDown,
    code: item.code,
  }));
  const end = replay.frames.length;
  const { presses, path } = mapInputs(events, setup, end);
  const correct = buildReference({
    ...setup,
    route: replay.route,
    reps: replay.reps,
    rest: replay.rest,
    lead: replay.startFrame,
  });
  const mine: Execution = {
    ...correct,
    presses,
    path,
    frames: end,
    steps: [],
    loopStart: 0,
    cycle: 0,
    notes: [],
  };
  const wrong = replay.mistakes.flatMap(({ inputIndex }) =>
    replay.inputs[inputIndex] ? [replay.inputs[inputIndex]] : [],
  );
  for (const input of wrong) {
    const frame = frameOfTime(replay, input.t);
    const press = presses.find(
      (item) =>
        item.inputs.includes(input.input) &&
        Math.abs((input.isDown ? item.start : item.end) - frame) < 1e-6,
    );
    if (press) press.isWrong = true;
  }
  const points = anchors(replay);
  return {
    replay,
    mine,
    correct,
    toCorrect: lineThrough(points),
    toMine: lineThrough(points.map(([x, y]) => [y, x])),
    gaps: gapsOf(replay),
  };
};
