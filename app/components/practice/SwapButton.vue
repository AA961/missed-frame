<script setup lang="ts">
import { computed } from "vue";
import { useStageView } from "@/composables/useStageView";
import { PRACTICE_VIEW_NAMES } from "@/stores/displaySettings";
import AppIcon from "@/components/ui/AppIcon.vue";

/** Hands in a corner, then the two side by side, then the fighter in a corner, and around again. */
const { next, goOn } = useStageView();
const name = computed(
  () => next.value && `Next view: ${PRACTICE_VIEW_NAMES[next.value]}`,
);
</script>

<template>
  <button
    v-if="name"
    type="button"
    class="btn is-icon"
    :aria-label="name"
    :title="name"
    @click="goOn()"
  >
    <AppIcon name="swapViews" :size="20" />
  </button>
</template>
