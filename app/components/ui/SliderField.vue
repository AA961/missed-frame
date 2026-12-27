<script setup lang="ts">
const {
  label,
  min,
  max,
  step = 1,
  format = String,
} = defineProps<{
  label: string;
  min: number;
  max: number;
  step?: number;
  format?: (value: number) => string;
}>();
const value = defineModel<number>({ required: true });
</script>

<template>
  <label class="slider">
    <span class="head"
      ><span>{{ label }}</span
      ><output class="num">{{ format(value) }}</output></span
    >
    <input
      v-model.number="value"
      type="range"
      :min="min"
      :max="max"
      :step="step"
    />
  </label>
</template>

<style scoped>
.slider {
  display: grid;
  gap: 2px;
  min-width: 0;
}
.head {
  display: flex;
  justify-content: space-between;
  gap: 12px;
}
output {
  color: var(--muted);
}
</style>
