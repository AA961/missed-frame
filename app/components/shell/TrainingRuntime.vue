<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { isFullscreen } from "@/composables/useFullscreen";
import { useControllerInput } from "@/composables/useControllerInput";
import { useKeyboard } from "@/composables/useKeyboard";
import { isLabPlaying } from "@/composables/useLabKeys";
import { drawTurn, runFrame } from "@/composables/useFrame";
import { disposeShared } from "@/composables/oncePerBrowser";
import { useTrainer } from "@/composables/useTrainer";
import { useTrainingShell } from "@/composables/useTrainingShell";
import { frameMeter, frameStats, startFrameStats } from "@/render/frameStats";
import { AUTO_STEPS, autoQuality } from "@/render/graphics";
import { GpuTimer } from "@/render/gpuTimer";
import { useSettings } from "@/stores/settings";
import { useTraining } from "@/stores/training";
import PerformanceView from "./PerformanceView.vue";
import ConfirmDialog from "@/components/ui/ConfirmDialog.vue";

/**
 * Everything that has to exist exactly once while someone trains: the trainer, its clock, the keys and the controllers.
 * It is mounted beside the pages, not inside one, so moving between pages never starts a second one.
 */
const trainer = useTrainer();
const { state } = useSettings();
const training = useTraining();
const shell = useTrainingShell();
useKeyboard(trainer);
useControllerInput(trainer);
void training.load();

watch(
  () => state.theme,
  (theme) => (document.documentElement.dataset.look = theme),
  { immediate: true },
);
watch(
  () => trainer.page.value,
  (page) => {
    if (
      page !== "practice" &&
      page !== "lab" &&
      trainer.session.value.isRunning
    )
      trainer.stop();
    // The wind of the stage does not follow anyone to the public pages.
    trainer.sound.setLevels(
      page === null ? { ...state.sound, master: 0 } : { ...state.sound },
    );
  },
);

watch(
  () => {
    const isPlayPage =
      trainer.page.value === "practice" ||
      (trainer.page.value === "lab" && isLabPlaying.value);
    if (!isPlayPage) return true;
    void trainer.version.value;
    const isRunningFull =
      isFullscreen.value &&
      trainer.session.value.isRunning &&
      trainer.player.value === null;
    return state.layout !== "focus" && !isRunningFull;
  },
  (hasNav) => (shell.hasNav = hasNav),
  { immediate: true },
);

const shownToast = ref("");
let toastTimer: ReturnType<typeof setTimeout> | undefined;
watch(
  () => trainer.toast.value,
  (toast) => {
    shownToast.value = toast?.text ?? "";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (shownToast.value = ""), 2600);
  },
);

/** Two pictures of a 60 Hz screen, with some room for uneven clocks. */
const LOW_POWER_GAP_MS = 1000 / 30 - 6;
let lastDrawn = 0;
/** Auto quality follows how evenly the pictures arrive. Input, timing and scoring never notice. */
const watchSpeed = (gap: number): void => {
  if (state.arena.quality !== "auto" || trainer.page.value !== "practice")
    return;
  if (!autoQuality.note(gap, state.arena.graphics.isLowPower)) return;
  if (autoQuality.step === AUTO_STEPS.length)
    trainer.showToast(
      "Changed to the flat drawing, because 3D is too slow here",
    );
};

let handle = 0;
const loop = (now: number): void => {
  handle = requestAnimationFrame(loop);
  const { isLowPower, stats } = state.arena.graphics;
  drawTurn.isOn = !isLowPower || now - lastDrawn > LOW_POWER_GAP_MS;
  GpuTimer.isOn = stats === "full";
  if (drawTurn.isOn) {
    frameMeter.tick(now);
    watchSpeed(now - lastDrawn);
    lastDrawn = now;
    startFrameStats();
  }
  const from = performance.now();
  trainer.frame(now);
  frameStats.simulation = performance.now() - from;
  runFrame(now);
};
onMounted(() => {
  handle = requestAnimationFrame(loop);
  shell.isReady = true;
});
onBeforeUnmount(() => {
  cancelAnimationFrame(handle);
  clearTimeout(toastTimer);
  shell.isReady = false;
  disposeShared();
});
</script>

<template>
  <div>
    <p v-if="shownToast" class="toast" role="status">{{ shownToast }}</p>
    <PerformanceView
      v-if="
        state.arena.graphics.stats !== 'off' &&
        (trainer.page.value === 'practice' || trainer.page.value === 'lab')
      "
    />
    <ConfirmDialog />
  </div>
</template>

<style scoped>
.toast {
  position: fixed;
  left: 50%;
  bottom: 26px;
  z-index: 10;
  translate: -50% 0;
  margin: 0;
  padding: 9px 18px;
  border-radius: var(--radius);
  background: var(--text);
  color: var(--bg);
  font: 600 17px/1.3 var(--condensed);
}
</style>
