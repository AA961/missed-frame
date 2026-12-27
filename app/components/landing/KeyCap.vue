<script setup lang="ts">
/** One drawn key. What it means is written in words next to it or in `name`. */
const {
  text,
  tone = "plain",
  name,
  isActive = false,
} = defineProps<{
  text: string;
  /** direction is a diagonal that matters, strike an attack, wrong a mistake, quiet neutral. */
  tone?: "plain" | "quiet" | "direction" | "strike" | "wrong";
  name?: string;
  isActive?: boolean;
}>();
const ARROW_TURN: Record<string, number> = {
  "→": 0,
  "↘": 45,
  "↓": 90,
  "↙": 135,
  "←": 180,
  "↖": 225,
  "↑": 270,
  "↗": 315,
};
</script>

<template>
  <span class="cap" :class="[tone, { 'is-active': isActive }]">
    <svg
      v-if="text in ARROW_TURN"
      viewBox="0 0 20 20"
      aria-hidden="true"
      :style="{ transform: `rotate(${ARROW_TURN[text]}deg)` }"
    >
      <path d="M3 10h13M11 5.2 16 10l-5 4.8" />
    </svg>
    <b v-else aria-hidden="true">{{ text }}</b>
    <span class="sr-only">{{ name ?? text }}</span>
  </span>
</template>

<style scoped lang="scss">
.cap {
  --edge: var(--line-strong);
  --face: var(--surface);
  position: relative;
  display: inline-grid;
  place-items: center;
  flex: none;
  min-width: var(--cap, 40px);
  height: var(--cap, 40px);
  padding: 0 6px;
  border: 2px solid var(--edge);
  border-bottom-width: 4px;
  border-radius: var(--radius);
  background: var(--face);
  color: var(--text);
  font: 700 calc(var(--cap, 40px) * 0.46) / 1 var(--body);
}
b {
  font-weight: 700;
  white-space: nowrap;
}
svg {
  width: calc(var(--cap, 40px) * 0.5);
  height: auto;
  path {
    fill: none;
    stroke: currentColor;
    stroke-width: 2.4;
    stroke-linecap: square;
  }
}
.quiet {
  color: var(--muted);
}
.direction {
  --edge: var(--mint);
  color: var(--mint);
}
.strike {
  --edge: var(--amber);
  color: var(--amber);
}
.wrong {
  --edge: var(--coral);
  color: var(--coral);
}
.is-active {
  --edge: var(--mint);
  --face: var(--mint);
  color: var(--on-accent);
  &.strike {
    --edge: var(--amber);
    --face: var(--amber);
  }
}
</style>
