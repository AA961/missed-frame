<script setup lang="ts">
const PATHS = {
  play: "M7 4.5v15l12-7.5z",
  pause: "M7 5h3.5v14H7zM13.5 5H17v14h-3.5z",
  stop: "M6 6h12v12H6z",
  restart: "M12 5a7 7 0 1 1-6.6 4.7M5 4v6h6",
  prev: "M17 5v14L8 12zM6 5v14",
  next: "M7 5v14l9-7zM18 5v14",
  prevFrame: "M15 6l-6 6 6 6",
  nextFrame: "M9 6l6 6-6 6",
  loop: "M4 11a5 5 0 0 1 5-5h10l-3-3M20 13a5 5 0 0 1-5 5H5l3 3",
  star: "M12 4l2.5 5.2 5.7.8-4.1 4 1 5.7L12 17l-5.1 2.7 1-5.7-4.1-4 5.7-.8z",
  close: "M6 6l12 12M18 6L6 18",
  swap: "M4 8h14l-3-3M20 16H6l3 3",
  swapViews:
    "M3 4.5h18v15H3zM12.5 12.5H21v7h-8.5zM6 11V7.5h3.5M6.3 7.8l3.4 3.4",
  sliders: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4",
  check: "M5 12.5l4.5 4.5L19 7",
  cross: "M7 7l10 10M17 7L7 17",
  down: "M12 5v13M6 12.5l6 6 6-6",
  up: "M12 19V6M6 11.5l6-6 6 6",
  full: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
  split: "M4 5h16v14H4zM12 5v14",
  plus: "M12 5v14M5 12h14",
} as const;
export type IconName = keyof typeof PATHS;

const { name, size = 18 } = defineProps<{ name: IconName; size?: number }>();
const isSolid = (icon: IconName): boolean =>
  icon === "play" || icon === "pause" || icon === "stop";
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    aria-hidden="true"
    :fill="isSolid(name) ? 'currentColor' : 'none'"
    :stroke="isSolid(name) ? 'none' : 'currentColor'"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <path :d="PATHS[name]" />
  </svg>
</template>

<style scoped>
svg {
  flex: none;
}
</style>
