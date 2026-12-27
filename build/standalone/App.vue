<script setup lang="ts">
import { RouterView } from "vue-router";
import { useTrainingShell } from "@/composables/useTrainingShell";
import TrainingFrame from "@/components/shell/TrainingFrame.vue";
import TrainingRuntime from "@/components/shell/TrainingRuntime.vue";

const shell = useTrainingShell();
</script>

<template>
  <TrainingRuntime />
  <TrainingFrame><RouterView v-if="shell.isReady" /></TrainingFrame>
</template>
