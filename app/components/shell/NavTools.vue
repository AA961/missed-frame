<script setup lang="ts">
import { computed } from "vue";
import { isFullscreen } from "@/composables/useFullscreen";
import { useTrainer } from "@/composables/useTrainer";
import { LAYOUTS, useSettings } from "@/stores/settings";
import { useTraining } from "@/stores/training";
import { LAYOUT_NAMES } from "@/utilities/names";
import AppIcon from "@/components/ui/AppIcon.vue";

/** The part of the menu that belongs to the player: practice time, layout and full screen. */
const trainer = useTrainer();
const training = useTraining();
const { state } = useSettings();
const today = computed(() => {
  const minutes = Math.floor(training.today / 60);
  return minutes > 0 ? `${minutes} min today` : "";
});
</script>

<template>
  <span class="label today">{{ today }}</span>
  <select v-model="state.layout" class="field" aria-label="Layout">
    <option v-for="id in LAYOUTS" :key="id" :value="id">
      {{ LAYOUT_NAMES[id] }}
    </option>
  </select>
  <button
    type="button"
    class="btn is-small is-icon is-quiet full"
    :title="isFullscreen ? 'Leave full screen (F)' : 'Full screen (F)'"
    :aria-label="isFullscreen ? 'Leave full screen' : 'Full screen'"
    @click="trainer.switchFullscreen()"
  >
    <AppIcon name="full" />
  </button>
</template>

<style scoped>
.today {
  margin-left: auto;
  white-space: nowrap;
}
.field {
  min-height: 30px;
}
@media (max-width: 860px) {
  .today,
  .full {
    display: none;
  }
}
@media (max-width: 480px) {
  .field {
    display: none;
  }
}
</style>
