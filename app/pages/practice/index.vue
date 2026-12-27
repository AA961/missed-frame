<script setup lang="ts">
import { useDeepLink } from "@/composables/useDeepLink";
import { useTrainingShell } from "@/composables/useTrainingShell";
import PracticePage from "@/views/PracticePage.vue";

definePageMeta({ layout: "training", needsTrainer: true });
useHead({ title: "Practice | Missed Frame" });
useDeepLink();
const shell = useTrainingShell();
</script>

<template><PracticePage v-if="shell.isReady" /></template>
