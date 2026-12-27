<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef } from "vue";
import type { Side } from "@/types/input";
import type { FighterView } from "@/engine/simulation/fighterActor";
import { useFrame } from "@/composables/useFrame";
import { ArenaRenderer } from "@/render/arena";
import { useSettings } from "@/stores/settings";

/** The fighter at exactly the same moment as the hands. */
const { view, side, label } = defineProps<{
  view: () => FighterView | null;
  side: Side;
  label: string;
}>();
const { state } = useSettings();
const canvas = useTemplateRef<HTMLCanvasElement>("canvas");
let renderer: ArenaRenderer | null = null;
onMounted(() => (renderer = new ArenaRenderer(canvas.value!)));
onBeforeUnmount(() => {
  renderer?.dispose();
  renderer = null;
});
useFrame((now) => {
  const me = view();
  if (me)
    renderer?.render(
      {
        side,
        me,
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
  <canvas ref="canvas" class="game" role="img" :aria-label="label" />
</template>

<style scoped>
.game {
  width: 100%;
  height: 100%;
  min-width: 0;
  background: #0b0f13;
}
</style>
