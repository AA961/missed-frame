<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from "vue";
import { drawTurn, useFrame } from "@/composables/useFrame";
import { TimelineActor } from "@/engine/session/timelineActor";
import { FRAME_MS } from "@/engine/timing/constants";
import { ArenaRenderer } from "@/render/arena";
import { PITCH_LEAST, PITCH_MOST } from "@/render/view";
import { useSettings } from "@/stores/settings";

/** The chosen fighter on a small stage of its own. It can be turned, and it can show the technique. */
const settings = useSettings();
const { state } = settings;
const canvas = useTemplateRef<HTMLCanvasElement>("canvas");
const isMoving = ref(false);
const RATE = 0.6;
const START = { yaw: 30, pitch: 6 };
const angle = { ...START };
let renderer: ArenaRenderer | null = null;
let actor: TimelineActor;
let clock = 0;
let last = 0;

const reset = (): void => {
  const [route] = settings.technique.routes;
  actor = new TimelineActor(route, route.loop.length ? 3 : 1, state.character);
  actor.step();
  clock = 0;
};
watch(() => [settings.technique, state.character, isMoving.value], reset, {
  immediate: true,
});
onMounted(() => {
  if (canvas.value) renderer = new ArenaRenderer(canvas.value);
});
onBeforeUnmount(() => {
  renderer?.dispose();
  renderer = null;
});

useFrame((now) => {
  const elapsed = Math.min(100, now - last);
  last = now;
  if (!renderer) return;
  if (isMoving.value) clock += (elapsed * RATE) / FRAME_MS;
  while (clock >= 1) {
    clock--;
    actor.step();
    if (actor.isDone) actor.restart();
  }
  if (!drawTurn.isOn) return;
  const me = actor.actor.view(isMoving.value ? clock : 1);
  renderer.render(
    {
      side: "p1",
      me,
      partner: null,
      ghost: null,
      isDemo: false,
      isCentred: true,
      limits: null,
      tags: [],
      strike: null,
      wallHitAt: -1e9,
      floorRoom: 18,
    },
    {
      ...state.arena,
      stage: "studio",
      zoom: 1,
      hasShake: false,
      hasGrid: false,
      isCameraFixed: false,
      camera: { id: "free", zoom: 1.06, ...angle },
    },
    now,
  );
});

const turn = (yaw: number, pitch = 0): void => {
  angle.yaw += yaw;
  angle.pitch = Math.min(
    PITCH_MOST,
    Math.max(PITCH_LEAST, angle.pitch + pitch),
  );
};
const onMove = (event: PointerEvent): void => {
  if (canvas.value?.hasPointerCapture(event.pointerId))
    turn(-event.movementX * 0.6, event.movementY * 0.4);
};
</script>

<template>
  <div class="turntable">
    <canvas
      ref="canvas"
      role="img"
      aria-label="Your fighter from all sides. Drag to turn."
      @pointerdown="canvas?.setPointerCapture($event.pointerId)"
      @pointermove="onMove"
      @dblclick="Object.assign(angle, START)"
    />
    <div class="buttons">
      <button
        type="button"
        class="btn is-small is-icon"
        aria-label="Turn left"
        title="Turn left"
        @click="turn(-30)"
      >
        ←
      </button>
      <button
        type="button"
        class="btn is-small is-icon"
        aria-label="Turn right"
        title="Turn right"
        @click="turn(30)"
      >
        →
      </button>
      <button
        type="button"
        class="btn is-small"
        :class="{ 'is-on': isMoving }"
        :aria-pressed="isMoving"
        @click="isMoving = !isMoving"
      >
        Show the technique
      </button>
    </div>
  </div>
</template>

<style scoped>
.turntable {
  position: relative;
}
canvas {
  display: block;
  width: 100%;
  height: 300px;
  border-radius: var(--radius);
  touch-action: pan-y;
  cursor: grab;
}
canvas:active {
  cursor: grabbing;
}
.buttons {
  position: absolute;
  left: 8px;
  bottom: 8px;
  display: flex;
  gap: 4px;
}
.btn:not(.is-on) {
  background: color-mix(in srgb, var(--surface) 90%, transparent);
}
</style>
