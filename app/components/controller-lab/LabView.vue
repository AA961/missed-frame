<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  useTemplateRef,
  watch,
} from "vue";
import type { HandSettings, OverlaySettings } from "@/types/lab";
import { drawTurn, useFrame } from "@/composables/useFrame";
import { autoLevel, noteRender } from "@/composables/useLabPerformance";
import { lastOrbit, sharedRig } from "@/composables/useStageControls";
import type { Vec3 } from "@/engine/hands/math3";
import { CameraRig, glide, presetOrbit } from "@/render/lab/cameras";
import type { Orbit } from "@/render/lab/orbit";
import {
  StagePainter,
  type StageFrame,
  type StageLook,
} from "@/render/lab/stagePainter";
import type { Execution } from "@/engine/execution/execution";
import { useSettings } from "@/stores/settings";

/** One picture of a controller and two hands. It only redraws when something in it changed. */
const {
  read,
  execution,
  rig = new CameraRig(),
  camera,
  label,
  overlay,
  hand,
  focus,
} = defineProps<{
  read: (now: number) => StageFrame | null;
  execution: Execution;
  rig?: CameraRig;
  camera?: string;
  label: string;
  overlay?: Partial<OverlaySettings>;
  hand?: Partial<HandSettings>;
  /** Controls to come closer to, for example where a mistake happened. */
  focus?: readonly string[];
}>();
const { state } = useSettings();
const canvas = useTemplateRef<HTMLCanvasElement>("canvas");
const isFlat = ref(false);
let painter: StagePainter | null = null;
let observer: ResizeObserver | null = null;
let shown: Orbit[] = [];
let size = [2, 2];
let lastKey = "";
let lastNow = 0;
/** The turn before this one drew a picture as well. */
let isInRow = false;

const look = computed<StageLook>(() => {
  return {
    hand: { ...state.lab.hand, ...hand },
    overlay: { ...state.lab.overlay, ...overlay },
    graphics: { ...state.lab.graphics },
    inside: state.lab.lever.hasInside
      ? { threshold: state.lab.lever.threshold, throw: state.lab.lever.throw }
      : null,
    autoLevel: autoLevel.value,
    theme: state.theme,
  };
});
watch(look, (next) => {
  if (painter?.setLook(next)) lastKey = "";
});

const closer = (orbit: Orbit, frame: StageFrame): Orbit => {
  const spots = frame.device.controls
    .filter((item) => focus?.includes(item.id))
    .map((item) => item.at);
  if (!spots.length) return orbit;
  const middle = [0, 1, 2].map(
    (axis) => spots.reduce((sum, at) => sum + at[axis], 0) / spots.length,
  ) as Vec3;
  return {
    ...orbit,
    target: [
      middle[0],
      orbit.target[1],
      (middle[2] + orbit.target[2] + 1.4) / 2,
    ],
    distance: orbit.distance * 0.7,
  };
};
const orbitsFor = (frame: StageFrame): Orbit[] => {
  // A locked camera stays where it is, whatever happens in the picture.
  if (state.lab.isCameraLocked && shown.length) return shown;
  const id = camera ?? state.lab.camera;
  const scene = {
    device: frame.device,
    execution,
    pose: frame.pose,
    frame: frame.t,
    used: frame.used,
    aspect: size[0] / Math.max(1, size[1]),
  };
  const ids = id === "split" ? ["move", "attack"] : [id];
  return ids.map((item) =>
    rig.apply(closer(presetOrbit(item, scene, state.lab.cameras), frame)),
  );
};

useFrame((now) => {
  if (!painter || !canvas.value || !drawTurn.isOn) return;
  const { fps, cameraSmoothing } = state.lab.graphics;
  if (fps && now - lastNow < 1000 / fps - 2) return;
  const frame = read(now);
  if (!frame) return;
  const wanted = orbitsFor(frame);
  if (shown.length !== wanted.length) shown = wanted;
  const before = shown;
  shown = wanted.map((orbit, index) =>
    glide(before[index], orbit, Math.min(100, now - lastNow), cameraSmoothing),
  );
  if (rig === sharedRig) lastOrbit.value = shown[0];
  const isMoving = shown.some((orbit, index) => orbit !== before[index]);
  const didResize = painter.resize(size[0], size[1], devicePixelRatio);
  const key = `${frame.t.toFixed(4)}/${frame.device.id}/${frame.tags.map((tag) => tag.control + tag.text).join()}/${[...frame.marks].map(([id, mark]) => `${id}${mark.color}${mark.strength.toFixed(2)}`).join()}/${[...frame.lights.keys()].join()}`;
  const elapsed = now - lastNow;
  lastNow = now;
  const wasInRow = isInRow;
  isInRow = key !== lastKey || isMoving || didResize || painter.isStale;
  if (!isInRow) return;
  lastKey = key;
  painter.draw(frame, shown);
  if (wasInRow && elapsed < 900 && painter.is3d)
    noteRender(
      elapsed,
      state.lab.graphics.quality === "auto",
      fps ? 1000 / fps : state.arena.graphics.isLowPower ? 1000 / 30 : 0,
    );
  if (isFlat.value !== painter.isFlat) isFlat.value = painter.isFlat;
});

onMounted(() => {
  painter = new StagePainter(canvas.value!, look.value);
  observer = new ResizeObserver(
    ([entry]) => (size = [entry.contentRect.width, entry.contentRect.height]),
  );
  observer.observe(canvas.value!);
});
onBeforeUnmount(() => {
  observer?.disconnect();
  painter?.dispose();
  painter = null;
});

// Mouse, pen and touch
const pointers = new Map<number, { x: number; y: number }>();
let isPanning = false;
const spread = (): number => {
  const [a, b] = [...pointers.values()];
  return Math.hypot(a.x - b.x, a.y - b.y);
};
const onDown = (event: PointerEvent): void => {
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  isPanning = event.button !== 0 || event.shiftKey;
  canvas.value?.setPointerCapture(event.pointerId);
};
const onMove = (event: PointerEvent): void => {
  const last = pointers.get(event.pointerId);
  if (!last) return;
  const [dx, dy] = [event.clientX - last.x, event.clientY - last.y];
  const before = pointers.size === 2 ? spread() : 0;
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  const perPixel = (shown[0]?.distance ?? 40) / Math.max(300, size[1]) / 2;
  if (pointers.size === 2) {
    rig.scale(before / Math.max(1, spread()));
    rig.move((dx * perPixel) / 2, (dy * perPixel) / 2, shown[0]?.yaw ?? 0);
  } else if (isPanning)
    rig.move(dx * perPixel, dy * perPixel, shown[0]?.yaw ?? 0);
  else rig.rotate(dx, dy);
};
const onUp = (event: PointerEvent): void =>
  void pointers.delete(event.pointerId);
const onWheel = (event: WheelEvent): void =>
  rig.scale(event.deltaY > 0 ? 1.1 : 1 / 1.1);

defineExpose({ orbit: () => shown[0] ?? null });
</script>

<template>
  <canvas
    ref="canvas"
    class="view"
    role="img"
    :aria-label="label"
    :data-flat="isFlat || undefined"
    @pointerdown="onDown"
    @pointermove="onMove"
    @pointerup="onUp"
    @pointercancel="onUp"
    @wheel.prevent="onWheel"
    @contextmenu.prevent
    @dblclick="rig.reset()"
  />
</template>

<style scoped>
.view {
  display: block;
  width: 100%;
  height: 100%;
  min-width: 0;
  touch-action: none;
  cursor: grab;
  background: var(--raised);
}
.view:active {
  cursor: grabbing;
}
</style>
