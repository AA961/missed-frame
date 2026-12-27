<script setup lang="ts">
import { SPLIT_LEAST, SPLIT_MOST } from "@/stores/displaySettings";

/** The line between the fighter and the hands. It moves with the mouse, a finger or the arrow keys. */
const split = defineModel<number>({ required: true });
const STEP = 0.05;
const move = (next: number): void =>
  void (split.value = Math.min(SPLIT_MOST, Math.max(SPLIT_LEAST, next)));
const onMove = (event: PointerEvent): void => {
  const handle = event.currentTarget as HTMLElement;
  if (!handle.hasPointerCapture(event.pointerId)) return;
  const box = handle.parentElement!.getBoundingClientRect();
  move((event.clientX - box.left) / box.width);
};
const onKey = (event: KeyboardEvent): void => {
  const step = { ArrowLeft: -STEP, ArrowRight: STEP }[event.key];
  if (!step && event.key !== "Home") return;
  // These keys move the fighter everywhere else on the page.
  event.preventDefault();
  event.stopPropagation();
  move(step ? split.value + step : 0.6);
};
</script>

<template>
  <div
    class="handle"
    role="separator"
    tabindex="0"
    aria-orientation="vertical"
    aria-label="Room for the fighter"
    :aria-valuenow="Math.round(split * 100)"
    :aria-valuemin="SPLIT_LEAST * 100"
    :aria-valuemax="SPLIT_MOST * 100"
    title="Drag to resize. Double click for the usual size."
    @pointerdown="
      ($event.currentTarget as HTMLElement).setPointerCapture($event.pointerId)
    "
    @pointermove="onMove"
    @keydown="onKey"
    @dblclick="move(0.6)"
  />
</template>

<style scoped>
.handle {
  position: relative;
  flex: none;
  width: 9px;
  margin: 0 -3px;
  z-index: 2;
  cursor: col-resize;
  touch-action: none;
  background: linear-gradient(var(--line-strong), var(--line-strong)) center /
    2px 100% no-repeat;
}
.handle::after {
  content: "";
  position: absolute;
  inset: calc(50% - 18px) 2px;
  border-radius: 3px;
  background: var(--line-strong);
}
.handle:hover::after,
.handle:focus-visible::after {
  background: var(--accent);
}
</style>
