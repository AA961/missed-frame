<script setup lang="ts">
import { computed, ref } from "vue";
import type { Technique } from "@/types/technique";
import { describeMove } from "@/engine/coaching/explain";
import { SOURCES } from "@/engine/timing/constants";
import { CHALLENGES } from "@/techniques/challenges";
import {
  CATEGORY_NAMES,
  CHARACTER_INFO,
  methodsFor,
  notesFor,
} from "@/techniques/library";
import { makeLabels } from "@/composables/useLabels";
import { useControllers } from "@/composables/useControllers";
import { useTrainer } from "@/composables/useTrainer";
import { moverOf } from "@/controllers/setup";
import { NOTATIONS, useSettings, type NotationId } from "@/stores/settings";
import { useTraining } from "@/stores/training";
import { CONFIDENCE_NAMES, NOTATION_NAMES } from "@/utilities/names";
import DemoStage from "./DemoStage.vue";
import FingerCompare from "./FingerCompare.vue";
import SegmentedControl from "./ui/SegmentedControl.vue";
import SequenceStrip from "./SequenceStrip.vue";
import TechniqueNumbers from "./TechniqueNumbers.vue";

const { technique } = defineProps<{ technique: Technique }>();
const emit = defineEmits<{ edit: [] }>();
const trainer = useTrainer();
const controllers = useControllers();
const settings = useSettings();
const training = useTraining();
const { state } = settings;

const RATES = [
  { value: 0.25, name: "Slow" },
  { value: 0.6, name: "60%" },
  { value: 1, name: "Full speed" },
] as const;
const rate = ref<number>(0.25);
const methods = computed(() => methodsFor(technique, state.character));
const routeId = ref("");
const route = computed(
  () =>
    methods.value.find((item) => item.id === routeId.value) ??
    methods.value.find(
      (item) => !item.needsNeutralSocd || trainer.hasOpposites.value,
    ) ??
    methods.value[0] ??
    technique.routes[0],
);
const notes = computed(() => notesFor(technique, route.value));
const mover = computed(() => moverOf(controllers.playSetup.value.device));
const bindings = computed(() => controllers.bindingsWith(settings.bindings));
const labels = computed(() =>
  makeLabels({
    bindings: bindings.value,
    side: state.side,
    notation: state.notation,
    mover: mover.value,
  }),
);
const steps = computed(() => {
  const context = {
    bindings: bindings.value,
    side: state.side,
    technique,
    mover: mover.value,
  };
  let held = 0;
  return [...route.value.opening, ...route.value.loop].map((step, index) => {
    const text = describeMove(held, step.mask, context);
    held = step.mask;
    return {
      step,
      text,
      isLoopStart:
        route.value.loop.length > 0 && index === route.value.opening.length,
    };
  });
});
const challenge = computed(() =>
  CHALLENGES.find((item) => item.techniqueId === technique.id),
);
const lastReplay = computed(() =>
  training.recordings.find((item) => item.techniqueId === technique.id),
);
const open = (mode: "learn" | "rhythm" | "precision"): void =>
  trainer.loadTechnique(technique.id, {
    mode,
    isTimed: mode === "precision",
    routeId: route.value.id,
  });
const startChallenge = (): void => {
  if (!challenge.value) return;
  trainer.chooseChallenge(challenge.value);
  trainer.page.value = "practice";
};
</script>

