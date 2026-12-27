<script setup lang="ts">
import { computed } from "vue";
import { FRAME_MS } from "@/engine/timing/constants";
import { MISTAKE_NAMES } from "@/engine/coaching/explain";
import { usePracticeView } from "@/composables/usePracticeView";
import { useTrainer } from "@/composables/useTrainer";
import { useSettings } from "@/stores/settings";
import TimingPanel from "./TimingPanel.vue";

/** Inputs first: what was pressed, for how long, what was wanted, and what went wrong. The pictures step back. */
const trainer = useTrainer();
const { state } = useSettings();
const view = usePracticeView();
const inputs = computed(() => {
  void trainer.version.value;
  const { history } = trainer.session.value;
  return history
    .map((item, index) => {
      const before = history[index - 1];
      return {
        ...item,
        name: view.value.labels.input(item.input),
        gap: before ? item.t - before.t : null,
      };
    })
    .reverse();
});
const wanted = computed(() =>
  view.value.correct === null
    ? "Hidden"
    : view.value.labels.state(view.value.correct),
);
const mistakes = computed(() => {
  void trainer.version.value;
  const counts = new Map<string, number>();
  for (const { mistake } of trainer.session.value.results)
    if (mistake)
      counts.set(
        MISTAKE_NAMES[mistake.code],
        (counts.get(MISTAKE_NAMES[mistake.code]) ?? 0) + 1,
      );
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 4);
});
const canReplay = computed(
  () => (void trainer.version.value, trainer.lastRecording.value !== null),
);
const gapWords = (gap: number | null): string =>
  gap === null
    ? ""
    : state.guide.hasFrameNumbers
      ? `${(gap / FRAME_MS).toFixed(1)}f`
      : `${Math.round(gap)} ms`;
</script>

<template>
  <section class="analysis" aria-label="Input analysis">
    <div class="now">
      <span class="label"
        >Held
        <b>{{ view.mine ? view.labels.state(view.mine) : "nothing" }}</b></span
      ><span class="label"
        >Expected <b>{{ wanted }}</b></span
      ><button
        type="button"
        class="btn is-small"
        :disabled="!canReplay"
        @click="trainer.replayLast()"
      >
        Replay the last attempt
      </button>
    </div>
    <div class="parts">
      <div>
        <h3>Last inputs</h3>
        <p v-if="!inputs.length" class="muted">
          Your presses show up here, newest first.
        </p>
        <ol>
          <li
            v-for="item in inputs"
            :key="item.id"
            :class="{ 'is-wrong': item.isWrong }"
          >
            <b>{{ item.name }}</b><span>{{
              item.isDown ? "pressed" : "released"
            }}</span
            ><span class="num">{{ gapWords(item.gap) }}</span
            ><span>{{ item.isWrong ? "wrong" : "" }}</span>
          </li>
        </ol>
      </div>
      <div>
        <h3>Timing of the last rep</h3>
        <TimingPanel />
        <template v-if="mistakes.length"
          ><h3 class="more">Mistakes this session</h3>
          <ul>
            <li v-for="[name, count] in mistakes" :key="name">
              <b class="num">{{ count }}×</b> {{ name }}
            </li>
          </ul></template
        >
      </div>
    </div>
  </section>
</template>

<style scoped lang="scss">
.analysis {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  min-height: 0;
  overflow-y: auto;
  padding: 12px 16px;
  background: var(--surface);
}
.now {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 22px;
  b {
    margin-left: 5px;
    color: var(--text);
    font: 700 21px/1.2 var(--condensed);
  }
  .btn {
    margin-left: auto;
  }
}
.parts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
  gap: 10px 26px;
}
h3 {
  margin: 0 0 6px;
}
.more {
  margin-top: 16px;
}
ol,
ul {
  margin: 0;
  padding: 0;
  list-style: none;
}
ol li {
  display: grid;
  grid-template-columns: 62px 1fr 56px 48px;
  gap: 8px;
  padding: 3px 6px;
  border-bottom: 1px solid var(--line);
  font: 500 16px/1.4 var(--condensed);
  &.is-wrong {
    color: var(--wrong);
  }
  .num {
    text-align: right;
  }
}
</style>
