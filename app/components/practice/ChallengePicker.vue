<script setup lang="ts">
import { computed } from "vue";
import { CHALLENGES } from "@/techniques/challenges";
import { blockLabel } from "@/techniques/plans";
import { useTrainer } from "@/composables/useTrainer";
import { useSettings } from "@/stores/settings";

const trainer = useTrainer();
const settings = useSettings();
const { state } = settings;
const choices = computed(() =>
  CHALLENGES.filter(
    (item) => !item.characters || item.characters.includes(state.character),
  ),
);
const run = computed(() => (void trainer.version.value, trainer.plan.value));
const best = computed(
  () => state.bests[`challenge/${trainer.chosenChallenge.value.id}`],
);
const choose = (event: Event): void => {
  const item = CHALLENGES.find(
    (entry) => entry.id === (event.target as HTMLSelectElement).value,
  );
  if (item) trainer.chooseChallenge(item);
};
</script>

<template>
  <div class="goal">
    <template v-if="state.mode === 'challenge'">
      <label class="row"
        >Challenge
        <select
          class="field"
          :value="trainer.chosenChallenge.value.id"
          @change="choose"
        >
          <option v-for="item in choices" :key="item.id" :value="item.id">
            {{ item.name }}
          </option>
        </select>
      </label>
      <span class="label"
        >Timing checks are
        {{ trainer.chosenChallenge.value.isTimed ? "on" : "off" }} for this
        one.{{ best !== undefined ? ` Your best: ${best}.` : "" }}</span
      >
    </template>
    <template v-else-if="run">
      <strong>{{ run.plan.name }}</strong>
      <ol>
        <li
          v-for="(block, index) in run.plan.blocks"
          :key="index"
          :class="{
            'is-now': index === run.index && !run.isOver,
            'is-done': index < run.index || run.isOver,
          }"
        >
          {{ blockLabel(block, settings.nameOf) }}
        </li>
      </ol>
      <button
        type="button"
        class="btn is-small"
        :disabled="run.isOver"
        @click="trainer.advancePlan()"
      >
        Next part
      </button>
    </template>
    <template v-else>
      <span>No session loaded.</span>
      <button
        type="button"
        class="btn is-small"
        @click="trainer.page.value = 'train'"
      >
        Pick or build a session
      </button>
    </template>
  </div>
</template>

<style scoped lang="scss">
.goal {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 6px 14px;
  border-bottom: 1px solid var(--line);
  background: var(--raised);
  min-width: 0;
}
select {
  width: 340px;
  max-width: 60vw;
}
strong {
  white-space: nowrap;
}
ol {
  display: flex;
  gap: 6px;
  overflow-x: auto;
  flex: 1;
  scrollbar-width: none;
}
li {
  flex: none;
  padding: 2px 9px;
  border-radius: 3px;
  font: 600 14px/1.5 var(--condensed);
  color: var(--muted);
}
.is-now {
  background: var(--accent);
  color: var(--on-accent);
}
.is-done {
  text-decoration: line-through;
}
@media (max-width: 720px) {
  .goal {
    flex-wrap: wrap;
  }
}
</style>
