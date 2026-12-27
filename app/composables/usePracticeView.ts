import { computed, ref, type ComputedRef } from "vue";
import type { Attack, InputMask, RelInput, Side } from "@/types/input";
import { inputsIn, has, isAttack } from "@/types/input";
import type { Route, Technique } from "@/types/technique";
import type { Bindings } from "@/engine/input/bindings";
import { useSettings } from "@/stores/settings";
import { makeLabels, type Labels } from "./useLabels";
import type { Mover } from "@/types/device";
import { moverOf } from "@/controllers/setup";
import { useControllers } from "./useControllers";
import { useFrame } from "./useFrame";
import { useLab } from "./useLab";
import { handsDemo } from "./useLiveHands";
import { useTrainer } from "./useTrainer";

export type KeyState = "idle" | "held" | "wrong" | "press" | "keep" | "release";

export interface KeyView {
  state: KeyState;
  text: string;
}
export type KeyViews = Partial<Record<RelInput, KeyView>>;

export interface PracticeView {
  isReplay: boolean;
  technique: Technique;
  route: Route;
  side: Side;
  bindings: Bindings;
  /** One thumb or hand for all directions, or null when they are separate keys. */
  mover: Mover | null;
  labels: Labels;
  mine: InputMask;
  /** Null when the right input is hidden on purpose. */
  correct: InputMask | null;
  mineKeys: KeyViews;
  correctKeys: KeyViews;
}

const TAP_FRAMES = 6;

/** Every input the route needs. */
export const usedIn = (route: Route): InputMask =>
  [...route.opening, ...route.loop].reduce((mask, step) => mask | step.mask, 0);
export const attacksOf = (route: Route): Attack[] =>
  inputsIn(usedIn(route)).filter(isAttack);

/** How the correct side of a replay is lined up: by the step reached, or by the clock. */
export const compareBy = ref<"step" | "time">("step");

let shared: ComputedRef<PracticeView> | null = null;
const demoMask = ref<InputMask>(0);

/** One reading of the session or the open replay, shared by every panel on the practice page. */
export const usePracticeView = (): ComputedRef<PracticeView> => {
  const trainer = useTrainer();
  const { state } = useSettings();
  const controllers = useControllers();
  const lab = useLab();
  shared ??= computed(() => {
    void trainer.version.value;
    const player = trainer.player.value;
    if (player) {
      void trainer.pulse.value;
      return replayView();
    }
    return liveView();
  });

  const replayView = (): PracticeView => {
    const player = trainer.player.value!;
    const { frame, replay } = player;
    const { recording } = replay;
    const mover = moverOf(lab.setupForRecording(recording).device);
    const labels = makeLabels({
      bindings: recording.bindings,
      side: recording.side,
      notation: state.notation,
      mover,
    });
    const mine =
      player.inputIndex >= 0
        ? compareBy.value === "step"
          ? replay.inputs[player.inputIndex].heldAfter
          : frame.mask
        : 0;
    const correct =
      compareBy.value === "step"
        ? (replay.inputs[player.inputIndex]?.expectedMask ?? 0)
        : frame.referenceMask;
    const wrongInput = player.activeMistake?.mistake.input;
    const mineKeys: KeyViews = {};
    const correctKeys: KeyViews = {};
    for (const input of inputsIn(mine))
      mineKeys[input] = {
        state: input === wrongInput || !has(correct, input) ? "wrong" : "held",
        text:
          input === wrongInput || !has(correct, input) ? "Not here" : "Held",
      };
    for (const input of inputsIn(correct))
      correctKeys[input] = {
        state: has(mine, input) ? "held" : "press",
        text: has(mine, input) ? "Held" : "Needed",
      };
    return {
      isReplay: true,
      technique: recording.technique,
      route: replay.route,
      side: recording.side,
      bindings: recording.bindings,
      mover,
      labels,
      mine,
      correct,
      mineKeys,
      correctKeys,
    };
  };

  const liveView = (): PracticeView => {
    const session = trainer.session.value;
    const { side } = session.config;
    const mover = moverOf(controllers.playSetup.value.device);
    const labels = makeLabels({
      bindings: session.config.bindings,
      side,
      notation: state.notation,
      mover,
    });
    const mine = session.mask;
    const isHidden = session.areGuidesHidden || !state.hasGuide;
    const isDemo =
      !session.isRunning ||
      (session.config.mode === "shadow" && session.ghost !== null);
    const target = isHidden
      ? null
      : isDemo
        ? demoMask.value
        : session.expectedMask;
    const mineKeys: KeyViews = {};
    const wrong = new Set(
      session.history.filter((item) => item.isWrong).map((item) => item.id),
    );
    for (const input of inputsIn(mine)) {
      const press = session.history.findLast(
        (item) => item.input === input && item.isDown,
      );
      const isWrong = press !== undefined && wrong.has(press.id);
      mineKeys[input] = {
        state: isWrong ? "wrong" : "held",
        text: isWrong ? "Wrong" : "Held",
      };
    }
    const correctKeys: KeyViews = {};
    if (target !== null && isDemo)
      for (const input of inputsIn(target))
        correctKeys[input] = { state: "held", text: "Hold" };
    else if (target !== null) {
      const isTap = (session.runner?.expected?.ideal ?? 0) <= TAP_FRAMES;
      for (const input of inputsIn(target | mine)) {
        const isWanted = has(target, input);
        const isHeld = has(mine, input);
        // A thumb only passes through a direction, so it is never told to keep one.
        correctKeys[input] = isWanted
          ? isHeld
            ? {
                state: "keep",
                text: mover && !isAttack(input) ? "Stay" : "Keep",
              }
            : { state: "press", text: isTap ? "Tap" : "Hold" }
          : { state: "release", text: "Let go" };
      }
    }
    const isShowingLead = session.isRunning && session.runner !== null;
    return {
      isReplay: false,
      technique: session.technique,
      route: isShowingLead ? session.runner!.route : session.route,
      side,
      bindings: session.config.bindings,
      mover,
      labels,
      mine,
      correct: target,
      mineKeys,
      correctKeys,
    };
  };
  return shared;
};

/** Keeps the demo keys in step with the ghost. Use once, on the practice page. */
export const useDemoKeys = (): void => {
  const trainer = useTrainer();
  useFrame(() => {
    // Beside the drawn hands the keys follow the hands, so both show the same moment.
    const mask =
      handsDemo.value && !trainer.session.value.isRunning
        ? handsDemo.value.mask
        : trainer.session.value.demoMask;
    if (mask !== demoMask.value) demoMask.value = mask;
  });
};
