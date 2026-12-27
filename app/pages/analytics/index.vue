<script setup lang="ts">
import { useTrainingShell } from "@/composables/useTrainingShell";
import ProgressPage from "@/views/ProgressPage.vue";

definePageMeta({ layout: "training", needsTrainer: true });
useHead({ title: "Analytics | Tekken Execution Lab" });
const shell = useTrainingShell();
</script>

<template><ProgressPage v-if="shell.isReady" /></template>
