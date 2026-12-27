import {
  computed,
  markRaw,
  onBeforeUnmount,
  ref,
  shallowRef,
  watch,
} from "vue";
import type { StageFrame } from "@/render/lab/stagePainter";
import {
  DrillCheck,
  buildCorrection,
  type Correction,
} from "@/engine/execution/correction";
import {
  buildAttempt,
  frameOfTime,
  timeOfFrame,
} from "@/engine/execution/attempt";
import { SHOWN_AT } from "@/engine/execution/player";
import {
  RIGHT_COLOR,
  WRONG_COLOR,
  frameAt,
  liveFrame,
  paintParts,
  partsOf,
  type FrameSource,
} from "@/engine/execution/stageFrame";
import { neededParts, wrongParts, type Marked } from "@/engine/execution/tags";
import { LiveHands } from "@/engine/hands/liveHands";
import { InputRouter } from "@/engine/input/inputRouter";
import { FRAME_MS } from "@/engine/timing/constants";
import { inputsIn } from "@/types/input";
import { controlOfInput } from "@/engine/execution/execution";
import { useSettings } from "@/stores/settings";
import { useControllers } from "./useControllers";
import { keySink } from "./useKeyboard";
import { compareBy } from "./usePracticeView";
import { useLab } from "./useLab";
import { useTrainer } from "./useTrainer";

/** Freeze, watch, repeat, done. Or the mistake and its correction in turns. */
export type FixStage =
  "freeze" | "watch" | "repeat" | "done" | "loopMine" | "loopCorrect";

const FREEZE_MS = 1600;
const HOLD_MS = 900;
const FIX_RATE = 0.05;
/** Shows every correct state long enough to be read, however short it is in the game. */
const MIN_STATE_MS = 650;

