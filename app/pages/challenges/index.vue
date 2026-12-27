<script setup lang="ts">
import { useTrainingShell } from "@/composables/useTrainingShell";
import TrainPage from "@/views/TrainPage.vue";

definePageMeta({ layout: "training", needsTrainer: true });
useHead({ title: "Challenges | Missed Frame" });
const shell = useTrainingShell();
</script>

<template><TrainPage v-if="shell.isReady" /></template>
