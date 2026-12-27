<script setup lang="ts">
import { useStageView } from "@/composables/useStageView";
import { PRACTICE_VIEW_NAMES, PRACTICE_VIEWS } from "@/stores/displaySettings";

const { view } = useStageView();
</script>

<template>
  <select
    v-model="view"
    class="field"
    aria-label="Show"
    title="What the stage shows"
  >
    <option v-for="id in PRACTICE_VIEWS" :key="id" :value="id">
      {{ PRACTICE_VIEW_NAMES[id] }}
    </option>
  </select>
</template>

<style scoped>
.field {
  width: 180px;
}
</style>
