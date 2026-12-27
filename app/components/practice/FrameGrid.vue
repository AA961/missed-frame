<script setup lang="ts">
import { useElementSize } from "@vueuse/core";
import { computed, useTemplateRef } from "vue";
import { has, REL_INPUTS, type RelInput } from "@/types/input";
import { usePracticeView } from "@/composables/usePracticeView";
import { useTrainer } from "@/composables/useTrainer";

const trainer = useTrainer();
const view = usePracticeView();
const box = useTemplateRef<HTMLElement>("box");
const { width } = useElementSize(box);

const LABEL_WIDTH = 104;
const CELL_WIDTH = 21;
const columns = computed(() =>
  Math.max(12, Math.floor((width.value - LABEL_WIDTH) / CELL_WIDTH)),
);
const current = computed(
  () => (
    void trainer.pulse.value,
    void trainer.version.value,
    trainer.player.value?.frameIndex ?? 0
  ),
);
const page = computed(() =>
  Math.floor(current.value / Math.max(1, columns.value - 4)),
);

interface Cell {
  frame: number;
  mine: string;
  correct: string;
}
const table = computed(() => {
  const player = trainer.player.value;
  if (!player) return null;
  const { frames, inputs } = player.replay;
  const first = page.value * Math.max(1, columns.value - 4);
  const shown = frames.slice(first, first + columns.value);
  const used = frames.reduce(
    (mask, frame) => mask | frame.mask | frame.referenceMask,
    0,
  );
  const wrong = new Set(
    inputs
      .filter((item) => item.mistake)
      .map((item) => `${item.frame}-${item.input}`),
  );
  const cellFor = (input: RelInput, index: number): Cell => {
    const frame = shown[index];
    const before = frames[frame.frame - 1]?.referenceMask ?? 0;
    const isDown = has(frame.mask, input);
    const mine = frame.pressed.includes(input)
      ? "pressed"
      : frame.released.includes(input)
        ? "released"
        : isDown
          ? "held"
          : "";
    const isWanted = has(frame.referenceMask, input);
    const correct = isWanted
      ? has(before, input)
        ? "held"
        : "pressed"
      : has(before, input)
        ? "released"
        : "";
    return {
      frame: frame.frame,
      mine: wrong.has(`${frame.frame}-${input}`) ? `${mine} wrong` : mine,
      correct,
    };
  };
  return {
    first,
    shown,
    rows: REL_INPUTS.filter((input) => has(used, input)).map((input) => ({
      input,
      cells: shown.map((_, index) => cellFor(input, index)),
    })),
  };
});
const go = (frame: number): void =>
  trainer.touchReplay((player) => player.seekFrame(frame));
const glyph = (kind: string): string =>
  kind.startsWith("pressed") ? "↓" : kind.startsWith("released") ? "↑" : "";
</script>

<template>
  <div
    ref="box"
    class="grid"
    :style="{ '--n': columns, '--label': `${LABEL_WIDTH}px` }"
  >
    <template v-if="table">
      <div class="line head">
        <span class="label">Frame</span>
        <button
          v-for="frame in table.shown"
          :key="frame.frame"
          type="button"
          tabindex="-1"
          class="num"
          :class="{ 'is-now': frame.frame === current }"
          :aria-label="`Go to frame ${frame.frame + 1}`"
          @click="go(frame.frame)"
        >
          {{
            frame.frame === current || (frame.frame + 1) % 5 === 0
              ? frame.frame + 1
              : "·"
          }}
        </button>
      </div>
      <template v-for="row in table.rows" :key="row.input">
        <div class="line">
          <span class="name"
            >{{ view.labels.input(row.input) }}<small>you</small></span
          >
          <i
            v-for="cell in row.cells"
            :key="cell.frame"
            :class="[cell.mine, { 'is-now': cell.frame === current }]"
            @click="go(cell.frame)"
            >{{ glyph(cell.mine) }}</i
          >
        </div>
        <div class="line is-correct">
          <span class="name"><small>correct</small></span>
          <i
            v-for="cell in row.cells"
            :key="cell.frame"
            :class="[cell.correct, { 'is-now': cell.frame === current }]"
            @click="go(cell.frame)"
            >{{ glyph(cell.correct) }}</i
          >
        </div>
      </template>
    </template>
  </div>
</template>

<style scoped lang="scss">
.grid {
  display: grid;
  gap: 2px;
  min-width: 0;
  overflow: hidden;
}
.line {
  display: grid;
  grid-template-columns: var(--label) repeat(var(--n), minmax(0, 1fr));
  gap: 1px;
  &.is-correct {
    margin-bottom: 4px;
  }
}
.name {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 7px;
  padding-right: 8px;
  font: 700 16px/1 var(--condensed);
  small {
    width: 46px;
    text-align: right;
    font: 500 13px/1 var(--condensed);
    color: var(--muted);
  }
}
i,
.head button {
  height: 15px;
  font: 700 12px/15px var(--condensed);
  font-style: normal;
  text-align: center;
  background: var(--raised);
  cursor: pointer;
}
.head button {
  padding: 0;
  border: 0;
  background: none;
  color: var(--muted);
  font-size: 13px;
  font-weight: 500;
  overflow: visible;
  white-space: nowrap;
}
.head .is-now {
  color: var(--on-accent);
  background: var(--accent);
  border-radius: 2px;
}
.held {
  background: color-mix(in srgb, var(--hold) 60%, var(--raised));
}
.pressed {
  background: var(--hold);
  color: var(--on-state);
}
.released {
  color: var(--release);
}
.is-correct .held {
  background: color-mix(in srgb, var(--expected) 42%, var(--raised));
}
.is-correct .pressed {
  background: var(--expected);
}
.wrong {
  background: var(--wrong);
  color: var(--on-state);
}
i.is-now {
  box-shadow:
    inset 1px 0 0 var(--text),
    inset -1px 0 0 var(--text);
}
</style>
