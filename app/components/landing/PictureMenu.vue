<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from "vue";
import { useLanding } from "@/landing/landing";
import { QUALITY_CHOICES, QUALITY_NAMES } from "@/landing/quality";

/** Stops all movement on the page, and sets how the pictures are drawn. */
const { isStill, quality, isLowPower } = useLanding();
const isOpen = ref(false);
const box = useTemplateRef<HTMLElement>("box");
const NOTES = {
  auto: "Starts sharp and lowers the picture when it falls behind.",
  quality: "Full sharpness and detail, whatever it costs.",
  performance: "Fewer pixels and simpler figures.",
} as const;

const onDown = (event: PointerEvent): void => {
  if (isOpen.value && !box.value?.contains(event.target as Node))
    isOpen.value = false;
};
onMounted(() => window.addEventListener("pointerdown", onDown));
onBeforeUnmount(() => window.removeEventListener("pointerdown", onDown));
</script>

<template>
  <div ref="box" class="box" @keydown.escape="isOpen = false">
    <button
      type="button"
      class="icon"
      :aria-pressed="isStill"
      aria-label="Pause all movement on this page"
      :title="isStill ? 'Movement is paused' : 'Pause all movement'"
      @click="isStill = !isStill"
    >
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <path
          :d="isStill ? 'M4 2v12l10-6z' : 'M3.500 2h3v12h-3zM9.500 2h3v12h-3z'"
        />
      </svg>
    </button>
    <button
      type="button"
      class="icon"
      :aria-expanded="isOpen"
      aria-controls="picture-menu"
      aria-label="Picture quality"
      title="Picture quality"
      @click="isOpen = !isOpen"
    >
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
        <path
          d="M1 4h8v1.700H1zM13 4h4v1.700h-4zM9 2h4v5.700H9zM1 12.300h3V14H1zM8 12.300h9V14H8zM4 10.300h4V16H4z"
        />
      </svg>
    </button>
    <div v-show="isOpen" id="picture-menu" class="menu">
      <fieldset>
        <legend>Picture quality</legend>
        <label v-for="id in QUALITY_CHOICES" :key="id"
          ><input
            v-model="quality"
            type="radio"
            name="quality"
            :value="id"
          /><span
            ><b>{{ QUALITY_NAMES[id] }}</b
            ><small>{{ NOTES[id] }}</small></span
          ></label
        >
      </fieldset>
      <label
        ><input v-model="isLowPower" type="checkbox" /><span
          ><b>30 pictures a second</b><small>Saves power.</small></span
        ></label
      >
      <p>Inputs are always read and judged at 60 frames a second.</p>
    </div>
  </div>
</template>

<style scoped lang="scss">
.box {
  position: relative;
  display: flex;
  gap: 4px;
}
.icon {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  path {
    fill: currentColor;
  }
  &:hover,
  &[aria-expanded="true"],
  &[aria-pressed="true"] {
    color: var(--mint);
  }
}
.menu {
  position: absolute;
  right: 0;
  bottom: calc(100% + 8px);
  z-index: 4;
  display: grid;
  gap: 12px;
  width: min(300px, 86vw);
  padding: 16px 18px;
  border: 1px solid var(--line-strong);
  background: var(--surface);
  font-size: 15px;
  line-height: 1.35;
}
fieldset {
  display: grid;
  gap: 10px;
  margin: 0;
  padding: 0;
  border: 0;
}
legend {
  padding: 0 0 8px;
  color: var(--muted);
  font: 600 15px/1 var(--condensed);
}
label {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  cursor: pointer;
}
input {
  flex: none;
  width: 16px;
  height: 16px;
  margin: 2px 0 0;
  accent-color: var(--mint);
}
span {
  display: grid;
}
small,
p {
  color: var(--muted);
  font-size: 13px;
  line-height: 1.4;
}
</style>
