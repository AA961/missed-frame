<script setup lang="ts">
import { onMounted, useTemplateRef, watch } from "vue";
import type { InputMask } from "@/types/input";
import { inputsIn } from "@/types/input";
import {
  anchorOf,
  StepLaneRenderer,
  type StepLaneOptions,
} from "@/render/stepLane";
import { useFrame } from "@/composables/useFrame";
import { usePracticeView } from "@/composables/usePracticeView";
import { useTrainer } from "@/composables/useTrainer";
import { useSettings } from "@/stores/settings";

const trainer = useTrainer();
const { state } = useSettings();
const view = usePracticeView();
const canvas = useTemplateRef<HTMLCanvasElement>("canvas");
let renderer: StepLaneRenderer | null = null;
let colours: StepLaneOptions["colours"] | null = null;

const readColours = (): void => {
  const style = getComputedStyle(document.documentElement);
  const of = (name: string): string =>
    style.getPropertyValue(`--${name}`).trim();
  colours = {
    surface: of("surface"),
    line: of("line-strong"),
    text: of("text"),
    muted: of("muted"),
    expected: of("expected"),
    wrong: of("wrong"),
    attack: of("perfect"),
  };
};
onMounted(() => {
  if (canvas.value) renderer = new StepLaneRenderer(canvas.value);
  readColours();
});
watch(() => state.theme, readColours, { flush: "post" });

const keysOf = (mask: InputMask): string =>
  inputsIn(mask).map(view.value.labels.key).join(" + ");
useFrame(() => {
  const session = trainer.session.value;
  if (!renderer || !colours) return;
  renderer.render(session.lane, {
    colours,
    keys: keysOf,
    notation: view.value.labels.notation,
    anchor: anchorOf(session.route),
    areCuesHidden: session.areGuidesHidden || !state.hasGuide,
  });
});
</script>

<template>
  <div class="lane">
    <canvas
      ref="canvas"
      role="img"
      aria-label="Rhythm lane. The keys to press scroll left toward the line, with their Tekken notation above them. Your own presses are drawn below."
    />
  </div>
</template>

<style scoped lang="scss">
.lane {
  display: flex;
  min-height: 0;
  background: var(--surface);
}
canvas {
  flex: 1;
  min-width: 0;
  height: 100%;
}
</style>
