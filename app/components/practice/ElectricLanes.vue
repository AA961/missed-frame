<script setup lang="ts">
import { computed } from "vue";
import { ATTACK_BITS, has, inputsIn } from "@/types/input";
import type { RepResult } from "@/types/result";
import { usePracticeView } from "@/composables/usePracticeView";

/** Four lanes built from the measured frames of one attempt: forward, down, both, and the button. */
const { result } = defineProps<{ result: RepResult }>();
const view = usePracticeView();

const MAX_FRAMES = 26;
interface Lane {
  name: string;
  cells: string[];
}

const chart = computed(() => {
  const { electric, segments } = result;
  if (!electric) return null;
  const { diagonalFrame, punchFrame, sync } = electric;
  const total = Math.min(MAX_FRAMES, Math.max(diagonalFrame, punchFrame) + 2);
  const motion = segments.filter(
    (segment) => (segment.mask & ATTACK_BITS) === 0,
  );
  const states: number[] = Array.from({ length: total + 1 }, () => 0);
  // Walk back from the diagonal, so a dash or a wave in front of the motion does not shift it.
  let frame = diagonalFrame - 1;
  for (let index = motion.length - 1; index >= 0 && frame > 0; index--) {
    const isDiagonal =
      has(motion[index].mask, "down") && has(motion[index].mask, "fwd");
    if (isDiagonal && frame === diagonalFrame - 1) continue;
    for (let count = 0; count < motion[index].frames && frame > 0; count++)
      states[Math.min(total, frame--)] = motion[index].mask;
  }
  for (let index = Math.min(total, diagonalFrame); index <= total; index++)
    states[index] = 10;
  const button = view.value.technique.electric?.button ?? "2";
  const lane = (
    name: string,
    isOn: (at: number) => boolean,
    mark?: number,
  ): Lane => ({
    name,
    cells: Array.from({ length: total }, (_, index) =>
      index + 1 === mark ? "is-mark" : isOn(index + 1) ? "is-on" : "",
    ),
  });
  const isDf = (at: number): boolean => inputsIn(states[at]).length === 2;
  return {
    total,
    sync,
    lanes: [
      lane("Forward", (at) => has(states[at], "fwd")),
      lane("Down", (at) => has(states[at], "down")),
      lane("Down-forward", isDf, diagonalFrame),
      {
        name: `${view.value.labels.key(button)} (${button})`,
        cells: Array.from({ length: total }, (_, index) =>
          index + 1 !== punchFrame ? "" : sync === 0 ? "is-hit" : "is-miss",
        ),
      },
    ],
    words:
      sync === 0
        ? "Same frame"
        : `${Math.abs(sync)} ${Math.abs(sync) === 1 ? "frame" : "frames"} ${sync > 0 ? "late" : "early"}, ${Math.abs(Math.round(electric.syncMs))} ms`,
    diagonalFrame,
    punchFrame,
  };
});
</script>

<template>
  <figure v-if="chart" class="lanes" :style="{ '--n': chart.total }">
    <div v-for="lane in chart.lanes" :key="lane.name" class="lane">
      <span>{{ lane.name }}</span>
      <i v-for="(cell, index) in lane.cells" :key="index" :class="cell" />
    </div>
    <figcaption>
      <b>{{ chart.words }}</b> Down-forward on frame {{ chart.diagonalFrame }},
      button on frame {{ chart.punchFrame }}.
    </figcaption>
  </figure>
</template>

<style scoped lang="scss">
.lanes {
  display: grid;
  gap: 2px;
  margin: 2px 0;
}
.lane {
  display: grid;
  grid-template-columns: 84px repeat(var(--n), minmax(4px, 18px));
  gap: 2px;
  align-items: center;
  span {
    font: 500 14px/1 var(--condensed);
    color: var(--muted);
    white-space: nowrap;
  }
}
i {
  height: 12px;
  border-radius: 2px;
  background: var(--raised);
}
.is-on {
  background: var(--hold);
}
.is-mark {
  background: var(--expected);
}
.is-hit {
  background: var(--correct);
}
.is-miss {
  background: var(--wrong);
}
figcaption {
  font: 500 14px/1.35 var(--condensed);
  color: var(--muted);
  b {
    color: var(--text);
    margin-right: 4px;
  }
}
</style>
