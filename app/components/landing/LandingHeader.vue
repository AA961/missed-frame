<script setup lang="ts">
import { ref } from "vue";
import BrandMark from "./BrandMark.vue";
import LandingLink from "./LandingLink.vue";

const LINKS = [
  { name: "Techniques", to: "/techniques" },
  { name: "Controller Lab", to: "/controller-lab" },
  { name: "How it works", to: "#how-it-works" },
  { name: "FAQ", to: "#faq" },
];
const isOpen = ref(false);
</script>

<template>
  <header class="bar wrap" @keydown.escape="isOpen = false">
    <NuxtLink to="/" class="brand" aria-label="Tekken Execution Lab, start page"
      ><BrandMark
    /></NuxtLink>
    <button
      type="button"
      class="menu"
      :aria-expanded="isOpen"
      aria-controls="menu"
      aria-label="Menu"
      @click="isOpen = !isOpen"
    >
      <svg width="20" height="18" viewBox="0 0 20 18" aria-hidden="true">
        <path :d="isOpen ? 'M3 2l14 14M17 2 3 16' : 'M1 2h18M1 9h18M1 16h18'" />
      </svg>
    </button>
    <nav id="menu" aria-label="Main" :class="{ 'is-open': isOpen }">
      <NuxtLink
        v-for="link in LINKS"
        :key="link.to"
        :to="link.to"
        no-prefetch
        @click="isOpen = false"
        >{{ link.name }}</NuxtLink
      >
    </nav>
    <LandingLink to="/practice" kind="button" class="start"
      >Start practising</LandingLink
    >
  </header>
</template>

<style scoped lang="scss">
.bar {
  position: sticky;
  top: 0;
  z-index: 10;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
  height: 80px;
  border-bottom: 1px solid var(--line);
  background: color-mix(in srgb, var(--ink) 96%, transparent);
}
.brand {
  text-decoration: none;
}
nav {
  display: flex;
  gap: clamp(20px, 3vw, 44px);
  a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    color: var(--ivory);
    font: 500 16px/1 var(--body);
    text-decoration: none;
    white-space: nowrap;
    &:hover {
      color: var(--mint);
    }
  }
}
.start {
  --button: 42px;
  font-size: 16px;
  padding: 0 20px;
}
.menu {
  display: none;
  width: 44px;
  height: 44px;
  margin-right: -12px;
  place-items: center;
  path {
    fill: none;
    stroke: var(--ivory);
    stroke-width: 1.8;
  }
}
@media (max-width: 1080px) {
  .bar {
    height: 60px;
  }
  .menu {
    display: grid;
    order: 3;
  }
  .start {
    --button: 36px;
    font-size: 15px;
    gap: 12px;
    margin-left: auto;
  }
  nav {
    position: absolute;
    inset: 100% 0 auto;
    display: none;
    flex-direction: column;
    gap: 0;
    padding: 8px var(--side) 16px;
    border-bottom: 1px solid var(--line);
    background: var(--ink);
    &.is-open {
      display: flex;
    }
    a {
      min-height: 48px;
      font-size: 18px;
    }
  }
}
@media (max-width: 760px) {
  .bar .start {
    display: none;
  }
}
</style>
