<script setup lang="ts">
import { useDeepLink } from "@/composables/useDeepLink";
import { useTrainingShell } from "@/composables/useTrainingShell";
import LabPage from "@/views/LabPage.vue";

definePageMeta({ layout: "training", needsTrainer: true });
useHead({ title: "Controller Lab | Missed Frame" });
useDeepLink();
const shell = useTrainingShell();
</script>

<template><LabPage v-if="shell.isReady" /></template>
