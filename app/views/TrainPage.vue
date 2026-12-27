<script setup lang="ts">
import { computed, ref } from "vue";
import { recommend, type Recommendation } from "@/engine/analytics/analytics";
import { MISTAKE_NAMES } from "@/engine/coaching/explain";
import { CHALLENGES, type Challenge } from "@/techniques/challenges";
import { CHARACTER_INFO } from "@/techniques/library";
import type { ModeId } from "@/techniques/modes";
import {
  blockLabel,
  buildSession,
  ELECTRIC_LEVELS,
  PLAN_LENGTHS,
  PROGRESSION,
  type Plan,
} from "@/techniques/plans";
import { ask } from "@/composables/useConfirm";
import { useTrainer } from "@/composables/useTrainer";
import { useSettings } from "@/stores/settings";
import { useTraining } from "@/stores/training";
import PlanEditor from "@/components/PlanEditor.vue";
import AppIcon from "@/components/ui/AppIcon.vue";

const trainer = useTrainer();
const settings = useSettings();
const training = useTraining();
const { state } = settings;

const hasElectric = computed(() => state.character !== "generic");
const minutes = ref<number>(15);
const session = computed(() => buildSession(minutes.value, hasElectric.value));
const editing = ref<Plan | null>(null);
const ignored = ref(new Set<string>());
const advice = computed(() =>
  recommend(
    training.attempts,
    settings.nameOf,
    (code) => MISTAKE_NAMES[code],
  ).filter((item) => !ignored.value.has(item.id)),
);

const accept = ({ action }: Recommendation): void =>
  trainer.loadTechnique(action.techniqueId, {
    mode: action.mode as ModeId | undefined,
    isTimed: action.isTimed,
    speed: action.speed,
    side: action.side,
  });
const ignore = (id: string): void => {
  ignored.value = new Set([...ignored.value, id]);
};
const startChallenge = (challenge: Challenge): void => {
  trainer.chooseChallenge(challenge);
  trainer.page.value = "practice";
};
const bestOf = (id: string): string => {
  const best = state.bests[`challenge/${id}`];
  return best === undefined ? "" : `Best ${best}`;
};
const wants = (challenge: Challenge): string =>
  challenge.characters && !challenge.characters.includes(state.character)
    ? `, loads ${CHARACTER_INFO[challenge.characters[0]].name}`
    : "";

const newPlan = (from?: Plan): void => {
  editing.value = {
    id: `plan-${Date.now().toString(36)}`,
    name: from ? `${from.name}, my version` : "",
    summary: "Your own session.",
    blocks: from
      ? (JSON.parse(JSON.stringify(from.blocks)) as Plan["blocks"])
      : [],
    isRepeating: false,
  };
};
const savePlan = (plan: Plan): void => {
  const index = state.customPlans.findIndex((item) => item.id === plan.id);
  if (index >= 0) state.customPlans[index] = plan;
  else state.customPlans.push(plan);
  editing.value = null;
};
const removePlan = async (plan: Plan): Promise<void> => {
  const answer = await ask({
    title: `Delete ${plan.name}?`,
    text: "The session is lost. Your statistics stay.",
    choices: [{ id: "yes", name: "Delete session", isDanger: true }],
  });
  if (answer === "yes")
    state.customPlans = state.customPlans.filter((item) => item.id !== plan.id);
};
const doneOn = (id: string): string =>
  state.finishedPlans[id]
    ? `Done ${new Date(state.finishedPlans[id]).toLocaleDateString(undefined, { day: "numeric", month: "short" })}`
    : "";
</script>

