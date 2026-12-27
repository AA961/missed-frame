<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, useTemplateRef } from "vue";
import { useFrame } from "@/composables/useFrame";
import {
  drawTimeline,
  rowCount,
  timelineView,
  type TimelineInput,
} from "@/render/lab/timelinePainter";

/** Finger lanes and frame ruler in one. Click or drag to go to a frame. */
const { data, time } = defineProps<{
  data: Omit<TimelineInput, "t" | "colors" | "hasNames">;
  time: () => number;
}>();
const emit = defineEmits<{ seek: [frame: number] }>();
const canvas = useTemplateRef<HTMLCanvasElement>("canvas");
let observer: ResizeObserver | null = null;
let width = 0;
let height = 0;
let lastKey: unknown[] = [];

const ROW = 30;
const wantedHeight = computed(() => 20 + rowCount(data) * ROW);

const readColors = (): TimelineInput["colors"] => {
  const css = getComputedStyle(document.documentElement);
  const read = (name: string): string => css.getPropertyValue(name).trim();
  return {
    text: read("--text"),
    muted: read("--muted"),
    line: read("--line"),
    surface: read("--surface"),
    raised: read("--raised"),
    accent: read("--accent"),
    wrong: read("--wrong"),
    perfect: read("--perfect"),
  };
};
let colors: TimelineInput["colors"] | null = null;
const inputNow = (): TimelineInput => ({
  ...data,
  t: time(),
  colors: colors!,
  hasNames: width > 560,
});

useFrame(() => {
  if (!canvas.value || width < 10) return;
  const ratio = Math.min(2, devicePixelRatio);
  const key = [
    time(),
    data,
    width,
    height,
    ratio,
    document.documentElement.dataset.look,
  ];
  if (key.every((value, index) => value === lastKey[index])) return;
  if (!colors || key[5] !== lastKey[5]) colors = readColors();
  lastKey = key;
  const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)];
  if (canvas.value.width !== w || canvas.value.height !== h)
    Object.assign(canvas.value, { width: w, height: h });
  const ctx = canvas.value.getContext("2d")!;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  drawTimeline(ctx, width, height, inputNow());
});

onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    width = entry.contentRect.width;
    height = entry.contentRect.height;
  });
  observer.observe(canvas.value!);
});
onBeforeUnmount(() => observer?.disconnect());

let isDragging = false;
const seekTo = (event: PointerEvent): void => {
  const { left, perFrame, first } = timelineView(inputNow(), width);
  const frame = Math.floor(first + (event.offsetX - left) / perFrame);
  if (event.offsetX >= left - 4)
    emit("seek", Math.max(0, Math.min(data.frames - 1, frame)));
};
const onDown = (event: PointerEvent): void => {
  isDragging = true;
  canvas.value?.setPointerCapture(event.pointerId);
  seekTo(event);
};
const onMove = (event: PointerEvent): void => {
  if (isDragging) seekTo(event);
};
</script>

<template>
  <canvas
    ref="canvas"
    class="timeline"
    role="img"
    aria-label="Finger lanes, one column for each frame"
    :style="{ height: `${wantedHeight}px` }"
    @pointerdown="onDown"
    @pointermove="onMove"
    @pointerup="isDragging = false"
    @pointercancel="isDragging = false"
  />
</template>

<style scoped>
.timeline {
  display: block;
  width: 100%;
  max-height: 100%;
  touch-action: pan-y;
  cursor: ew-resize;
}
</style>
