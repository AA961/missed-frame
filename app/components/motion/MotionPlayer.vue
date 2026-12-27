<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef } from "vue";
import { usePlayback } from "@/motion/engine/playback";
import MotionControls from "./MotionControls.vue";
import MotionTimeline from "./MotionTimeline.vue";

const canvas = useTemplateRef<HTMLCanvasElement>("canvas");
const stage = useTemplateRef<HTMLElement>("stage");
const playback = usePlayback(
  canvas,
  new URLSearchParams(location.search).get("film") ?? "master",
);
const {
  isPlaying,
  isLoading,
  frame,
  cut,
  format,
  isMuted,
  load,
  play,
  pause,
  seek,
  step,
} = playback;

const toggleFullscreen = (): void =>
  void (document.fullscreenElement
    ? document.exitFullscreen()
    : stage.value?.requestFullscreen());
const savePicture = (): void => {
  const link = document.createElement("a");
  link.download = `${cut.value.id}-${format.value}-${String(frame.value).padStart(4, "0")}.png`;
  link.href = canvas.value!.toDataURL("image/png");
  link.click();
};
const KEYS: Record<string, () => void> = {
  " ": () => (isPlaying.value ? pause() : play()),
  ArrowLeft: () => step(-1),
  ArrowRight: () => step(1),
  Home: () => seek(0),
  m: () => (isMuted.value = !isMuted.value),
  f: toggleFullscreen,
};
const onKey = (event: KeyboardEvent): void => {
  if (
    event.target instanceof HTMLElement &&
    event.target.closest("input, select, button")
  )
    return;
  const act = KEYS[event.key];
  if (!act) return;
  event.preventDefault();
  act();
};
onMounted(() => {
  void load();
  window.addEventListener("keydown", onKey);
});
onBeforeUnmount(() => window.removeEventListener("keydown", onKey));
</script>

<template>
  <main class="player">
    <div ref="stage" class="stage">
      <canvas
        ref="canvas"
        role="img"
        aria-label="Execution Lab film"
        @click="isPlaying ? pause() : play()"
      />
      <p v-if="isLoading">Loading</p>
    </div>
    <MotionTimeline :playback />
    <MotionControls
      :playback
      @fullscreen="toggleFullscreen"
      @picture="savePicture"
    />
  </main>
</template>

<style scoped>
.player {
  display: grid;
  grid-template-rows: minmax(0, 1fr) auto auto;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  box-sizing: border-box;
  height: 100dvh;
  padding: 14px;
  background: #3b0d1a;
  color: #fbeee3;
  font-family: "Saira Condensed", sans-serif;
}
.stage {
  position: relative;
  display: grid;
  place-items: center;
  min-height: 0;
  background: #3b0d1a;
}
canvas {
  display: block;
  max-width: 100%;
  max-height: 100%;
  min-height: 0;
  cursor: pointer;
}
p {
  position: absolute;
  font-size: 28px;
}
</style>
