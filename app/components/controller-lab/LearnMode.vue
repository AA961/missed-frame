<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { drillFor } from "@/engine/analytics/analytics";
import { MISTAKE_NAMES } from "@/engine/coaching/explain";
import { FingerWords } from "@/engine/coaching/fingerCoach";
import { sequenceOf } from "@/engine/execution/sequence";
import { fingerName } from "@/engine/hands/fingerAssignment";
import type { MistakeCode, RepResult } from "@/types/result";
import type { Side } from "@/types/input";
import type { ModeId } from "@/techniques/modes";
import { notesFor } from "@/techniques/library";
import { PHASES, conditionsOf } from "@/techniques/phases";
import { useBorrowedSettings } from "@/composables/useBorrowedSettings";
import { useLab } from "@/composables/useLab";
import { useTrainer } from "@/composables/useTrainer";
import { useSettings } from "@/stores/settings";
import { useTraining } from "@/stores/training";
import AppIcon from "@/components/ui/AppIcon.vue";
import CompareMode from "./CompareMode.vue";
import PractiseMode from "./PractiseMode.vue";
import WatchMode from "./WatchMode.vue";

/** Ten phases from "what is this" to "both sides at full speed". Every phase can be opened at any time. */
const lab = useLab();
const trainer = useTrainer();
const training = useTraining();
const settings = useSettings();
const { state } = settings;
useBorrowedSettings();

const home = ref(state.techniqueId);
const technique = computed(
  () =>
    settings.available.find((item) => item.id === home.value) ??
    lab.technique.value,
);
/** The demo already fits the controller, so its method decides which advice is right. */
const notes = computed(() => notesFor(technique.value, lab.demo.value.route));
const key = computed(() => home.value);
const reached = computed(() => state.lab.phases[key.value] ?? 0);
const current = ref(Math.min(PHASES.length, reached.value + 1));
const phase = computed(() => PHASES[current.value - 1]);

// The demo is borrowed as well, so the speed of the Watch page stays as it was.
const { rate, hasFreeze, view } = lab.lab;
onBeforeUnmount(() => {
  Object.assign(lab.lab, { rate, hasFreeze, view });
  lab.player.value.dwellMs = 0;
  state.techniqueId = home.value;
});

// Test parts of the last phase
interface Part {
  id: string;
  name: string;
  techniqueId: string;
  side: Side;
}
const parts = computed<Part[]>(() => {
  const own = technique.value;
  return [
    { id: "p1", name: "On the left", techniqueId: own.id, side: "p1" },
    { id: "p2", name: "On the right", techniqueId: own.id, side: "p2" },
    ...conditionsOf(own, settings.available).map((item): Part => ({
      id: item.id,
      name: item.name,
      techniqueId: item.id,
      side: "p1",
    })),
  ];
});
const passed = ref<string[]>([]);
const part = ref(0);
const activePart = computed(() => parts.value[part.value] ?? parts.value[0]);

const clean = ref(0);
const enter = (): void => {
  clean.value = 0;
  lastResult = trainer.session.value.results.at(-1) ?? null;
  const { setup, kind } = phase.value;
  if (kind === "test") {
    state.techniqueId = activePart.value.techniqueId;
    state.side = activePart.value.side;
  } else if (state.techniqueId !== home.value) state.techniqueId = home.value;
  if (setup) {
    Object.assign(state, {
      mode: setup.mode,
      isTimed: setup.isTimed,
      speed: setup.speed,
      hasGuide: setup.hasGuide,
    });
    state.autoSpeed.isOn = setup.isSpeedingUp ?? false;
    Object.assign(state.autoSpeed, { after: 4, step: 0.05 });
    state.metronome.isOn = setup.isSpeedingUp ?? false;
  } else state.metronome.isOn = false;
  if (kind === "watch" || kind === "read") {
    Object.assign(lab.lab, {
      rate: phase.value.rate,
      hasFreeze: false,
      view: phase.value.id === 2 ? "gameBoth" : "both",
    });
    dwell();
    lab.touch((player) => player.restart());
  } else lab.lab.view = "both";
};
const dwell = (): void => {
  lab.player.value.dwellMs = phase.value.dwellMs ?? 0;
};
watch(lab.player, dwell);
let lastResult: RepResult | null = null;
watch([current, part], enter, { immediate: true });
// Another technique from the list at the top starts at its own phase.
watch(
  () => state.techniqueId,
  (id) => {
    if (
      id === home.value ||
      (phase.value.kind === "test" && id === activePart.value.techniqueId)
    )
      return;
    home.value = id;
    part.value = 0;
    passed.value = [];
    const next = Math.min(PHASES.length, (state.lab.phases[id] ?? 0) + 1);
    if (next === current.value) enter();
    else current.value = next;
  },
);