<template>
  <article class="detail">
    <header>
      <div>
        <h2>{{ technique.name }}</h2>
        <p class="label">
          {{ technique.abbr }}, {{ CATEGORY_NAMES[technique.category] }},
          difficulty {{ technique.difficulty }} of 5
        </p>
      </div>
      <button
        v-if="technique.isCustom"
        type="button"
        class="btn is-small"
        @click="emit('edit')"
      >
        Edit drill
      </button>
    </header>
    <p>{{ technique.purpose }}</p>

    <div class="row">
      <button type="button" class="btn is-primary" @click="open('learn')">
        Step by step
      </button>
      <button type="button" class="btn" @click="open('rhythm')">Rhythm</button>
      <button type="button" class="btn" @click="open('precision')">
        Precision
      </button>
      <button
        v-if="challenge"
        type="button"
        class="btn"
        @click="startChallenge"
      >
        Challenge
      </button>
      <button
        v-if="lastReplay"
        type="button"
        class="btn is-quiet"
        @click="trainer.openReplay(lastReplay)"
      >
        Last replay
      </button>
    </div>

    <DemoStage
      :route="route"
      :character="state.character"
      :side="state.side"
      :rate="rate"
      :labels="labels"
    />
    <div class="row between">
      <SegmentedControl v-model="rate" label="Demo speed" :options="RATES" />
      <button type="button" class="btn is-small" @click="trainer.switchSide()">
        Show {{ state.side === "p1" ? "P2" : "P1" }}
      </button>
      <select
        v-if="methods.length > 1"
        class="field"
        aria-label="Method"
        :value="route.id"
        @change="routeId = ($event.target as HTMLSelectElement).value"
      >
        <option v-for="item in methods" :key="item.id" :value="item.id">
          {{ item.name }}
        </option>
      </select>
      <select v-model="state.notation" class="field" aria-label="Notation">
        <option v-for="id in NOTATIONS" :key="id" :value="id">
          {{ NOTATION_NAMES[id as NotationId] }}
        </option>
      </select>
    </div>
    <div class="scroll">
      <SequenceStrip :route="route" :labels="labels" has-frames />
    </div>

    <FingerCompare
      :labels="labels"
      :technique="technique"
      :route="route"
      :mover="mover"
    />
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Do this</th>
            <th>Input</th>
            <th>Target</th>
            <th>Allowed</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(item, index) in steps"
            :key="index"
            :class="{ 'is-loop': item.isLoopStart }"
          >
            <td class="num muted">{{ index + 1 }}</td>
            <td>
              {{ item.text }}{{ item.step.isJust ? ", on the same frame" : "" }}
            </td>
            <td>{{ labels.state(item.step.mask) }}</td>
            <td class="num">
              {{ item.step.ideal }}f,
              {{ Math.round((item.step.ideal * 1000) / 60) }} ms
            </td>
            <td class="num">{{ item.step.min }} to {{ item.step.max }}f</td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-if="route.loop.length" class="label">
      Everything below the blue line repeats.
    </p>
    <p v-if="route.note" class="muted">{{ route.note }}</p>

    <div class="columns">
      <section v-if="notes.mistakes.length">
        <h3>Common mistakes</h3>
        <ul>
          <li v-for="text in notes.mistakes" :key="text">{{ text }}</li>
        </ul>
      </section>
      <section v-if="notes.tips.length">
        <h3>Tips</h3>
        <ul>
          <li v-for="text in notes.tips" :key="text">{{ text }}</li>
        </ul>
      </section>
    </div>

    <section>
      <h3>Your numbers</h3>
      <TechniqueNumbers :technique-id="technique.id" />
    </section>

    <section class="facts">
      <p>
        <b>{{ CONFIDENCE_NAMES[route.confidence] }}.</b> For
        {{
          technique.characters.map((id) => CHARACTER_INFO[id].name).join(", ")
        }}.
      </p>
      <p class="label">
        Sources:
        <template v-for="(id, index) in technique.sources" :key="id"
          >{{ index ? ", " : ""
          }}<a
            v-if="SOURCES[id]?.url"
            :href="SOURCES[id].url"
            target="_blank"
            rel="noopener"
            >{{ SOURCES[id].title }}</a
          ><span v-else>{{ SOURCES[id]?.title }}</span></template
        >
      </p>
    </section>
  </article>
</template>

<style scoped lang="scss">
.detail {
  display: grid;
  gap: 14px;
  min-width: 0;
}
header {
  display: flex;
  justify-content: space-between;
  align-items: start;
  gap: 12px;
}
.between {
  gap: 8px 12px;
}
.scroll {
  overflow-x: auto;
  padding-bottom: 4px;
}
.columns {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 18px;
}
h3 {
  margin-bottom: 6px;
}
ul li {
  padding: 3px 0 3px 14px;
  position: relative;
  &::before {
    content: "";
    position: absolute;
    left: 0;
    top: 14px;
    width: 6px;
    height: 2px;
    background: var(--muted);
  }
}
.is-loop td {
  border-top: 2px solid var(--hold);
}
.facts {
  border-top: 1px solid var(--line);
  padding-top: 12px;
}
</style>
