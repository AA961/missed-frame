<script setup lang="ts">
import { useTraining } from "@/stores/training";
import TechniqueNumbers from "./TechniqueNumbers.vue";

/** The same numbers on a public guide. Loaded in the browser, after the page itself. */
defineProps<{ techniqueId: string }>();
const training = useTraining();
void training.load();
</script>

<template>
  <TechniqueNumbers v-if="training.isLoaded" :technique-id="techniqueId" />
  <p v-else class="muted">Reading this browser's history.</p>
</template>
