<script setup lang="ts">
import { usePublicPage } from "@/composables/usePublicPage";
import MechanicsPage from "@/views/MechanicsPage.vue";

definePageMeta({ layout: "training" });
usePublicPage({
  title: "Tekken 8 execution mechanics and frame values | Tekken Execution Lab",
  description:
    "The frame values this Tekken 8 trainer uses for backdash cancels, wavedashes and electrics, with their sources, how sure they are, and what a browser cannot measure.",
  trail: [
    { name: "Start", path: "/" },
    { name: "Mechanics and limits", path: "/mechanics" },
  ],
});
</script>

<template><MechanicsPage /></template>
