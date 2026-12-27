<script setup lang="ts">
import { defineAsyncComponent, useTemplateRef, watch } from "vue";
import { useRoute } from "vue-router";
import { useTrainingShell } from "@/composables/useTrainingShell";
import NavBar from "./NavBar.vue";

/** The full-height frame around the trainer pages. Shared by Nuxt and the single HTML file. */
const NavTools = defineAsyncComponent({
  loader: () => import("./NavTools.vue"),
  suspensible: false,
});
const shell = useTrainingShell();
const route = useRoute();
const view = useTemplateRef<HTMLElement>("view");
watch(
  () => route.path,
  () => view.value?.scrollTo(0, 0),
  { flush: "post" },
);
</script>

<template>
  <div class="app">
    <NavBar v-if="shell.hasNav"><NavTools v-if="shell.isReady" /></NavBar>
    <div ref="view" class="view"><slot /></div>
  </div>
</template>

<style scoped>
.app {
  height: 100dvh;
  display: flex;
  flex-direction: column;
}
.view {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}
</style>
