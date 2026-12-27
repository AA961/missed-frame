<script setup lang="ts">
import { computed, onMounted, useTemplateRef, watch } from "vue";
import { FingerWords } from "@/engine/coaching/fingerCoach";
import { FINGER_COLORS, FINGER_SHORT } from "@/engine/hands/fingerAssignment";
import { FINGER_NAMES, nameOf, sideOf } from "@/engine/hands/rig";
import { controlOfInput } from "@/engine/execution/execution";
import type { RelInput } from "@/types/input";
import { LaneRenderer, type LaneColours } from "@/render/laneRenderer";
import { useControllers } from "@/composables/useControllers";
import { useFrame } from "@/composables/useFrame";
import { useTrainer } from "@/composables/useTrainer";
import { useSettings } from "@/stores/settings";

/** One lane for each finger. Cues run to the line, your own presses are drawn under them. */
const { hasBeat = true, isHidden = false } = defineProps<{
  hasBeat?: boolean;
  isHidden?: boolean;
}>();
const trainer = useTrainer();
const controllers = useControllers();
const { state } = useSettings();
const canvas = useTemplateRef<HTMLCanvasElement>("canvas");
let renderer: LaneRenderer | null = null;
let colours: LaneColours | null = null;

const words = computed(() => new FingerWords(controllers.playSetup.value));
const lanes = computed(() => {
  const setup = controllers.playSetup.value;
  const all: RelInput[] = ["up", "back", "down", "fwd", "1", "2", "3", "4"];
  return Object.fromEntries(
    all.map((input) => {
      const id = controlOfInput(setup, input);
      const finger = id ? setup.fingers[id] : undefined;
      const label = words.value.button(input);
      if (!finger)
        return [
          input,
          {
            color: "#9fb4c4",
            name: setup.device.lever ? "Lever hand" : "No finger",
            order: 50,
            label,
          },
        ];
      const reach = FINGER_NAMES.indexOf(nameOf(finger));
      return [
        input,
        {
          color: FINGER_COLORS[nameOf(finger)],
          name: `${sideOf(finger) === "left" ? "L" : "R"} ${FINGER_SHORT[nameOf(finger)].toLowerCase()}`,
          order: sideOf(finger) === "left" ? 9 - reach : 20 + reach,
          label,
        },
      ];
    }),
  ) as Record<
    RelInput,
    { color: string; name: string; order: number; label: string }
  >;
});
const readColours = (): void => {
  const style = getComputedStyle(document.documentElement);
  const of = (name: string): string =>
    style.getPropertyValue(`--${name}`).trim();
  colours = {
    surface: of("surface"),
    line: of("line"),
    text: of("text"),
    muted: of("muted"),
    expected: of("expected"),
    correct: of("correct"),
    wrong: of("wrong"),
    hold: of("hold"),
  };
};
onMounted(() => {
  if (canvas.value) renderer = new LaneRenderer(canvas.value);
  readColours();
});
watch(() => state.theme, readColours, { flush: "post" });
useFrame(() => {
  const session = trainer.session.value;
  if (!renderer || !colours) return;
  renderer.render(session.lane, session.mask, {
    colours,
    labelOf: (input) => lanes.value[input].label,
    areCuesHidden: isHidden || session.areGuidesHidden,
    hasFrameGrid: state.arena.hasGrid,
    fingerOf: (input) => lanes.value[input],
    hasBeat,
  });
});
</script>

<template>
  <canvas
    ref="canvas"
    class="lanes"
    role="img"
    aria-label="One lane for each finger. Cues run to the line, your own presses are drawn under them."
  />
</template>

<style scoped>
.lanes {
  display: block;
  width: 100%;
  height: 100%;
  min-width: 0;
  background: var(--surface);
}
</style>