const finish = (): void => {
  if (phase.value.id > reached.value)
    state.lab.phases[key.value] = phase.value.id;
};
const goal = computed(() => phase.value.goal ?? 0);
const isDone = computed(() =>
  phase.value.kind === "test"
    ? parts.value.every((item) => passed.value.includes(item.id))
    : goal.value > 0 && clean.value >= goal.value,
);
watch(
  () => trainer.version.value,
  () => {
    if (!goal.value) return;
    const last = trainer.session.value.results.at(-1) ?? null;
    if (!last || last === lastResult) return;
    lastResult = last;
    clean.value = last.isOk
      ? clean.value + 1
      : phase.value.isStreak
        ? 0
        : clean.value;
    if (clean.value < goal.value) return;
    if (
      phase.value.kind === "test" &&
      !passed.value.includes(activePart.value.id)
    ) {
      passed.value.push(activePart.value.id);
      const next = parts.value.findIndex(
        (item) => !passed.value.includes(item.id),
      );
      if (next >= 0) queueMicrotask(() => (part.value = next));
    }
    if (isDone.value) finish();
  },
);
const go = (id: number): void => {
  if (phase.value.goal === undefined) finish();
  current.value = Math.max(1, Math.min(PHASES.length, id));
};

// First phase: the technique in words
const words = computed(() => new FingerWords(lab.setup.value));
const steps = computed(() =>
  sequenceOf(lab.demo.value.execution, lab.setup.value),
);
const fingersUsed = computed(() =>
  [
    ...new Set(
      steps.value.flatMap((cell) =>
        cell.keys.flatMap((item) => (item.finger ? [item.finger] : [])),
      ),
    ),
  ].map((finger) => {
    const texts = [
      ...new Set(
        steps.value.flatMap((cell) =>
          cell.keys
            .filter((item) => item.finger === finger)
            .map((item) => item.text),
        ),
      ),
    ];
    return { finger: fingerName(finger), keys: texts.join(" and ") };
  }),
);

// Ninth phase: what keeps going wrong
const REVIEW_COUNT = 60;
const review = computed(() => {
  const mine = training.attempts
    .filter((item) => item.techniqueId === home.value)
    .slice(-REVIEW_COUNT);
  const counts = new Map<MistakeCode, number>();
  for (const item of mine)
    if (item.code) counts.set(item.code, (counts.get(item.code) ?? 0) + 1);
  const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 3);
  return {
    total: mine.length,
    clean: mine.filter((item) => item.isOk).length,
    top,
  };
});
const drill = (code: MistakeCode): void => {
  const action = drillFor(code, home.value);
  finish();
  trainer.loadTechnique(action.techniqueId, {
    mode: action.mode as ModeId,
    isTimed: action.isTimed,
    speed: action.speed,
    shouldStay: true,
  });
  lab.mode.value = "practise";
};
</script>

