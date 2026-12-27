import type { RelInput, Side, SocdMode } from "@/types/input";
import type { CharacterId, Technique } from "@/types/technique";
import type { RepResult, Verdict } from "@/types/result";
import type { ActionMap, FingerMap } from "@/types/device";
import type { CustomLayout } from "@/types/lab";
import type { Bindings } from "@/engine/input/bindings";

export const RECORDING_FORMAT = "tekken-execution-lab/replay";
export const RECORDING_VERSION = 1;

export interface RecordedEvent {
  id: number;
  /** Milliseconds since the first input of the recording. */
  t: number;
  input: RelInput;
  isDown: boolean;
  code: string;
}

/** What was in the player's hands. It only affects how a replay is drawn, never how it is judged. */
export interface RecordedSetup {
  deviceId: string;
  gripId: string;
  /** Set when the device came from the designer, which may have changed since. */
  layout?: CustomLayout;
  actions: ActionMap;
  fingers: FingerMap;
  source: "keyboard" | "gamepad";
}

export interface RecordedMark {
  t: number;
  type: "rep" | "mistake";
  result: RepResult;
}

/** Everything needed to play an attempt again exactly as it was, whatever the settings are now. */
export interface Recording {
  id: string;
  at: number;
  techniqueId: string;
  /** Kept so a custom drill can be replayed after it is edited or deleted. */
  technique: Technique;
  routeId: string;
  character: CharacterId;
  side: Side;
  mode: string;
  isTimed: boolean;
  speed: number;
  tolerance: number;
  overlapMs: number;
  shouldRetryStep: boolean;
  socd: SocdMode;
  bindings: Bindings;
  /** Offset of the first input inside its 60 Hz frame, so frame boundaries are kept. */
  gridOffsetMs: number;
  events: RecordedEvent[];
  marks: RecordedMark[];
  durationMs: number;
  startX: number;
  limits: { back: number; front: number } | null;
  isFavourite: boolean;
  /** Missing in replays from before the Controller Lab. */
  setup?: RecordedSetup;
  /** Only there, and false, when the controller could not hold left and right together. */
  canHoldOpposites?: boolean;
}

export interface RecordingSummary {
  reps: number;
  clean: number;
  mistakes: number;
  best: Verdict | null;
}

const VERDICT_ORDER: Verdict[] = [
  "miss",
  "late",
  "early",
  "correct",
  "wgf",
  "good",
  "perfect",
  "electric",
  "perfectElectric",
];

export const summariseRecording = (recording: Recording): RecordingSummary => {
  const results = recording.marks.map((mark) => mark.result);
  const best = results.reduce<Verdict | null>(
    (top, result) =>
      top === null ||
      VERDICT_ORDER.indexOf(result.verdict) > VERDICT_ORDER.indexOf(top)
        ? result.verdict
        : top,
    null,
  );
  return {
    reps: results.length,
    clean: results.filter((result) => result.isOk).length,
    mistakes: results.filter((result) => !result.isOk).length,
    best,
  };
};

export const exportRecording = (recording: Recording): string =>
  JSON.stringify(
    { format: RECORDING_FORMAT, version: RECORDING_VERSION, recording },
    null,
    2,
  );

export const importRecording = (text: string): Recording => {
  const data = JSON.parse(text) as {
    format?: string;
    version?: number;
    recording?: Recording;
  };
  if (data.format !== RECORDING_FORMAT || !data.recording)
    throw new Error("This file is not a replay from this app.");
  if ((data.version ?? 0) > RECORDING_VERSION)
    throw new Error("This replay comes from a newer version of the app.");
  const { recording } = data;
  const isUsable =
    Array.isArray(recording.events) &&
    recording.events.length > 0 &&
    Array.isArray(recording.marks) &&
    Array.isArray(recording.technique?.routes);
  if (!isUsable)
    throw new Error("This replay is damaged. It has no inputs in it.");
  return { ...recording, id: `${recording.id}-import-${Date.now()}` };
};
