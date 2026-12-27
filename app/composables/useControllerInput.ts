import { onBeforeUnmount, onMounted } from "vue";
import { useControllers } from "./useControllers";
import { keySink } from "./useKeyboard";
import { isLabPlaying } from "./useLabKeys";
import type { Trainer } from "./useTrainer";

/** Sends real controller presses to whatever is being practised, exactly like keys. */
export const useControllerInput = (trainer: Trainer): void => {
  const controllers = useControllers();
  const isPlaying = (): boolean =>
    trainer.player.value === null &&
    (trainer.page.value === "practice" ||
      (trainer.page.value === "lab" && isLabPlaying.value));
  let stop: (() => void) | undefined;
  onMounted(() => {
    stop = controllers.start({
      press: (code, t) => {
        if (keySink.value) keySink.value.down(code, t);
        else if (isPlaying() && trainer.session.value.isGameKey(code))
          trainer.press(code, t);
      },
      release: (code, t) => {
        keySink.value?.up(code, t);
        trainer.release(code, t);
      },
      isBusy: () =>
        trainer.session.value.isRunning && trainer.session.value.mask !== 0,
      lost: (name) => trainer.loseController(name),
      found: (name, isReady) =>
        trainer.showToast(
          isReady
            ? `${name} connected`
            : `${name} connected. Set it up once in the Controller Lab.`,
        ),
    });
  });
  onBeforeUnmount(() => stop?.());
};
