<script setup lang="ts">
import { computed } from "vue";
import { anchorOf } from "@/render/stepLane";
import { inputsIn, type InputMask } from "@/types/input";
import type { Route, Step } from "@/types/technique";
import type { Labels } from "@/composables/useLabels";
import MoveIcon from "@/components/ui/MoveIcon.vue";

const {
  route,
  labels,
  index = -1,
  wrongIndex = -1,
  hasFrames = false,
} = defineProps<{
  route: Route;
  labels: Labels;
  /** The step the player is in. */
  index?: number;
  wrongIndex?: number;
  hasFrames?: boolean;
}>();

/** Inputs that stay down through the whole loop are named once, above it, as a hold. */
const anchor = computed<InputMask>(() => anchorOf(route));
const parts = computed(() =>
  [
    { steps: route.opening, from: 0, held: 0 },
    { steps: route.loop, from: route.opening.length, held: anchor.value },
  ].filter((part) => part.steps.length),
);
/** What the fingers do, under the notation of the game. Nothing when both would say the same. */
const textOf = (step: Step, held: InputMask): string => {
  const text =
    step.mask === 0
      ? "let go"
      : step.mask === held
        ? `only ${inputsIn(held).map(labels.key).join(" + ")}`
        : labels.state(step.mask & ~held);
  return text === labels.notation(step.mask) ? "" : text;
};
const titleOf = (step: Step): string =>
  `${labels.state(step.mask)}, ${step.ideal} frames (target ${step.min} to ${step.max})`;
const stateOf = (position: number): string =>
  position === wrongIndex
    ? "is-wrong"
    : position === index
      ? "is-current"
      : position === index + 1 || (index < 0 && position === 0)
        ? "is-next"
        : "";
</script>

<template>
  <div class="strip">
    <div v-for="part in parts" :key="part.from" class="part">
      <span v-if="part.from || !route.opening.length" class="band"
        >{{
          anchor
            ? `Keep ${inputsIn(anchor).map(labels.key).join(" + ")} held, `
            : ""
        }}repeat</span
      >
      <ol>
        <li
          v-for="(step, position) in part.steps"
          :key="position"
          :class="stateOf(part.from + position)"
          :title="titleOf(step)"
        >
          <MoveIcon :mask="step.mask" :is-mirrored="labels.isMirrored" />
          <b>{{ labels.notation(step.mask) }}</b>
          <small v-if="textOf(step, part.held)">{{
            textOf(step, part.held)
          }}</small>
          <small v-if="hasFrames" class="num">{{ step.ideal }}f</small>
        </li>
      </ol>
    </div>
  </div>
</template>

<style scoped lang="scss">
.strip {
  display: flex;
  align-items: flex-end;
  gap: 14px;
  max-width: 100%;
}
.part {
  display: grid;
  gap: 3px;
}
ol {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}
li {
  display: grid;
  justify-items: center;
  align-content: start;
  min-width: 46px;
  padding: 5px 8px 4px;
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--text);
  white-space: nowrap;
  b {
    font: 700 17px/1.2 var(--condensed);
  }
  small {
    font: 500 14px/1.2 var(--condensed);
    color: var(--muted);
  }
}
.is-current {
  background: var(--accent);
  color: var(--on-accent);
  small {
    color: inherit;
  }
}
.is-next {
  box-shadow: inset 0 0 0 2px var(--accent);
}
.is-wrong {
  background: var(--wrong);
  color: var(--on-state);
  small {
    color: inherit;
  }
}
.band {
  justify-self: start;
  padding: 0 8px;
  border-radius: 3px;
  background: var(--surface);
  color: var(--muted);
  font: 600 14px/1.4 var(--condensed);
  white-space: nowrap;
}
@media (max-width: 640px) {
  .strip {
    gap: 8px;
  }
  li {
    min-width: 36px;
    padding: 4px 5px 3px;
    --icon: 20px;
  }
}
</style>
