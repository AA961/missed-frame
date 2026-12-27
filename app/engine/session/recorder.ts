import type { RelEvent } from "@/types/input";
import type { RepResult } from "@/types/result";
import type { FrameGrid } from "@/engine/timing/frameGrid";
import type {
  RecordedEvent,
  RecordedMark,
  Recording,
} from "@/engine/replay/recording";

export type RecordingContext = Omit<
  Recording,
  | "id"
  | "at"
  | "gridOffsetMs"
  | "events"
  | "marks"
  | "durationMs"
  | "startX"
  | "isFavourite"
>;

const AFTERMATH_MS = 450;
const MAX_EVENTS = 1200;

/** Collects raw inputs from the first key of an attempt until it ends. */
export class Recorder {
  private events: RecordedEvent[] = [];
  private marks: RecordedMark[] = [];
  private startT = 0;
  private startX = 0;
  private closeAt: number | null = null;
  private readonly grid: FrameGrid;
  private readonly context: RecordingContext;
  private readonly onDone: (recording: Recording) => void;

  constructor(
    grid: FrameGrid,
    context: RecordingContext,
    onDone: (recording: Recording) => void,
  ) {
    this.grid = grid;
    this.context = context;
    this.onDone = onDone;
  }

  get isEmpty(): boolean {
    return this.events.length === 0;
  }

  input(event: RelEvent, x: number): void {
    if (this.closeAt !== null && event.isDown) this.finish();
    if (this.events.length === 0) {
      if (!event.isDown) return;
      this.startT = event.t;
      this.startX = x;
    }
    if (this.events.length >= MAX_EVENTS) return;
    this.events.push({
      id: this.events.length,
      t: event.t - this.startT,
      input: event.input,
      isDown: event.isDown,
      code: event.code,
    });
  }

  mark(type: RecordedMark["type"], result: RepResult): void {
    if (this.events.length)
      this.marks.push({ t: result.t - this.startT, type, result });
  }

  /** Ends the recording a moment later, so what happened right after is included. */
  closeSoon(t: number): void {
    this.closeAt ??= t + AFTERMATH_MS;
  }

  tick(t: number): void {
    if (this.closeAt !== null && t >= this.closeAt) this.finish();
  }

  discard(): void {
    this.events = [];
    this.marks = [];
    this.closeAt = null;
  }

  finish(): void {
    const { events, marks, startT } = this;
    this.discard();
    if (events.length === 0 || marks.length === 0) return;
    const frame = this.grid.frameOf(startT);
    this.onDone({
      ...this.context,
      id: `${Date.now().toString(36)}-${Math.round(startT).toString(36)}`,
      at: Date.now(),
      gridOffsetMs: startT - this.grid.timeOf(frame),
      events,
      marks,
      durationMs: events[events.length - 1].t + AFTERMATH_MS,
      startX: this.startX,
      isFavourite: false,
    });
  }
}
