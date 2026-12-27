<script setup lang="ts" generic="T extends string | number">
const { label, options } = defineProps<{
  label: string;
  options: readonly { value: T; name: string }[];
}>();
const value = defineModel<T>({ required: true });
</script>

<template>
  <div class="segments" role="radiogroup" :aria-label="label">
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      role="radio"
      :aria-checked="option.value === value"
      @click="value = option.value"
    >
      {{ option.name }}
    </button>
  </div>
</template>

<style scoped lang="scss">
.segments {
  display: inline-flex;
  max-width: 100%;
  overflow-x: auto;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius);
  scrollbar-width: none;
}
button {
  min-height: 34px;
  padding: 0 12px;
  border: 0;
  border-left: 1px solid var(--line);
  background: transparent;
  font: 600 15px/1 var(--condensed);
  white-space: nowrap;
  &:first-child {
    border-left: 0;
  }
  &:hover {
    background: var(--raised);
  }
  &[aria-checked="true"] {
    background: var(--accent);
    color: var(--on-accent);
  }
  &:focus-visible {
    outline-offset: -2px;
  }
}
</style>
