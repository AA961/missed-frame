<script setup lang="ts">
import { useTrainingShell } from "@/composables/useTrainingShell";
import ReplaysPage from "@/views/ReplaysPage.vue";

definePageMeta({ layout: "training", needsTrainer: true });
useHead({ title: "Replays | Missed Frame" });
const shell = useTrainingShell();
</script>

<template><ReplaysPage v-if="shell.isReady" /></template>
