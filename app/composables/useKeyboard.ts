import { onBeforeUnmount, onMounted, ref, shallowRef } from "vue";
import { APP_ACTIONS, type AppAction } from "@/engine/input/bindings";
import { useSettings } from "@/stores/settings";
import { useControllers } from "./useControllers";
import { labActions, isLabPlaying } from "./useLabKeys";
import { isEnteringFullscreen } from "./useFullscreen";
import type { Trainer } from "./useTrainer";

/** While something else needs the keyboard (a dialog, a key being bound), nothing here reacts. */
export const isKeyboardCaptured = ref(false);

/** Something that wants the game keys for itself for a moment, such as repeating a correction. */
export interface KeySink {
  down: (code: string, t: number) => void;
  up: (code: string, t: number) => void;
  isWanted: (code: string) => boolean;
}
export const keySink = shallowRef<KeySink | null>(null);

const PICKERS = ["checkbox", "radio", "range"];
const isPicker = (target: EventTarget | null): boolean =>
  target instanceof HTMLSelectElement ||
  (target instanceof HTMLInputElement && PICKERS.includes(target.type));
const isTyping = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  !isPicker(target) &&
  (target.isContentEditable || ["INPUT", "TEXTAREA"].includes(target.tagName));

const isOnControl = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  target.closest("button, a, summary") !== null;

const REPLAY_ACTIONS: readonly AppAction[] = [
  "replayPause",
  "prevInput",
  "nextInput",
  "prevFrame",
  "nextFrame",
  "replayStart",
  "replayEnd",
  "exit",
  "fullscreen",
  "openSettings",
  "restart",
];

