import type { Side } from "@/types/input";
import type { CharacterId } from "@/types/technique";
import type { RepResult } from "@/types/result";
import type { Bindings } from "@/engine/input/bindings";
import { explain, plural } from "@/engine/coaching/explain";
import type { Recording } from "@/engine/replay/recording";
import { PracticeSession } from "@/engine/session/practiceSession";
import { techniqueById } from "@/techniques/library";

export interface AttemptOptions {
  bindings: Bindings;
  side: Side;
  character: CharacterId;
  onChange: () => void;
  onVerdict: (verdict: AttemptVerdict) => void;
  onRecording?: (recording: Recording) => void;
}

export interface AttemptVerdict {
  isOk: boolean;
  /** Punch frame minus down-forward frame. Null when the motion never got that far. */
  sync: number | null;
  title: string;
  text: string;
}

/** Slack for the motion before the punch, in frames. The punch itself still has to land on the very same frame. */
const MOTION_SLACK = 8;

const describe = (
  result: RepResult,
  bindings: Bindings,
  side: Side,
): AttemptVerdict => {
  const { electric, mistake, isOk } = result;
  const sync = electric?.sync ?? null;
  if (isOk)
    return {
      isOk,
      sync,
      title: "Same frame",
      text: "Down-forward and right punch landed together. That is an electric.",
    };
  if (sync) {
    const size = Math.abs(sync);
    const word = sync > 0 ? "late" : "early";
    const fix =
      sync > 0
        ? "Press right punch as you enter down-forward."
        : "Wait for down-forward, then punch with it.";
    return {
      isOk,
      sync,
      title: `${plural(size, "frame")} ${word}`,
      text: `${Math.abs(electric?.syncMs ?? 0).toFixed(1)} ms ${word}. ${fix}`,
    };
  }
  if (!mistake)
    return {
      isOk,
      sync,
      title: "Not yet",
      text: "Let go of every key and start the motion again.",
    };
  const { title, fix } = explain(mistake, {
    bindings,
    side,
    technique: techniqueById("ewgf"),
  });
  return { isOk, sync, title, text: fix };
};

/**
 * A try on the start page, judged by the trainer's own recognition.
 * It has no way to the history or the settings: its results only go to the page that made it.
 */
export class AttemptSession {
  private readonly session: PracticeSession;

  constructor(
    {
      bindings,
      side,
      character,
      onChange,
      onVerdict,
      onRecording = () => undefined,
    }: AttemptOptions,
    now: number,
  ) {
    const technique = techniqueById("ewgf");
    if (!technique) throw new Error("The electric is missing from the library");
    this.session = new PracticeSession(
      {
        technique,
        routeId: "full",
        character,
        side,
        bindings,
        socd: "neutral",
        mode: "rhythm",
        isTimed: true,
        speed: 1,
        tolerance: MOTION_SLACK,
        overlapMs: 35,
        cancelWindow: [11, 13],
        stage: { mode: "endless", metres: 12 },
        hasOpponent: false,
        metronome: {
          isOn: false,
          source: "technique",
          bpm: 120,
          accentEvery: 4,
          hasStereoCues: false,
          hasSound: false,
        },
        hasCountdown: false,
        scenario: { windupFrames: 26, minWaitFrames: 70, maxWaitFrames: 170 },
        reactionPool: [],
      },
      {
        onChange,
        onRep: (result) => onVerdict(describe(result, bindings, side)),
        onRecording,
        onSound: () => undefined,
        onWall: () => undefined,
      },
      now,
    );
    this.session.start(now);
  }

  isGameKey(code: string): boolean {
    return this.session.isGameKey(code);
  }
  isHeld(code: string): boolean {
    return this.session.heldCodes.has(code);
  }
  press(code: string, at: number): void {
    this.session.keyDown(code, at);
  }
  letGo(code: string, at: number): void {
    this.session.keyUp(code, at);
  }
  /** Moves the clock on. How often this runs changes nothing about the result. */
  update(now: number): void {
    this.session.update(now);
  }
  /** Held inputs, for the lit keys. */
  get mask(): number {
    return this.session.mask;
  }
  /** The window lost focus: a key that is still down would never be let go. */
  releaseAll(now: number): void {
    this.session.abandon(now);
  }
  /** A try that already has its verdict is still handed over. One that was cut short is not. */
  end(now: number): void {
    this.session.restartAttempt();
    this.session.abandon(now);
    this.session.stop(now);
  }
}