<template>
  <div class="learn">
    <aside>
      <ol>
        <li v-for="item in PHASES" :key="item.id">
          <button
            type="button"
            :aria-current="item.id === current ? 'step' : undefined"
            @click="go(item.id)"
          >
            <span class="mark" :class="{ 'is-done': item.id <= reached }"
              ><AppIcon
                v-if="item.id <= reached"
                name="check"
                :size="14"
              /><template v-else>{{ item.id }}</template></span
            >{{ item.name }}
          </button>
        </li>
      </ol>
    </aside>
    <div class="main">
      <header>
        <div class="text">
          <h2>{{ phase.name }}</h2>
          <p>{{ phase.text }}</p>
        </div>
        <div v-if="phase.kind === 'test'" class="parts">
          <button
            v-for="(item, index) in parts"
            :key="item.id"
            type="button"
            class="btn is-small"
            :class="{ 'is-on': index === part }"
            @click="part = index"
          >
            <AppIcon
              v-if="passed.includes(item.id)"
              name="check"
              :size="14"
            />{{ item.name }}
          </button>
        </div>
        <div v-if="goal" class="goal" role="status">
          <strong class="num">{{ Math.min(clean, goal) }} of {{ goal }}</strong>
          clean{{ phase.isStreak ? " in a row" : ""
          }}<span class="track"
            ><i :style="{ width: `${Math.min(1, clean / goal) * 100}%` }"
          /></span>
        </div>
        <button
          v-if="current > 1"
          type="button"
          class="btn"
          @click="go(current - 1)"
        >
          Back
        </button>
        <button
          v-if="current < PHASES.length"
          type="button"
          class="btn"
          :class="{ 'is-primary': !goal || isDone }"
          @click="go(current + 1)"
        >
          {{ goal && !isDone ? "Skip" : "Next" }}
        </button>
        <strong v-else-if="isDone" class="won">Mastered</strong>
      </header>
      <div
        class="body"
        :class="{
          'has-notes': phase.kind === 'read' || phase.kind === 'review',
        }"
      >
        <section v-if="phase.kind === 'read'" class="notes">
          <h3>
            {{ technique.name }} <span class="muted">{{ technique.abbr }}</span>
          </h3>
          <p>{{ technique.purpose }}</p>
          <h4>Your fingers</h4>
          <ul class="fingers">
            <li v-for="item in fingersUsed" :key="item.finger">
              <b>{{ item.keys }}</b> {{ item.finger }}
            </li>
          </ul>
          <h4>Step by step</h4>
          <ol class="steps">
            <li v-for="(cell, index) in steps" :key="index">
              {{ cell.sentence }}
            </li>
          </ol>
          <template v-if="notes.tips.length"
            ><h4>Good to know</h4>
            <p v-for="tip in notes.tips" :key="tip">{{ tip }}</p></template
          >
          <template v-if="notes.mistakes.length"
            ><h4>Usual mistakes</h4>
            <ul>
              <li v-for="item in notes.mistakes" :key="item">{{ item }}</li>
            </ul></template
          >
          <p v-if="words.hasMover" class="muted">
            On this controller one
            {{
              lab.setup.value.device.lever
                ? "hand moves the lever"
                : "thumb gives all directions"
            }}.
          </p>
        </section>
        <section v-else-if="phase.kind === 'review'" class="notes">
          <h3>What to work on</h3>
          <p v-if="!review.total">
            There is no attempt yet. Finish phase 4 or 5 first.
          </p>
          <p v-else>
            {{ review.clean }} of your last {{ review.total }} tries were clean.
          </p>
          <ul v-if="review.top.length" class="top">
            <li v-for="([code, count], index) in review.top" :key="code">
              <b>{{ MISTAKE_NAMES[code] }}</b>
              <span class="num muted"
                >{{ count }} {{ count === 1 ? "time" : "times" }}</span
              ><button
                type="button"
                class="btn is-small"
                :class="{ 'is-primary': index === 0 }"
                @click="drill(code)"
              >
                Drill it
              </button>
            </li>
          </ul>
          <p v-else-if="review.total">
            No mistake comes back again and again. Move on.
          </p>
        </section>
        <CompareMode v-if="phase.kind === 'review'" class="view"
          ><slot
        /></CompareMode>
        <PractiseMode
          v-else-if="phase.kind === 'play' || phase.kind === 'test'"
          :key="phase.id"
          class="view"
          :has-guide-hands="phase.setup?.hasGuide"
          is-fixed
          ><slot
        /></PractiseMode>
        <WatchMode
          v-else
          class="view"
          :has-rows="phase.id === 1"
          :has-sync="phase.id === 3"
          :has-lanes="phase.id === 3"
          ><slot
        /></WatchMode>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.learn {
  display: grid;
  grid-template-columns: 196px minmax(0, 1fr);
  height: 100%;
  min-height: 0;
}
aside {
  overflow-y: auto;
  padding: 8px 0;
  border-right: 1px solid var(--line);
  background: var(--surface);
  ol {
    margin: 0;
    padding: 0;
    list-style: none;
  }
}
aside button {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 42px;
  padding: 0 12px;
  border: 0;
  border-left: 3px solid transparent;
  background: none;
  color: var(--text);
  text-align: left;
  font: 500 17px/1.2 var(--condensed);
  &:hover {
    background: var(--raised);
  }
  &[aria-current] {
    border-color: var(--accent);
    background: var(--raised);
    font-weight: 700;
  }
}
.mark {
  flex: none;
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 1px solid var(--line-strong);
  font: 600 14px/1 var(--condensed);
  color: var(--muted);
  &.is-done {
    border-color: var(--correct);
    background: var(--correct);
    color: #11161a;
  }
}
.main {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}
header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 14px;
  padding: 7px 14px;
  border-bottom: 1px solid var(--line);
  background: var(--surface);
}
.text {
  flex: 1;
  min-width: 220px;
  h2 {
    margin: 0;
    font: 700 21px/1.15 var(--condensed);
  }
  p {
    margin: 0;
    color: var(--muted);
    font-size: 15px;
    line-height: 1.35;
  }
}
.goal {
  white-space: nowrap;
  font: 500 15px/1.2 var(--condensed);
  strong {
    font-size: 18px;
  }
  .track {
    display: block;
    width: 150px;
    height: 6px;
    margin-top: 4px;
    border-radius: 3px;
    background: var(--raised);
    overflow: hidden;
  }
  i {
    display: block;
    height: 100%;
    background: var(--correct);
  }
}
.parts {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.won {
  font: 700 20px/1 var(--condensed);
  color: var(--perfect);
}
.body {
  flex: 1;
  display: grid;
  min-height: 0;
  &.has-notes {
    grid-template-columns: 290px minmax(0, 1fr);
  }
}
.view {
  min-width: 0;
}
.notes {
  overflow-y: auto;
  padding: 12px 16px 20px;
  border-right: 1px solid var(--line);
  background: var(--surface);
  font-size: 15px;
  line-height: 1.45;
  h3 {
    margin: 0 0 6px;
    font: 700 21px/1.2 var(--condensed);
  }
  h4 {
    margin: 14px 0 4px;
    font: 600 17px/1.2 var(--condensed);
  }
  p {
    margin: 0 0 6px;
  }
  ul,
  ol {
    margin: 0;
    padding-left: 20px;
  }
}
.fingers,
.top {
  padding: 0 !important;
  list-style: none;
}
.fingers li {
  padding: 3px 0;
  b {
    display: inline-block;
    min-width: 48px;
    font: 700 18px/1 var(--condensed);
  }
}
.top li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  padding: 8px 0;
  border-top: 1px solid var(--line);
  .btn {
    margin-left: auto;
  }
}
@media (max-width: 1000px) {
  .learn {
    grid-template-columns: 1fr;
    grid-template-rows: auto minmax(0, 1fr);
  }
  aside {
    overflow-x: auto;
    padding: 0;
    ol {
      display: flex;
    }
    button {
      white-space: nowrap;
      border-left: 0;
      border-bottom: 3px solid transparent;
    }
  }
  .body.has-notes {
    grid-template-columns: 1fr;
    grid-template-rows: auto minmax(420px, 1fr);
    overflow-y: auto;
  }
  .notes {
    max-height: 260px;
    border-right: 0;
    border-bottom: 1px solid var(--line);
  }
}
</style>
