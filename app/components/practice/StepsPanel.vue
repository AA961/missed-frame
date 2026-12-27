<script setup lang="ts">
import { computed } from "vue";
import type { Step } from "@/types/technique";
import { describeMove } from "@/engine/coaching/explain";
import { notesFor } from "@/techniques/library";
import { usePracticeView } from "@/composables/usePracticeView";
import { useTrainer } from "@/composables/useTrainer";
import FingerCompare from "@/components/FingerCompare.vue";
import SequenceStrip from "@/components/SequenceStrip.vue";

const trainer = useTrainer();
const view = usePracticeView();

const list = computed(() => {
  const { route, bindings, side, technique, mover } = view.value;
  const context = { bindings, side, technique, mover };
  const all: { step: Step; text: string; isLoop: boolean }[] = [];
  let held = 0;
  const add = (step: Step, isLoop: boolean): void => {
    all.push({ step, text: describeMove(held, step.mask, context), isLoop });
    held = step.mask;
  };
  route.opening.forEach((step) => add(step, false));
  route.loop.forEach((step) => add(step, true));
  return all;
});
const notes = computed(() => notesFor(view.value.technique, view.value.route));
const index = computed(() => {
  void trainer.version.value;
  const { runner, isRunning } = trainer.session.value;
  return isRunning &&
    runner &&
    (runner.phase === "running" || runner.phase === "fix")
    ? runner.index
    : -1;
});
</script>

<template>
  <section class="steps" aria-label="How to do it">
    <p>{{ view.technique.purpose }}</p>
    <SequenceStrip
      :route="view.route"
      :labels="view.labels"
      :index="index"
      has-frames
    />
    <FingerCompare
      :labels="view.labels"
      :technique="view.technique"
      :route="view.route"
      :mover="view.mover"
    />
    <ol>
      <li
        v-for="(item, position) in list"
        :key="position"
        :class="{
          'is-current': position === index,
          'is-first-of-loop': item.isLoop && !list[position - 1]?.isLoop,
        }"
      >
        <span>{{ item.text }}</span><small class="num muted"
          >{{ item.step.ideal }}f</small
        >
      </li>
    </ol>
    <p v-if="view.route.loop.length" class="label">
      The part after the line repeats.
    </p>
    <template v-if="notes.mistakes.length">
      <h4>Common mistakes</h4>
      <ul>
        <li v-for="text in notes.mistakes" :key="text">{{ text }}</li>
      </ul>
    </template>
    <template v-if="notes.tips.length">
      <h4>Tips</h4>
      <ul>
        <li v-for="text in notes.tips" :key="text">{{ text }}</li>
      </ul>
    </template>
    <p v-if="view.route.note" class="muted">{{ view.route.note }}</p>
  </section>
</template>

<style scoped lang="scss">
.steps {
  display: grid;
  gap: 10px;
  align-content: start;
}
.steps :deep(.strip) {
  flex-wrap: wrap;
}
ol {
  counter-reset: step;
}
ol li {
  counter-increment: step;
  display: grid;
  grid-template-columns: 22px 1fr auto;
  padding: 5px 6px 5px 0;
  border-bottom: 1px solid var(--line);
  &::before {
    content: counter(step);
    color: var(--muted);
    font: 600 15px/1.5 var(--condensed);
  }
}
.is-first-of-loop {
  border-top: 2px solid var(--hold);
}
.is-current {
  background: var(--raised);
  box-shadow: inset 3px 0 0 var(--accent);
  padding-left: 8px;
}
ul li {
  padding: 3px 0 3px 14px;
  position: relative;
  &::before {
    content: "";
    position: absolute;
    left: 0;
    top: 12px;
    width: 6px;
    height: 2px;
    background: var(--muted);
  }
}
</style>
