<script setup lang="ts">
import { computed } from "vue";
import {
  DETAILS,
  QUALITIES,
  QUALITY_NAMES,
  QUALITY_NOTES,
  SHADOWS,
  defaultGraphics,
  type Detail,
  type Shadows,
  type StatsView,
} from "@/render/graphics";
import { useSettings } from "@/stores/settings";
import SegmentedControl from "@/components/ui/SegmentedControl.vue";
import ToggleSwitch from "@/components/ui/ToggleSwitch.vue";

/** Presets first, then every single choice. None of it changes how inputs are read or judged. */
const { state } = useSettings();
const graphics = computed(() => state.arena.graphics);
const qualities = QUALITIES.map((value) => ({
  value,
  name: QUALITY_NAMES[value],
}));
const DETAIL_NAMES: Record<Detail, string> = {
  auto: "Follow the preset",
  high: "High",
  medium: "Medium",
  low: "Low",
};
const SHADOW_NAMES: Record<Shadows, string> = {
  auto: "Follow the preset",
  real: "Real shadows",
  soft: "Soft spot",
  off: "Off",
};
const STATS: { value: StatsView; name: string }[] = [
  { value: "off", name: "Off" },
  { value: "fps", name: "FPS" },
  { value: "time", name: "FPS and time" },
  { value: "full", name: "Everything" },
];
const SCALES = [1, 0.85, 0.7, 0.5];
const RATIOS = [2, 1.5, 1.25, 1, 0.75];
const percent = (value: number): string => `${Math.round(value * 100)}%`;
const reset = (): void =>
  void Object.assign(state.arena.graphics, defaultGraphics(), {
    stats: graphics.value.stats,
  });
</script>

<template>
  <section class="graphics" aria-label="Graphics">
    <SegmentedControl
      v-model="state.arena.quality"
      label="Graphics quality"
      :options="qualities"
    />
    <p class="muted">{{ QUALITY_NOTES[state.arena.quality] }}</p>
    <ToggleSwitch
      v-model="graphics.isLowPower"
      label="Save power"
      hint="Draws 30 pictures a second. Inputs are still judged 60 times a second."
    />
    <span>Show speed on the screen</span>
    <SegmentedControl
      v-model="graphics.stats"
      label="Show speed on the screen"
      :options="STATS"
    />
    <details>
      <summary>Single choices</summary>
      <label class="line"
        >Sharpness of the 3D fighter
        <select v-model.number="graphics.renderScale" class="field">
          <option :value="0">Follow the preset</option>
          <option v-for="value in SCALES" :key="value" :value="value">
            {{ percent(value) }}
          </option>
        </select></label
      >
      <label class="line"
        >Pixels for each screen pixel
        <select v-model.number="graphics.pixelRatio" class="field">
          <option :value="0">Follow the preset</option>
          <option v-for="value in RATIOS" :key="value" :value="value">
            at most {{ value }}
          </option>
        </select></label
      >
      <label class="line"
        >Hand detail
        <select v-model="state.lab.graphics.handDetail" class="field">
          <option v-for="id in DETAILS" :key="id" :value="id">
            {{ DETAIL_NAMES[id] }}
          </option>
        </select></label
      >
      <label class="line"
        >Stage detail
        <select v-model="graphics.scenery" class="field">
          <option v-for="id in DETAILS" :key="id" :value="id">
            {{ DETAIL_NAMES[id] }}
          </option>
        </select></label
      >
      <label class="line"
        >Shadows of the 3D fighter
        <select v-model="graphics.shadows" class="field">
          <option v-for="id in SHADOWS" :key="id" :value="id">
            {{ SHADOW_NAMES[id] }}
          </option>
        </select></label
      >
      <ToggleSwitch
        v-model="state.arena.hasParticles"
        label="Dust, petals, snow and sparks"
      />
      <button type="button" class="btn is-small" @click="reset">
        Follow the preset everywhere
      </button>
    </details>
  </section>
</template>

<style scoped lang="scss">
.graphics {
  display: grid;
  gap: 10px;
  justify-items: start;
  min-width: 0;
}
details {
  width: 100%;
  summary {
    cursor: pointer;
    font: 600 17px/1.8 var(--condensed);
  }
  &[open] {
    display: grid;
    gap: 7px;
  }
}
.line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 6px;
  .field {
    max-width: 180px;
  }
}
</style>
