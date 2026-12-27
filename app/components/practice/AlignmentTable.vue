<script setup lang="ts">
import { computed, nextTick, useTemplateRef, watch } from "vue";
import type { AlignedRow, Token } from "@/engine/replay/alignment";
import { usePracticeView } from "@/composables/usePracticeView";
import { useTrainer } from "@/composables/useTrainer";
import AppIcon from "@/components/ui/AppIcon.vue";

const trainer = useTrainer();
const view = usePracticeView();
const body = useTemplateRef<HTMLElement>("body");

interface Row {
  key: number;
  type: AlignedRow["type"] | "order" | "end" | "timing";
  mine: Token | null;
  correct: Token | null;
  inputIndex: number;
  word: string;
}
const WORDS: Record<Row["type"], string> = {
  match: "Match",
  extra: "Extra",
  missing: "Missing",
  order: "Different",
  end: "Let go",
  timing: "Slip",
};

/** An extra input next to a missing one is the same slip seen twice, so it is shown as one difference. */
const rows = computed<Row[]>(() => {
  const player = trainer.player.value;
  if (!player) return [];
  const list: Row[] = [];
  let input = -1;
  const source = player.replay.rows;
  for (let index = 0; index < source.length; index++) {
    const row = source[index];
    const next = source[index + 1];
    const isPair =
      next &&
      ((row.type === "extra" && next.type === "missing") ||
        (row.type === "missing" && next.type === "extra"));
    if (isPair) {
      const mine =
        row.type === "extra"
          ? row.actual
          : next.type === "extra"
            ? next.actual
            : null;
      const correct =
        row.type === "missing"
          ? row.expected
          : next.type === "missing"
            ? next.expected
            : null;
      list.push({
        key: index,
        type: "order",
        mine,
        correct,
        inputIndex: ++input,
        word: "",
      });
      index++;
    } else if (row.type === "match")
      list.push({
        key: index,
        type: "match",
        mine: row.actual,
        correct: row.expected,
        inputIndex: ++input,
        word: "",
      });
    else if (row.type === "extra")
      list.push({
        key: index,
        type: "extra",
        mine: row.actual,
        correct: null,
        inputIndex: ++input,
        word: "",
      });
    else
      list.push({
        key: index,
        type: "missing",
        mine: null,
        correct: row.expected,
        inputIndex: input,
        word: "",
      });
  }
  // Letting go of everything at the end is how an attempt finishes, not a slip.
  for (
    let index = list.length - 1;
    index > 0 && !list[index].mine?.isDown;
    index--
  )
    if (list[index].type === "extra") list[index].type = "end";
  for (const row of list) {
    const slip = row.mine
      ? player.replay.inputs[row.inputIndex]?.mistake
      : undefined;
    if (row.type === "match" && slip) {
      row.type = "timing";
      row.word = slip.deltaFrames
        ? `${Math.abs(slip.deltaFrames)}f ${slip.deltaFrames < 0 ? "early" : "late"}`
        : "Slip";
    } else row.word = row.type === "match" ? "" : WORDS[row.type];
  }
  return list;
});
const currentInput = computed(
  () => (void trainer.pulse.value, trainer.player.value?.inputIndex ?? -1),
);
const wordFor = (token: Token): string =>
  `${view.value.labels.input(token.input)} ${token.isDown ? "down" : "up"}`;
const go = (row: Row): void =>
  trainer.touchReplay((player) => {
    const input = player.replay.inputs[Math.max(0, row.inputIndex)];
    if (input) player.seek(input.t);
  });

watch(currentInput, async () => {
  await nextTick();
  const active = body.value?.querySelector<HTMLElement>(".is-current");
  const box = body.value;
  if (active && box) box.scrollTop = active.offsetTop - box.clientHeight / 2;
});
</script>

<template>
  <section class="align" aria-label="Input by input">
    <h3>Input by input</h3>
    <div class="head"><span>My input</span><span>Correct</span><span /></div>
    <div ref="body" class="body">
      <button
        v-for="row in rows"
        :key="row.key"
        type="button"
        :class="[
          `is-${row.type}`,
          {
            'is-current':
              row.inputIndex === currentInput && row.type !== 'missing',
          },
        ]"
        @click="go(row)"
      >
        <span
          >{{ row.mine ? wordFor(row.mine) : "nothing"
          }}<small v-if="row.mine" class="num"
            >f{{ row.mine.frame + 1 }}</small
          ></span
        >
        <span
          >{{
            row.correct
              ? wordFor(row.correct)
              : row.type === "end"
                ? "end"
                : "nothing"
          }}<small v-if="row.correct" class="num"
            >f{{ row.correct.frame + 1 }}</small
          ></span
        >
        <span class="state"
          ><AppIcon
            v-if="row.type !== 'end'"
            :name="row.type === 'match' ? 'check' : 'cross'"
            :size="14"
          />{{ row.word }}</span
        >
      </button>
    </div>
  </section>
</template>

<style scoped lang="scss">
.align {
  display: grid;
  grid-template-rows: auto auto 1fr;
  gap: 6px;
  min-height: 0;
  height: 100%;
}
.head,
button {
  display: grid;
  grid-template-columns: 1fr 1fr 84px;
  gap: 6px;
  text-align: left;
}
.head {
  font: 500 14px/1.3 var(--condensed);
  color: var(--muted);
  padding: 0 6px;
}
.body {
  position: relative;
  overflow-y: auto;
  min-height: 120px;
}
button {
  width: 100%;
  padding: 4px 6px;
  border: 0;
  border-bottom: 1px solid var(--line);
  background: none;
  font: 600 16px/1.3 var(--condensed);
  &:hover {
    background: var(--raised);
  }
}
small {
  margin-left: 6px;
  color: var(--muted);
  font-weight: 500;
  font-size: 13px;
}
.state {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 14px;
}
.is-match .state {
  color: var(--correct);
}
.is-extra .state,
.is-order .state,
.is-timing .state {
  color: var(--wrong);
}
.is-missing .state {
  color: var(--release);
}
.is-current {
  background: var(--raised);
  box-shadow: inset 3px 0 0 var(--accent);
}
</style>