/** A recorded attempt beside the correct execution, with the guided correction. */
export const useComparison = () => {
  const lab = useLab();
  const trainer = useTrainer();
  const controllers = useControllers();
  const settings = useSettings();

  const player = computed(() => {
    void trainer.version.value;
    return trainer.player.value;
  });
  const setup = computed(() =>
    player.value ? lab.setupForRecording(player.value.replay.recording) : null,
  );
  const attempt = computed(() =>
    player.value && setup.value
      ? markRaw(buildAttempt(player.value.replay, setup.value))
      : null,
  );
  const mine = computed<FrameSource | null>(() =>
    attempt.value && setup.value
      ? {
          setup: setup.value,
          execution: attempt.value.mine,
          plan: lab.planOf(setup.value, attempt.value.mine),
        }
      : null,
  );
  const correct = computed<FrameSource | null>(() =>
    attempt.value && setup.value
      ? {
          setup: setup.value,
          execution: attempt.value.correct,
          plan: lab.planOf(setup.value, attempt.value.correct),
        }
      : null,
  );

  const myFrame = (): number =>
    player.value ? frameOfTime(player.value.replay, player.value.t) : 0;
  const clampTo = (source: FrameSource, frame: number): number =>
    Math.max(0, Math.min(source.execution.frames - 0.01, frame));
  const correctFrame = (): number => {
    if (!attempt.value || !correct.value) return 0;
    return clampTo(
      correct.value,
      compareBy.value === "step"
        ? attempt.value.toCorrect(myFrame())
        : myFrame(),
    );
  };
  const seekFrame = (frame: number): void =>
    trainer.touchReplay((current) =>
      current.seek(timeOfFrame(current.replay, frame)),
    );

  // Guided correction
  const stage = ref<FixStage | null>(null);
  const correction = shallowRef<Correction | null>(null);
  const drill = shallowRef<DrillCheck | null>(null);
  /** Bumped on every step of the exercise. */
  const drillPulse = ref(0);
  let elapsed = 0;
  let clock = 0;
  let live: LiveHands | null = null;
  let router: InputRouter | null = null;
  let held = 0;

  const wrong = computed<Marked | null>(() =>
    correction.value && setup.value
      ? wrongParts(correction.value.mistake, setup.value)
      : null,
  );
  const needed = computed<Marked | null>(() =>
    correction.value && setup.value
      ? neededParts(
          correction.value.needed,
          setup.value,
          correction.value.target,
        )
      : null,
  );
  const drillLeft = computed(() => {
    void drillPulse.value;
    return {
      position: drill.value?.position ?? 0,
      slips: drill.value?.slips ?? 0,
    };
  });
  /** What to repeat: the short states of the correction, without a start that needs nothing. */
  const repeatStates = computed(() => {
    const states = correction.value?.drill ?? [];
    return states.length > 1 && states[0].mask === 0 ? states.slice(1) : states;
  });

  const enter = (next: FixStage): void => {
    stage.value = next;
    elapsed = 0;
    clock =
      next === "loopMine"
        ? (correction.value?.mine[0] ?? 0)
        : (correction.value?.correct[0] ?? 0);
    if (next !== "repeat") closeKeys();
  };
  const open = (index: number, first: FixStage): void => {
    if (!attempt.value || !setup.value || index < 0) return;
    correction.value = buildCorrection(attempt.value, index, setup.value);
    if (!correction.value) return;
    trainer.touchReplay((current) =>
      current.seek(current.replay.mistakes[index].t),
    );
    enter(first);
  };
  const mistakeIndex = computed(() => {
    void trainer.pulse.value;
    const current = player.value;
    if (!current) return -1;
    const { mistakes } = current.replay;
    const active = current.activeMistake;
    if (active) return mistakes.indexOf(active);
    const next = mistakes.findIndex((item) => item.t >= current.t);
    return next >= 0 ? next : mistakes.length - 1;
  });
  const showCorrection = (): void => open(mistakeIndex.value, "freeze");
  const loopBoth = (): void => open(mistakeIndex.value, "loopMine");

  const closeKeys = (): void => {
    if (keySink.value === sink) keySink.value = null;
    live = null;
    router = null;
  };
  const apply = (events: ReturnType<InputRouter["keyDown"]>): void => {
    for (const event of events) {
      live?.input(event);
      const bit = {
        up: 1,
        down: 2,
        back: 4,
        fwd: 8,
        "1": 16,
        "2": 32,
        "3": 64,
        "4": 128,
      }[event.input];
      held = event.isDown ? held | bit : held & ~bit;
    }
    if (!events.length || !drill.value) return;
    // Several inputs of one button arrive together, so the state is only read once.
    if (drill.value.update(held)) drillPulse.value++;
    if (drill.value.isDone && stage.value === "repeat") stage.value = "done";
  };
  const sink = {
    down: (code: string, t: number): void =>
      apply(router?.keyDown(code, t) ?? []),
    up: (code: string, t: number): void => apply(router?.keyUp(code, t) ?? []),
    isWanted: (code: string): boolean => router?.isGameKey(code) ?? false,
  };
  /** The player's own hands, on the device they are using now. */
  const repeat = (): void => {
    if (!correction.value || !correct.value) return;
    const { side } = correct.value.setup;
    const device = controllers.playSetup.value.device;
    const own =
      device.id === correct.value.setup.device.id
        ? correct.value.setup
        : lab.setupFor(device, side);
    enter("repeat");
    held = 0;
    drill.value = markRaw(
      new DrillCheck(repeatStates.value.map((item) => item.mask)),
    );
    drillPulse.value++;
    router = new InputRouter(controllers.bindingsWith(settings.bindings), side);
    const base =
      own === correct.value.setup ? correct.value.plan : lab.demoFor(own).plan;
    live = new LiveHands(own, base, { ...lab.lab.lever });
    keySink.value = sink;
  };
  const close = (): void => {
    closeKeys();
    stage.value = null;
    correction.value = null;
    drill.value = null;
  };
  const resume = (): void => {
    close();
    trainer.touchReplay((current) => {
      if (!current.isPlaying) current.toggle();
    });
  };

  /** Moves the guided part. Call once for each picture. */
  const advance = (realMs: number): void => {
    const now = correction.value;
    if (!stage.value || !now) return;
    elapsed += realMs;
    if (stage.value === "freeze" && elapsed > FREEZE_MS) enter("watch");
    else if (stage.value === "watch") {
      clock += (realMs * rateAt(clock)) / FRAME_MS;
      if (clock >= now.correct[1]) clock = now.correct[0];
    } else if (stage.value === "loopMine" || stage.value === "loopCorrect") {
      const [from, to] = stage.value === "loopMine" ? now.mine : now.correct;
      clock = Math.min(
        to,
        Math.max(from, clock) + (realMs * rateAt(clock)) / FRAME_MS,
      );
      if (clock < to) elapsed = 0;
      else if (elapsed > HOLD_MS)
        enter(stage.value === "loopMine" ? "loopCorrect" : "loopMine");
    }
  };
  /** Slower wherever a state is so short that it could not be seen. */
  const rateAt = (frame: number): number => {
    if (stage.value === "loopMine" || !correct.value) return FIX_RATE;
    const step = correct.value.execution.steps.find(
      (item) => frame >= item.frame && frame < item.end,
    );
    return step
      ? Math.min(FIX_RATE, ((step.end - step.frame) * FRAME_MS) / MIN_STATE_MS)
      : FIX_RATE;
  };

  const paintWrong = (extra: Marked | null) => ({
    tags: extra?.tags ?? [],
    paint: extra
      ? (lit: Parameters<typeof paintParts>[0]) =>
          paintParts(lit, extra.parts, WRONG_COLOR)
      : undefined,
  });
  const paintNeeded = (extra: Marked | null) => ({
    tags: extra?.tags ?? [],
    paint: extra
      ? (lit: Parameters<typeof paintParts>[0]) =>
          paintParts(lit, extra.parts, RIGHT_COLOR)
      : undefined,
  });

  const activeMarks = computed<Marked | null>(() => {
    void trainer.pulse.value;
    const active = player.value?.activeMistake;
    return active && setup.value
      ? wrongParts(active.mistake, setup.value)
      : null;
  });
  /** Buttons for the next state of the exercise. */
  const nextMarks = computed<Marked | null>(() => {
    const { position } = drillLeft.value;
    const next = repeatStates.value[position];
    const source = correct.value;
    if (!next || !source) return null;
    const before = repeatStates.value[position - 1]?.mask ?? 0;
    const jobs = [
      ["press", next.mask & ~before],
      ["release", before & ~next.mask],
      ["keep", next.mask & before],
    ] as const;
    const list = jobs.flatMap(([job, mask]) =>
      inputsIn(mask).map((input) => ({
        job,
        input,
        control: controlOfInput(source.setup, input) ?? "",
        finger: null,
      })),
    );
    return neededParts(
      list
        .filter((item) => item.control)
        .map((item) => ({
          ...item,
          finger: source.setup.fingers[item.control] ?? null,
        })),
      source.setup,
      next.mask,
    );
  });

  const readMine = (now: number): StageFrame | null => {
    const source = mine.value;
    if (!source) return null;
    if ((stage.value === "repeat" || stage.value === "done") && live)
      return liveFrame(
        live,
        now,
        correct.value && live.setup === correct.value.setup
          ? { busy: partsOf(correct.value.execution, live.setup).busy }
          : {},
      );
    if (stage.value === "loopMine")
      return frameAt(
        source,
        clampTo(source, clock),
        clock >= (correction.value?.at ?? 0) ? paintWrong(wrong.value) : {},
      );
    if (stage.value && correction.value)
      return frameAt(
        source,
        clampTo(source, correction.value.at + 0.4),
        paintWrong(wrong.value),
      );
    return frameAt(
      source,
      clampTo(source, myFrame()),
      player.value?.isPlaying ? {} : paintWrong(activeMarks.value),
    );
  };
  const readCorrect = (): StageFrame | null => {
    const source = correct.value;
    if (!source) return null;
    const now = correction.value;
    if (!stage.value || !now) return frameAt(source, correctFrame());
    if (stage.value === "freeze" || stage.value === "loopMine")
      return frameAt(
        source,
        clampTo(source, now.correctAt + SHOWN_AT),
        paintNeeded(needed.value),
      );
    if (stage.value === "watch" || stage.value === "loopCorrect")
      return frameAt(
        source,
        clampTo(source, clock),
        clock >= now.correctAt - 0.5 && clock < now.correctAt + 4
          ? { tags: needed.value?.tags }
          : {},
      );
    const state =
      repeatStates.value[
        Math.min(drillLeft.value.position, repeatStates.value.length - 1)
      ];
    return frameAt(
      source,
      clampTo(source, state.frame + 0.8),
      stage.value === "repeat" ? { tags: nextMarks.value?.tags } : {},
    );
  };

  /** Buttons a mistake is about, so the camera can come closer. */
  const focus = computed<string[] | undefined>(() => {
    if (!lab.lab.hasMistakeZoom || player.value?.isPlaying) return undefined;
    void trainer.pulse.value;
    const parts = stage.value
      ? [...(wrong.value?.parts ?? []), ...(needed.value?.parts ?? [])]
      : player.value?.isPlaying
        ? []
        : (activeMarks.value?.parts ?? []);
    return parts.length ? parts.map((item) => item.control) : undefined;
  });

  watch(player, close);
  onBeforeUnmount(close);
  return {
    player,
    setup,
    attempt,
    mine,
    correct,
    myFrame,
    correctFrame,
    seekFrame,
    stage,
    correction,
    drill,
    drillLeft,
    repeatStates,
    mistakeIndex,
    showCorrection,
    loopBoth,
    repeat,
    resume,
    close,
    enter,
    advance,
    readMine,
    readCorrect,
    focus,
  };
};