export const useKeyboard = (trainer: Trainer): void => {
  const settings = useSettings();
  const { state } = settings;
  const controllers = useControllers();

  const actions: Record<AppAction, () => void> = {
    toggleRun: () => trainer.toggle(),
    restart: () => trainer.restart(),
    resetPosition: () => trainer.session.value.resetPosition(),
    switchSide: () => trainer.switchSide(),
    toggleTiming: () => (state.isTimed = !state.isTimed),
    replayLast: () => trainer.replayLast(),
    replayPause: () => trainer.touchReplay((player) => player.toggle()),
    prevInput: () => trainer.touchReplay((player) => player.stepInput(-1)),
    nextInput: () => trainer.touchReplay((player) => player.stepInput(1)),
    prevFrame: () => trainer.touchReplay((player) => player.stepFrame(-1)),
    nextFrame: () => trainer.touchReplay((player) => player.stepFrame(1)),
    replayStart: () => trainer.touchReplay((player) => player.seek(0)),
    replayEnd: () =>
      trainer.touchReplay((player) => player.seek(player.replay.durationMs)),
    toggleMetronome: () => (state.metronome.isOn = !state.metronome.isOn),
    toggleGuide: () => (state.hasGuide = !state.hasGuide),
    fullscreen: () => void trainer.switchFullscreen(),
    openSettings: () => (trainer.page.value = "settings"),
    exit: () => {
      if (trainer.player.value) trainer.closeReplay();
      else if (state.layout === "focus") state.layout = "advanced";
      else trainer.page.value = "practice";
    },
  };

  const findAction = (event: KeyboardEvent): AppAction | undefined => {
    const code =
      event.shiftKey && !event.code.startsWith("Shift")
        ? `Shift+${event.code}`
        : event.code;
    const isReplaying =
      trainer.player.value !== null ||
      (trainer.page.value === "lab" && !isLabPlaying.value);
    return (
      APP_ACTIONS.find(
        (action) =>
          settings.bindings[action].includes(code) &&
          isReplaying === REPLAY_ACTIONS.includes(action),
      ) ??
      APP_ACTIONS.find(
        (action) =>
          settings.bindings[action].includes(code) &&
          (isReplaying
            ? action !== "toggleRun"
            : action === "exit" ||
              action === "fullscreen" ||
              action === "openSettings" ||
              action === "restart"),
      )
    );
  };

  let wasPointerLast = false;
  const onPointerDown = (): void => {
    wasPointerLast = true;
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    // Public pages are for reading. No key means anything there.
    if (trainer.page.value === null) return;
    // A list or slider picked with the mouse must not swallow the next move key.
    if (isPicker(event.target)) {
      if (!wasPointerLast) return;
      (event.target as HTMLElement).blur();
    }
    if (event.code === "Tab" && isOnControl(event.target))
      wasPointerLast = false;
    if (
      isKeyboardCaptured.value ||
      isTyping(event.target) ||
      (event.ctrlKey && !trainer.session.value.isGameKey(event.code)) ||
      event.metaKey ||
      event.altKey
    )
      return;
    const isInLab = trainer.page.value === "lab";
    const isOnPractice =
      trainer.page.value === "practice" || (isInLab && isLabPlaying.value);
    const session = trainer.session.value;
    const sink = keySink.value;
    if (sink?.isWanted(event.code)) {
      event.preventDefault();
      if (!event.repeat) sink.down(event.code, performance.now());
      return;
    }
    const isGameKey =
      isOnPractice && !trainer.player.value && session.isGameKey(event.code);
    if (isGameKey) {
      event.preventDefault();
      if (event.repeat) return;
      controllers.usedKeyboard();
      trainer.press(
        event.code,
        Math.min(event.timeStamp || performance.now(), performance.now()),
      );
      return;
    }
    const action = findAction(event);
    if (
      !action ||
      (event.repeat &&
        !["prevInput", "nextInput", "prevFrame", "nextFrame"].includes(action))
    )
      return;
    if (
      isInLab &&
      !(event.code === "Space" && isOnControl(event.target)) &&
      labActions.value?.(action)
    ) {
      event.preventDefault();
      return;
    }
    if (
      !isOnPractice &&
      action !== "exit" &&
      action !== "fullscreen" &&
      action !== "openSettings"
    )
      return;
    // With a control in focus, Tab moves on and Space presses it, as everywhere else.
    if (
      (event.code === "Tab" || event.code === "Space") &&
      isOnControl(event.target) &&
      !session.isRunning
    )
      return;
    event.preventDefault();
    actions[action]();
  };

  const onKeyUp = (event: KeyboardEvent): void => {
    if (keySink.value?.isWanted(event.code))
      keySink.value.up(event.code, performance.now());
    const session = trainer.session.value;
    if (!session.heldCodes.has(event.code)) return;
    if (!isTyping(event.target)) event.preventDefault();
    session.keyUp(
      event.code,
      Math.min(event.timeStamp || performance.now(), performance.now()),
    );
  };

  const onLeave = (): void =>
    trainer.session.value.releaseAll(performance.now());
  const onBlur = (): void => {
    if (!isEnteringFullscreen()) onLeave();
  };
  const onVisibility = (): void => {
    if (!document.hidden) return;
    onLeave();
    if (trainer.session.value.isRunning) {
      trainer.stop();
      trainer.showToast("Paused while you were away");
    }
  };
  /** A mouse click should not leave a button or a menu link focused, or Space would press it again. */
  const onPointerUp = (): void => {
    requestAnimationFrame(() => {
      const active = document.activeElement;
      if (
        trainer.page.value !== null &&
        (active instanceof HTMLButtonElement ||
          active instanceof HTMLAnchorElement)
      )
        active.blur();
    });
  };

  onMounted(() => {
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("pointerup", onPointerUp);
    document.addEventListener("visibilitychange", onVisibility);
  });
  onBeforeUnmount(() => {
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    window.removeEventListener("blur", onBlur);
    window.removeEventListener("pointerdown", onPointerDown, true);
    window.removeEventListener("pointerup", onPointerUp);
    document.removeEventListener("visibilitychange", onVisibility);
  });
};
