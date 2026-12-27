<script setup lang="ts">
const { label, hint } = defineProps<{ label: string; hint?: string }>();
const isOn = defineModel<boolean>({ required: true });
</script>

<template>
  <label class="toggle">
    <input v-model="isOn" type="checkbox" role="switch" class="sr-only" />
    <span class="track" aria-hidden="true"><span class="thumb" /></span>
    <span class="words">
      <span>{{ label }}</span>
      <small v-if="hint" class="muted">{{ hint }}</small>
    </span>
  </label>
</template>

<style scoped lang="scss">
.toggle {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  cursor: pointer;
  min-height: 30px;
  padding: 3px 0;
}
.track {
  flex: none;
  width: 38px;
  height: 22px;
  margin-top: 1px;
  padding: 3px;
  border-radius: 11px;
  background: var(--raised);
  box-shadow: inset 0 0 0 1px var(--line-strong);
  transition: background-color 120ms;
}
.thumb {
  display: block;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--muted);
  transition:
    translate 120ms,
    background-color 120ms;
}
input:checked + .track {
  background: var(--accent);
  box-shadow: none;
  .thumb {
    translate: 16px 0;
    background: var(--on-accent);
  }
}
input:focus-visible + .track {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.words {
  display: grid;
  line-height: 1.4;
  small {
    font-size: 14px;
  }
}
</style>
