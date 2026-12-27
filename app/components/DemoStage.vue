<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from "vue";
import type { InputMask, Side } from "@/types/input";
import { inputsIn } from "@/types/input";
import type { CharacterId, Route } from "@/types/technique";
import type { Labels } from "@/composables/useLabels";
import { drawTurn, useFrame } from "@/composables/useFrame";
import { TimelineActor } from "@/engine/session/timelineActor";
import { FRAME_MS } from "@/engine/timing/constants";
import { ArenaRenderer } from "@/render/arena";
import { useSettings } from "@/stores/settings";

/** Plays a route on its own small stage, with the keys that are down right now. */
const { route, character, side, rate, labels } = defineProps<{
  route: Route;
  character: CharacterId;
  side: Side;
  rate: number;
  labels: Labels;
}>();
const { state } = useSettings();
const canvas = useTemplateRef<HTMLCanvasElement>("canvas");
const mask = ref<InputMask>(0);
let renderer: ArenaRenderer | null = null;
let actor: TimelineActor | null = null;
let clock = 0;
let last = 0;

const reset = (): void => {
  actor = new TimelineActor(route, route.loop.length ? 4 : 1, character);
  clock = 0;
};
watch(() => [route, character], reset, { immediate: true });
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
  if (!actor || !renderer) return;
  clock += (elapsed * rate) / FRAME_MS;
  while (clock >= 1) {
    clock--;
    actor.step();
    if (actor.isDone) actor.restart();
  }
  if (actor.mask !== mask.value) mask.value = actor.mask;
  if (!drawTurn.isOn) return;
  const view = actor.actor.view(clock);
  renderer.render(
    {
      side,
      me: view,
      partner: null,
      ghost: null,
      isDemo: false,
      limits: null,
      tags: [],
      strike: null,
      wallHitAt: -1e9,
      floorRoom: 40,
    },
    { ...state.arena, zoom: 1, hasShake: false },
    now,
  );
});
</script>

<template>
  <div class="demo">
    <canvas ref="canvas" role="img" aria-label="Demo of the technique" />
    <p class="held">
      {{ mask ? inputsIn(mask).map(labels.key).join(" + ") : "nothing held" }}
    </p>
  </div>
</template>

<style scoped>
.demo {
  position: relative;
  height: 230px;
  overflow: hidden;
  border-radius: var(--radius);
  background: #0b0f13;
}
canvas {
  width: 100%;
  height: 100%;
}
.held {
  position: absolute;
  left: 10px;
  top: 10px;
  min-width: 96px;
  padding: 2px 12px;
  border-radius: 3px;
  background: color-mix(in srgb, var(--surface) 90%, transparent);
  font: 700 20px/1.35 var(--condensed);
  text-align: center;
}
</style>