<template>
  <main class="page">
    <h1>Challenges and sessions</h1>

    <section v-if="advice.length">
      <h2>From your own numbers</h2>
      <ul class="list">
        <li v-for="item in advice" :key="item.id">
          <span>{{ item.text }}</span><span class="row"
            ><button
              type="button"
              class="btn is-small is-primary"
              @click="accept(item)"
            >
              {{ item.button }}</button
            ><button
              type="button"
              class="btn is-small is-quiet"
              @click="ignore(item.id)"
            >
              Not now
            </button></span
          >
        </li>
      </ul>
    </section>

    <section>
      <div class="head">
        <h2>Today's session</h2>
        <button type="button" class="btn is-small" @click="newPlan()">
          <AppIcon name="plus" :size="14" />Build your own
        </button>
      </div>
      <div class="row lengths">
        <button
          v-for="length in PLAN_LENGTHS"
          :key="length"
          type="button"
          class="btn"
          :class="{ 'is-on': minutes === length }"
          :aria-pressed="minutes === length"
          @click="minutes = length"
        >
          {{ length }} min
        </button>
        <label class="row"
          >or<input
            v-model.number="minutes"
            type="number"
            min="3"
            max="120"
            class="field custom"
            aria-label="Minutes"
          />minutes</label
        >
      </div>
      <ol class="blocks">
        <li v-for="(block, index) in session.blocks" :key="index">
          {{ blockLabel(block, settings.nameOf) }}
        </li>
      </ol>
      <div class="row">
        <button
          type="button"
          class="btn is-primary"
          :disabled="!(minutes >= 3)"
          @click="trainer.startPlan(session)"
        >
          <AppIcon name="play" />Start {{ minutes }} minutes</button
        ><button type="button" class="btn" @click="newPlan(session)">
          Change it first
        </button>
      </div>
      <PlanEditor
        v-if="editing"
        :key="editing.id"
        :plan="editing"
        class="spaced"
        @save="savePlan"
        @cancel="editing = null"
      />
      <ul v-if="state.customPlans.length" class="list spaced">
        <li v-for="plan in state.customPlans" :key="plan.id">
          <span
            ><b>{{ plan.name }}</b
            ><br /><span class="label">{{
              plan.blocks
                .map((block) => blockLabel(block, settings.nameOf))
                .join(", ")
            }}</span></span
          >
          <span class="row"
            ><button
              type="button"
              class="btn is-small"
              @click="trainer.startPlan(plan)"
            >
              Start</button
            ><button
              type="button"
              class="btn is-small is-quiet"
              @click="editing = plan"
            >
              Edit</button
            ><button
              type="button"
              class="btn is-small is-quiet"
              @click="removePlan(plan)"
            >
              Delete
            </button></span
          >
        </li>
      </ul>
    </section>

    <section>
      <h2>Challenges</h2>
      <ul class="list">
        <li v-for="item in CHALLENGES" :key="item.id">
          <span
            ><AppIcon
              v-if="state.bests[`challenge/${item.id}/won`]"
              name="check"
              :size="17"
              class="won"
            />{{ item.name
            }}<span class="label"
              >{{ item.isTimed ? ", timing on, full speed" : ""
              }}{{ wants(item) }}</span
            ></span
          >
          <span class="row"
            ><span class="label num">{{ bestOf(item.id) }}</span
            ><button
              type="button"
              class="btn is-small"
              @click="startChallenge(item)"
            >
              Start
            </button></span
          >
        </li>
      </ul>
    </section>

    <div class="columns">
      <section
        v-for="ladder in [
          { name: 'Ten steps, first inputs to no help', plans: PROGRESSION },
          { name: 'Ten electric levels', plans: ELECTRIC_LEVELS },
        ]"
        :key="ladder.name"
      >
        <h2>{{ ladder.name }}</h2>
        <ul class="list">
          <li v-for="plan in ladder.plans" :key="plan.id">
            <span
              ><AppIcon
                v-if="state.finishedPlans[plan.id]"
                name="check"
                :size="17"
                class="won"
              /><b>{{ plan.name }}</b
              ><br /><span class="label"
                >{{ plan.summary }} {{ doneOn(plan.id) }}</span
              ></span
            >
            <button
              type="button"
              class="btn is-small"
              @click="trainer.startPlan(plan)"
            >
              Start
            </button>
          </li>
        </ul>
      </section>
    </div>
  </main>
</template>

<style scoped lang="scss">
section {
  margin-top: 30px;
}
.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.lengths {
  margin: 12px 0;
}
.custom {
  width: 74px;
}
.blocks {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 14px;
  li {
    padding: 4px 11px;
    border-radius: 3px;
    background: var(--raised);
    font: 600 15px/1.5 var(--condensed);
  }
}
.spaced {
  margin-top: 18px;
}
.list {
  margin-top: 10px;
  border-top: 1px solid var(--line);
  li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    min-height: 46px;
    padding: 7px 0;
    border-bottom: 1px solid var(--line);
    > :last-child {
      flex: none;
    }
  }
}
.won {
  color: var(--correct);
  vertical-align: -3px;
  margin-right: 6px;
}
.columns {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr));
  gap: 0 48px;
}
@media (max-width: 560px) {
  .list li {
    align-items: flex-start;
  }
}
</style>
