<script setup lang="ts">
import NavBar from "@/components/shell/NavBar.vue";
</script>

<template>
  <div>
    <div class="top"><NavBar /></div>
    <slot />
    <SiteFooter />
  </div>
</template>

<style scoped>
.top {
  position: sticky;
  top: 0;
  z-index: 5;
}
</style>
