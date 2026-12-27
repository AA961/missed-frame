<script setup lang="ts">
import type { Component } from "vue";
import { usePublicPage } from "@/composables/usePublicPage";
import { useTrainingShell } from "@/composables/useTrainingShell";
import { TECHNIQUES } from "@/techniques/library";

definePageMeta({ layout: "training", needsTrainer: true });
usePublicPage({
  title:
    "Tekken 8 technique library: movement, Korean backdash, electrics | Tekken Execution Lab",
  description: `${TECHNIQUES.length} Tekken 8 inputs to learn and practise, from forward dash and Korean backdash to wavedash and Perfect Electric. Inputs, frame targets and common mistakes for each.`,
  trail: [
    { name: "Start", path: "/" },
    { name: "Techniques", path: "/techniques" },
  ],
});

/** The library with your own drills and numbers takes the place of the plain list once the trainer runs. */
const loadLibrary = async (): Promise<Component> =>
  markRaw((await import("@/views/TechniquesPage.vue")).default as Component);
const shell = useTrainingShell();
const library = shallowRef<Component>();
if (shell.isReady) library.value = await loadLibrary();
watch(
  () => shell.isReady,
  async (isReady) => {
    if (isReady && !library.value) library.value = await loadLibrary();
  },
  { immediate: true },
);
</script>

<template>
  <component :is="library" v-if="library" /><TechniqueCatalogue v-else />
</template>
