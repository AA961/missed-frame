<script setup lang="ts">
import { computed } from "vue";
import type { DrillState } from "@/engine/execution/correction";
import { FingerWords, type FrameNote } from "@/engine/coaching/fingerCoach";
import type { LabSetup } from "@/controllers/setup";
import type { FixStage } from "@/composables/useComparison";
import { inputsIn, isAttack } from "@/types/input";

export interface CompareNumbers {
  input: string;
  key: string;
  frame: string;
  phase: string;
  mine: string | null;
  correct: string | null;
  difference: string | null;
  ms: string;
  isOff: boolean;
}
export interface MotionNotes {
  notes: FrameNote[];
  count: number;
  verdict: string;
  sync: number;
  motionFrames: number;
  bestMotionFrames: number;
}

/** The middle column: what differed, why, and what to do about it. */
const {
  advice,
  numbers,
  motion,
  stage,
  wordsSetup,
  states,
  position,
  slips,
  mistakes,
} = defineProps<{
  advice: { title: string; what: string; fix: string } | null;
  numbers: CompareNumbers | null;
  motion: MotionNotes | null;
  stage: FixStage | null;
  wordsSetup: LabSetup;
  states: readonly DrillState[];
  position: number;
  slips: number;
  mistakes: number;
}>();
const emit = defineEmits<{
  show: [];
  loop: [];
  repeat: [];
  watch: [];
  resume: [];
  close: [];
}>();

const words = computed(() => new FingerWords(wordsSetup));
const nameOf = (mask: number): string => {
  const inputs = inputsIn(mask);
  if (!inputs.length) return "Nothing";
  if (!words.value.hasMover)
    return inputs.map((input) => words.value.button(input)).join(" + ");
  return [
    ...(mask & 15 ? [words.value.arrow(mask)] : []),
    ...inputs.filter(isAttack).map((input) => words.value.button(input)),
  ].join(" + ");
};
const STEPS = [
  { id: "freeze", name: "Your mistake" },
  { id: "watch", name: "Correct" },
  { id: "repeat", name: "You repeat" },
] as const;
const placeOf = (id: FixStage | null): number =>
  id === "done" ? 3 : STEPS.findIndex((item) => item.id === id);
const isLoop = computed(() => stage === "loopMine" || stage === "loopCorrect");
</script>

<template>
  <div class="panel">
    <ol v-if="stage && !isLoop" class="steps">
      <li
        v-for="(item, index) in STEPS"
        :key="item.id"
        :class="{
          'is-now': stage === item.id,
          'is-done': index < placeOf(stage),
        }"
      >
        {{ item.name }}
      </li>
    </ol>
    <p
      v-if="isLoop"
      class="turn"
      :class="{ 'is-right': stage === 'loopCorrect' }"
    >
      {{ stage === "loopMine" ? "Your mistake" : "Correct" }}
    </p>

    <template v-if="stage === 'repeat' || stage === 'done'">
      <h3>{{ stage === "done" ? "That is it" : "Press these in order" }}</h3>
      <ol class="drill">
        <li
          v-for="(item, index) in states"
          :key="index"
          :class="{ 'is-now': index === position, 'is-done': index < position }"
        >
          {{ nameOf(item.mask) }}
        </li>
      </ol>
      <p v-if="stage === 'done'">You did the corrected movement yourself.</p>
      <p v-else-if="slips" class="muted">
        That was another order. Lift your fingers and start again.
      </p>
      <p v-else class="muted">Take your time. Only the order counts here.</p>
    </template>
    <template v-else-if="advice">
      <h3 class="bad">{{ advice.title }}</h3>
      <p>{{ advice.what }}</p>
      <p class="fix">{{ advice.fix }}</p>
    </template>
    <template v-else>
      <h3>{{ mistakes ? "No mistake here" : "No mistakes in this one" }}</h3>
      <p class="muted">
        {{
          mistakes
            ? "Red marks on the lanes show where something went wrong."
            : "Step through it and compare the timing."
        }}
      </p>
    </template>

    <div v-if="stage" class="actions">
      <button
        v-if="stage === 'freeze' || stage === 'watch'"
        type="button"
        class="btn is-primary"
        @click="emit('repeat')"
      >
        Let me repeat it
      </button>
      <template v-if="stage === 'done'"
        ><button type="button" class="btn is-primary" @click="emit('resume')">
          Go on with the replay</button
        ><button type="button" class="btn" @click="emit('repeat')">
          Once more
        </button></template
      >
      <button
        v-if="stage === 'repeat'"
        type="button"
        class="btn"
        @click="emit('watch')"
      >
        Show it again
      </button>
      <button
        v-if="stage !== 'done'"
        type="button"
        class="btn is-quiet"
        @click="emit('close')"
      >
        Back to the replay
      </button>
    </div>
    <div v-else-if="mistakes" class="actions">
      <button type="button" class="btn is-primary" @click="emit('show')">
        Show correction
      </button>
      <button type="button" class="btn" @click="emit('loop')">
        Loop mistake and correction
      </button>
    </div>

    <dl v-if="numbers && !stage" class="numbers">
      <div>
        <dt>Input</dt>
        <dd class="num">{{ numbers.input }}</dd>
      </div>
      <div>
        <dt>You pressed</dt>
        <dd>{{ numbers.key }}</dd>
      </div>
      <div>
        <dt>Part</dt>
        <dd>{{ numbers.phase }}</dd>
      </div>
      <template v-if="numbers.mine">
        <div>
          <dt>Since the last input</dt>
          <dd class="num">{{ numbers.mine }}</dd>
        </div>
        <div>
          <dt>Correct</dt>
          <dd class="num">{{ numbers.correct }}</dd>
        </div>
        <div :class="{ 'is-off': numbers.isOff }">
          <dt>Difference</dt>
          <dd class="num">
            {{ numbers.difference
            }}<small v-if="numbers.ms"> {{ numbers.ms }}</small>
          </dd>
        </div>
      </template>
    </dl>
    <div v-if="motion && !stage" class="motion">
      <table>
        <thead>
          <tr>
            <th>Motion</th>
            <th>You</th>
            <th>Best</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(note, index) in motion.notes"
            :key="index"
            :class="{ 'is-off': note.extra > 0 }"
          >
            <td>{{ note.name }}</td>
            <td class="num">{{ note.frames }}</td>
            <td class="num">{{ note.best }}</td>
          </tr>
        </tbody>
      </table>
      <p>{{ motion.verdict }}</p>
    </div>
  </div>
