<script setup lang="ts">
import { computed } from "vue";
import { sceneById } from "@/motion/data/storyboard";
import type { Playback } from "@/motion/engine/playback";

const { playback } = defineProps<{ playback: Playback }>();
const { cut, frame, length, seek } = playback;
const clips = computed(() => {
  let at = 0;
  return cut.value.clips.map(({ scene, from, to }) => {
    const start = at;
    at += to - from;
    return {
      key: `${scene}-${start}`,
      title: sceneById(scene).title,
      start,
      length: to - from,
    };
  });
});
</script>

<template>
  <div class="timeline">
    <div class="clips">
      <button
        v-for="clip in clips"
        :key="clip.key"
        type="button"
        :class="{
          'is-now': frame >= clip.start && frame < clip.start + clip.length,
        }"
        :style="{ flexGrow: clip.length }"
        :title="clip.title"
        @click="seek(clip.start)"
      >
        {{ clip.title }}
      </button>
    </div>
    <input
      type="range"
      min="0"
      :max="length - 1"
      step="1"
      :value="frame"
      aria-label="Frame"
      @input="seek(Number(($event.target as HTMLInputElement).value))"
    />
  </div>
</template>

<style scoped>
.timeline {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 6px;
}
.clips {
  display: flex;
  gap: 3px;
}
.clips button {
  flex: 1 1 0;
  min-width: 0;
  padding: 6px 8px;
  overflow: hidden;
  border: 0;
  border-radius: 4px;
  background: #270811;
  color: #e3bcb5;
  font:
    600 14px "Saira Condensed",
    sans-serif;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
}
.clips button.is-now {
  background: #6fe3dc;
  color: #270811;
}
.clips button:focus-visible,
input:focus-visible {
  outline: 2px solid #fbeee3;
  outline-offset: 2px;
}
input {
  width: 100%;
  margin: 0;
  accent-color: #6fe3dc;
}
</style>
