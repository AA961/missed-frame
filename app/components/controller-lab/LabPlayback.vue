<script setup lang="ts">
import AppIcon from "@/components/ui/AppIcon.vue";
import { LAB_RATES } from "@/engine/execution/player";

/** Play, step and speed. Used for demos and for replays, so both feel the same. */
const { isPlaying, position, total, freezeLabel } = defineProps<{
  isPlaying: boolean;
  position: number;
  total: number;
  freezeLabel?: string;
}>();
const rate = defineModel<number>("rate", { required: true });
const isLooping = defineModel<boolean>("loop");
const hasFreeze = defineModel<boolean>("freeze");
const emit = defineEmits<{
  toggle: [];
  restart: [];
  frame: [direction: 1 | -1];
  input: [direction: 1 | -1];
}>();
const nameOfRate = (value: number): string => `${value}×`;
</script>

<template>
  <div class="playback" role="group" aria-label="Playback">
    <button
      type="button"
      class="btn is-small is-icon is-quiet"
      title="From the start"
      aria-label="From the start"
      @click="emit('restart')"
    >
      <AppIcon name="restart" />
    </button>
    <button
      type="button"
      class="btn is-small is-icon is-quiet"
      title="Previous input (←)"
      aria-label="Previous input"
      @click="emit('input', -1)"
    >
      <AppIcon name="prev" />
    </button>
    <button
      type="button"
      class="btn is-small is-icon is-quiet"
      title="One frame back (Shift + ←)"
      aria-label="One frame back"
      @click="emit('frame', -1)"
    >
      <AppIcon name="prevFrame" />
    </button>
    <button
      type="button"
      class="btn is-small is-primary main"
      :aria-label="isPlaying ? 'Pause' : 'Play'"
      @click="emit('toggle')"
    >
      <AppIcon :name="isPlaying ? 'pause' : 'play'" />{{
        isPlaying ? "Pause" : "Play"
      }}
    </button>
    <button
      type="button"
      class="btn is-small is-icon is-quiet"
      title="One frame on (Shift + →)"
      aria-label="One frame on"
      @click="emit('frame', 1)"
    >
      <AppIcon name="nextFrame" />
    </button>
    <button
      type="button"
      class="btn is-small is-icon is-quiet"
      title="Next input (→)"
      aria-label="Next input"
      @click="emit('input', 1)"
    >
      <AppIcon name="next" />
    </button>
    <button
      v-if="isLooping !== undefined"
      type="button"
      class="btn is-small is-icon is-quiet"
      :class="{ 'is-on': isLooping }"
      title="Loop"
      aria-label="Loop"
      :aria-pressed="isLooping"
      @click="isLooping = !isLooping"
    >
      <AppIcon name="loop" />
    </button>
    <span class="num count"
      >Frame {{ position }} <span class="muted">of {{ total }}</span></span
    >
    <button
      v-if="freezeLabel"
      type="button"
      class="btn is-small"
      :class="{ 'is-on': hasFreeze }"
      :aria-pressed="hasFreeze"
      @click="hasFreeze = !hasFreeze"
    >
      {{ freezeLabel }}
    </button>
    <slot />
    <div class="rates" role="radiogroup" aria-label="Speed">
      <button
        v-for="value in LAB_RATES"
        :key="value"
        type="button"
        role="radio"
        :aria-checked="rate === value"
        @click="rate = value"
      >
        {{ nameOfRate(value) }}
      </button>
    </div>
  </div>
</template>

<style scoped lang="scss">
.playback {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  padding: 5px 12px;
  background: var(--surface);
  border-top: 1px solid var(--line);
}
.main {
  min-width: 92px;
  margin: 0 4px;
}
.count {
  margin: 0 10px;
  font: 600 16px/1 var(--condensed);
  min-width: 116px;
}
.rates {
  display: flex;
  margin-left: auto;
  overflow-x: auto;
  scrollbar-width: none;
}
.rates button {
  min-height: 30px;
  padding: 0 9px;
  border: 0;
  border-bottom: 2px solid transparent;
  background: none;
  color: var(--muted);
  font: 600 15px/1 var(--condensed);
  &:hover {
    color: var(--text);
  }
  &[aria-checked="true"] {
    color: var(--text);
    border-bottom-color: var(--accent);
  }
}
@media (max-width: 720px) {
  .rates {
    margin-left: 0;
    width: 100%;
    justify-content: space-between;
  }
  .count {
    min-width: 0;
  }
}
</style>
