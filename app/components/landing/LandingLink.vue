<script setup lang="ts">
/** The two kinds of links that lead on: a filled button with a cut corner, and a line of text with an arrow. */
const { to, kind = "text" } = defineProps<{
  to: string;
  kind?: "button" | "text";
}>();
</script>

<template>
  <NuxtLink :to="to" no-prefetch class="link" :class="kind">
    <span><slot /></span>
    <svg
      v-if="kind === 'button'"
      width="16"
      height="16"
      viewBox="0 0 16 16"
      aria-hidden="true"
    >
      <path d="M2.5 13.5 13 3M5.6 2.8h7.6v7.6" />
    </svg>
    <svg v-else width="22" height="12" viewBox="0 0 22 12" aria-hidden="true">
      <path d="M0 6h20M15.5 1.5 20 6l-4.5 4.5" />
    </svg>
  </NuxtLink>
</template>

<style scoped lang="scss">
svg {
  flex: none;
  path {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.6;
  }
}
.link {
  display: inline-flex;
  align-items: center;
  text-decoration: none;
  white-space: nowrap;
}
.button {
  gap: 22px;
  min-height: var(--button, 54px);
  padding: 0 25px;
  background: var(--mint);
  color: var(--on-accent);
  font: 600 17px/1 var(--body);
  border-radius: var(--radius);
  transition: background-color 120ms;
  &:hover {
    background: #9af0ea;
  }
  &:focus-visible {
    outline: 3px solid var(--on-accent);
    outline-offset: -6px;
  }
}
.text {
  gap: 16px;
  min-height: 32px;
  color: var(--mint);
  font: 600 17px/1.2 var(--body);
  &:hover span {
    text-decoration: underline;
    text-underline-offset: 5px;
  }
}
@media (max-width: 760px) {
  .button {
    gap: 14px;
    padding: 0 16px;
    font-size: 16px;
  }
}
</style>