</template>

<style scoped lang="scss">
.panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 14px;
  overflow-y: auto;
  background: var(--surface);
  border-inline: 1px solid var(--line);
  font-size: 15px;
  line-height: 1.4;
}
h3 {
  margin: 0;
  font: 700 22px/1.15 var(--condensed);
}
.bad {
  color: var(--wrong);
}
p {
  margin: 0;
}
.fix {
  padding-top: 8px;
  border-top: 1px solid var(--line);
  color: var(--correct);
  font-weight: 600;
}
.actions {
  display: grid;
  gap: 6px;
}
.steps {
  display: flex;
  margin: 0;
  padding: 0;
  list-style: none;
  font: 600 14px/1 var(--condensed);
  color: var(--muted);
  li {
    flex: 1;
    padding: 0 0 6px;
    border-bottom: 3px solid var(--line);
  }
  .is-done {
    border-color: var(--correct);
  }
  .is-now {
    color: var(--text);
    border-color: var(--accent);
  }
}
.turn {
  padding: 5px 10px;
  border-radius: 3px;
  background: var(--wrong);
  color: #11161a;
  font: 700 17px/1.2 var(--condensed);
  &.is-right {
    background: var(--correct);
  }
}
.drill {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
  li {
    min-width: 52px;
    padding: 10px;
    border: 2px solid var(--line-strong);
    border-radius: var(--radius);
    text-align: center;
    font: 700 22px/1 var(--condensed);
  }
  .is-now {
    border-color: var(--accent);
  }
  .is-done {
    border-color: var(--correct);
    background: var(--correct);
    color: #11161a;
  }
}
.numbers {
  display: grid;
  gap: 0;
  margin: 0;
  font: 500 15px/1.3 var(--condensed);
  div {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    padding: 4px 0;
    border-top: 1px solid var(--line);
  }
  dt {
    color: var(--muted);
  }
  dd {
    margin: 0;
    text-align: right;
    font-weight: 600;
  }
  .is-off dd {
    color: var(--hold);
  }
  small {
    color: var(--muted);
  }
}
table {
  width: 100%;
  border-collapse: collapse;
  font: 500 15px/1.3 var(--condensed);
  th {
    text-align: right;
    font-weight: 500;
    color: var(--muted);
  }
  td {
    padding: 3px 0;
    border-top: 1px solid var(--line);
    text-align: right;
  }
  td:first-child,
  th:first-child {
    text-align: left;
  }
  .is-off td {
    color: var(--wrong);
    font-weight: 700;
  }
}
.motion {
  display: grid;
  gap: 6px;
  p {
    font-weight: 600;
  }
}
</style>
