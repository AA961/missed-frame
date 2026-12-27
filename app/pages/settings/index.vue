<script setup lang="ts">
import { useTrainingShell } from "@/composables/useTrainingShell";
import SettingsPage from "@/views/SettingsPage.vue";

definePageMeta({ layout: "training", needsTrainer: true });
useHead({ title: "Settings | Missed Frame" });
const shell = useTrainingShell();
</script>

<template><SettingsPage v-if="shell.isReady" /></template>
