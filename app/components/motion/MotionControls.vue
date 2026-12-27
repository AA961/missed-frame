<script setup lang="ts">
import { computed, ref } from "vue";
import { CUTS } from "@/motion/data/storyboard";
import { QUALITIES, SPEEDS, type Playback } from "@/motion/engine/playback";
import { BUSES } from "@/motion/engine/sound";
import { OUTPUT_FPS } from "@/motion/engine/time";

const { playback } = defineProps<{ playback: Playback }>();
const emit = defineEmits<{ fullscreen: []; picture: [] }>();
const {
  cut,
  format,
  quality,
  speed,
  frame,
  length,
  place,
  isPlaying,
  isLooping,
  isMuted,
  volumes,
  measured,
  play,
  pause,
  seek,
  step,
  choose,
} = playback;
const NAMES = {
  music: "Music",
  interface: "Interface",
  rhythm: "Inputs",
} as const;
const clock = computed(
  () =>
    `${String(Math.floor(frame.value / OUTPUT_FPS / 60))}:${String(Math.floor(frame.value / OUTPUT_FPS) % 60).padStart(2, "0")}.${String(frame.value % OUTPUT_FPS).padStart(2, "0")}`,
);
const command = computed(
  () => `node build/motion/export.mjs --only ${cut.value.id}`,
);
const isCopied = ref(false);
const copy = async (): Promise<void> => {
  await navigator.clipboard.writeText(command.value);
  isCopied.value = true;
  setTimeout(() => (isCopied.value = false), 1500);
};
</script>

<template>
  <div class="controls">
    <div class="row">
      <button
        type="button"
        class="is-main"
        @click="isPlaying ? pause() : play()"
      >
        {{ isPlaying ? "Pause" : "Play" }}
      </button>
      <button type="button" @click="seek(0)">Restart</button>
      <button type="button" aria-label="Previous frame" @click="step(-1)">
        −1 frame
      </button>
      <button type="button" aria-label="Next frame" @click="step(1)">
        +1 frame
      </button>
      <label
        >Speed
        <select v-model="speed">
          <option v-for="value in SPEEDS" :key="value" :value="value">
            {{ value }}×
          </option>
        </select></label
      >
      <button
        type="button"
        :aria-pressed="isLooping"
        @click="isLooping = !isLooping"
      >
        Loop {{ isLooping ? "on" : "off" }}
      </button>
      <button
        type="button"
        :aria-pressed="!isMuted"
        @click="isMuted = !isMuted"
      >
        {{ isMuted ? "Turn sound on" : "Mute" }}
      </button>
      <button type="button" @click="emit('fullscreen')">Fullscreen</button>
      <output
        >{{ clock }}
        <small
          >frame {{ frame }} of {{ length }}, {{ place.scene.title }}
          {{ place.frame }}</small
        ></output
      >
    </div>
    <div class="row">
      <label
        >Film
        <select
          :value="cut.id"
          @change="choose(($event.target as HTMLSelectElement).value)"
        >
          <option v-for="item in CUTS" :key="item.id" :value="item.id">
            {{ item.title }}
          </option>
        </select></label
      >
      <label
        >Format
        <select v-model="format">
          <option value="wide">16:9</option>
          <option value="tall">9:16</option>
          <option value="square">1:1</option>
        </select></label
      >
      <label
        >Preview
        <select v-model="quality">
          <option v-for="item in QUALITIES" :key="item.id" :value="item.id">
            {{ item.name }}
          </option>
        </select></label
      >
      <label v-for="bus in BUSES" :key="bus"
        >{{ NAMES[bus] }}
        <input
          v-model.number="volumes[bus]"
          type="range"
          min="0"
          max="1"
          step="0.05"
      /></label>
      <button type="button" @click="emit('picture')">Save this frame</button>
      <button type="button" :title="command" @click="copy">
        {{ isCopied ? "Copied" : "Copy export command" }}
      </button>
      <small v-if="isPlaying">{{ measured }} pictures a second here</small>
    </div>
  </div>
</template>

<style scoped>
.controls {
  display: grid;
  gap: 8px;
}
.row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
button,
select {
  min-height: 36px;
  padding: 0 12px;
  border: 1px solid #7d3345;
  border-radius: 6px;
  background: #270811;
  color: #fbeee3;
  font:
    600 17px "Saira Condensed",
    sans-serif;
  cursor: pointer;
}
button.is-main {
  min-width: 84px;
  border-color: #6fe3dc;
  background: #6fe3dc;
  color: #270811;
}
button:focus-visible,
select:focus-visible,
input:focus-visible {
  outline: 2px solid #fbeee3;
  outline-offset: 2px;
}
label {
  display: flex;
  gap: 6px;
  align-items: center;
  color: #e3bcb5;
}
input {
  width: 90px;
  accent-color: #6fe3dc;
}
output {
  margin-left: auto;
  font-size: 20px;
  font-variant-numeric: tabular-nums;
}
small {
  color: #e3bcb5;
  font-size: 15px;
}
</style>
