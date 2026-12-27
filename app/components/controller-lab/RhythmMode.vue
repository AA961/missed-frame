<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { RhythmTracker, type RhythmCounts } from "@/engine/analytics/rhythm";
import { explainWithFingers, FingerWords } from "@/engine/coaching/fingerCoach";
import { MISTAKE_NAMES } from "@/engine/coaching/explain";
import type { RelEvent } from "@/types/input";
import type { RepResult } from "@/types/result";
import { useBorrowedSettings } from "@/composables/useBorrowedSettings";
import { useLab } from "@/composables/useLab";
import { isLabPlaying } from "@/composables/useLabKeys";
import { useLiveHands } from "@/composables/useLiveHands";
import { sharedRig } from "@/composables/useStageControls";
import { useTrainer } from "@/composables/useTrainer";
import { useSettings } from "@/stores/settings";
import { notesFor } from "@/techniques/library";
import AppIcon from "@/components/ui/AppIcon.vue";
import FingerLanes from "./FingerLanes.vue";
import LabView from "./LabView.vue";

/** Finger exercises with one lane for each finger. */
const lab = useLab();
const trainer = useTrainer();
const settings = useSettings();
const { state } = settings;
const hands = useLiveHands();

type Pace = "own" | "beat" | "faster" | "ghost" | "memory";
type Beat = "both" | "see" | "hear" | "none";
const PACES: { id: Pace; name: string; note: string }[] = [
  { id: "own", name: "Your own pace", note: "The lanes wait for you." },
  { id: "beat", name: "Steady beat", note: "The lanes keep running." },
  {
    id: "faster",
    name: "Getting faster",
    note: "Speeds up after ten clean rounds.",
  },
  { id: "ghost", name: "Follow the ghost", note: "Play along with the demo." },
  { id: "memory", name: "From memory", note: "Cues and hints are hidden." },
];
const BEATS: { id: Beat; name: string }[] = [
  { id: "both", name: "See and hear" },
  { id: "see", name: "See only" },
  { id: "hear", name: "Hear only" },
  { id: "none", name: "Silent" },
];
const pace = ref<Pace>("own");
const beat = ref<Beat>("both");
const drills = computed(() =>
  settings.available.filter(
    (item) =>
      item.category === "fingers" ||
      item.id === "diagonalDrill" ||
      item.id === "syncDrill",
  ),
);
const others = computed(() =>
  settings.available.filter((item) =>
    ["kbd", "wavedash", "ewgf", "crouchDash"].includes(item.id),
  ),
);

useBorrowedSettings();
const apply = (): void => {
  state.isTimed = false;
  state.mode = pace.value === "ghost" ? "follow" : "rhythm";
  state.hasGuide = pace.value !== "memory";
  state.autoSpeed.isOn = pace.value === "faster";
  const isRunningBeat =
    pace.value === "beat" || pace.value === "faster" || pace.value === "ghost";
  Object.assign(state.metronome, {
    isOn: isRunningBeat || beat.value === "hear",
    source: "technique",
    hasSound: beat.value === "both" || beat.value === "hear",
  });
};
watch([pace, beat], apply);
onMounted(() => {
  trainer.closeReplay();
  trainer.endGoals();
  if (
    !drills.value.some((item) => item.id === state.techniqueId) &&
    !others.value.some((item) => item.id === state.techniqueId)
  )
    state.techniqueId = "fingerHold";
  apply();
  isLabPlaying.value = true;
  trainer.inputListeners.add(onInput);
});
onBeforeUnmount(() => {
  isLabPlaying.value = false;
  trainer.inputListeners.delete(onInput);
  if (trainer.session.value.isRunning) trainer.stop();
});

// Counting
let tracker = new RhythmTracker();
const counts = ref<RhythmCounts>(tracker.counts);
let lastResult: RepResult | null = null;
const onInput = (event: RelEvent): void => {
  if (event.isDown && trainer.session.value.isRunning) tracker.press(event.t);
};
const reset = (): void => {
  tracker = new RhythmTracker();
  counts.value = tracker.counts;
};
watch(
  () => trainer.version.value,
  () => {
    const last = trainer.session.value.results.at(-1) ?? null;
    if (last && last !== lastResult) {
      lastResult = last;
      tracker.add(last);
      const key = `${state.techniqueId}/${state.side}`;
      if (tracker.counts.longest > (state.lab.bestRhythm[key] ?? 0))
        state.lab.bestRhythm[key] = tracker.counts.longest;
    }
    counts.value = tracker.counts;
  },
);
watch(() => [state.techniqueId, state.side], reset);
const best = computed(
  () => state.lab.bestRhythm[`${state.techniqueId}/${state.side}`] ?? 0,
);

// Tempo
const FRAMES_PER_MINUTE = 3600;
const cycle = computed(() => {
  const { execution } = hands.source.value;
  return execution.cycle || Math.max(1, execution.steps.at(-1)?.end ?? 30);
});
const bpm = computed({
  get: () => Math.round((FRAMES_PER_MINUTE * state.speed) / cycle.value),
  set: (value) =>
    (state.speed = clampSpeed((value * cycle.value) / FRAMES_PER_MINUTE)),
});
const frames = computed({
  get: () => Math.round(cycle.value / state.speed),
  set: (value) => (state.speed = clampSpeed(cycle.value / Math.max(1, value))),
});
const clampSpeed = (value: number): number =>
  Math.round(Math.max(0.1, Math.min(1.2, value)) * 1000) / 1000;

const isRunning = computed(
  () => (void trainer.version.value, trainer.session.value.isRunning),
);
const words = computed(() => new FingerWords(hands.setup.value));
const message = computed(() => {
  void trainer.version.value;
  const { outcome } = trainer.session.value;
  if (outcome?.type === "rep" && outcome.result.mistake)
    return {
      tone: "bad",
      title: words.value.hasMover
        ? trainer.adviceFor(outcome.result).title
        : MISTAKE_NAMES[outcome.result.mistake.code],
      text: explainWithFingers(outcome.result.mistake, hands.setup.value).fix,
    };
  if (isRunning.value && hands.next.value)
    return {
      tone: "",
      title: "Next",
      text: words.value.move(hands.next.value.before, hands.next.value.mask),
    };
  return {
    tone: "",
    title: lab.technique.value.name,
    text:
      notesFor(lab.technique.value, hands.fit.value.route).tips[0] ??
      lab.technique.value.purpose,
  };
});
const COUNTS = computed(() => {
  const { clean, overlaps, releases, missed, longest, interval, steadiness } =
    counts.value;
  return [
    { name: "Clean rounds", value: clean },
    {
      name: "Longest run",
      value: longest,
      note: best.value ? `best ${best.value}` : "",
    },
    { name: "Overlaps", value: overlaps, isBad: overlaps > 0 },
    { name: "Dropped holds", value: releases, isBad: releases > 0 },
    { name: "Missed inputs", value: missed, isBad: missed > 0 },
    {
      name: "Press gap",
      value: interval === null ? "–" : `${Math.round(interval)} ms`,
    },
    {
      name: "Steady rhythm",
      value: steadiness === null ? "–" : `${Math.round(steadiness * 100)}%`,
    },
  ];
});
</script>

<template>
  <div class="rhythm">
    <aside>
      <h2>Finger drills</h2>
      <ul>
        <li v-for="item in drills" :key="item.id">
          <button
            type="button"
            :aria-pressed="state.techniqueId === item.id"
            @click="state.techniqueId = item.id"
          >
            {{ item.name }}
          </button>
        </li>
      </ul>
      <h2>Techniques</h2>
      <ul>
        <li v-for="item in others" :key="item.id">
          <button
            type="button"
            :aria-pressed="state.techniqueId === item.id"
            @click="state.techniqueId = item.id"
          >
            {{ item.name }}
          </button>
        </li>
      </ul>
    </aside>
    <div class="main">
      <div class="stage">
        <LabView
          :read="hands.readMine"
          :execution="hands.source.value.execution"
          :rig="sharedRig"
          label="Your hands, live"
        />
        <slot />
        <p
          class="say"
          :class="message.tone && `is-${message.tone}`"
          role="status"
        >
          <b>{{ message.title }}</b> {{ message.text }}
        </p>
      </div>
      <div class="controls">
        <button
          type="button"
          class="btn"
          :class="{ 'is-primary': !isRunning }"
          @click="trainer.toggle()"
        >
          <AppIcon :name="isRunning ? 'stop' : 'play'" />{{
            isRunning ? "Stop" : "Start"
          }}
        </button>
        <label
          >Pace
          <select v-model="pace" class="field">
            <option v-for="item in PACES" :key="item.id" :value="item.id">
              {{ item.name }}
            </option>
          </select></label
        >
        <label
          >Beat
          <select v-model="beat" class="field">
            <option v-for="item in BEATS" :key="item.id" :value="item.id">
              {{ item.name }}
            </option>
          </select></label
        >
        <label
          >Rounds a minute
          <input
            v-model.lazy.number="bpm"
            type="number"
            class="field number"
            min="5"
            max="600"
            step="5"
        /></label>
        <label
          >Frames each round
          <input
            v-model.lazy.number="frames"
            type="number"
            class="field number"
            min="4"
            max="600"
        /></label>
        <span class="muted note">{{
          PACES.find((item) => item.id === pace)?.note
        }}</span>
        <button
          type="button"
          class="btn is-quiet is-small reset"
          @click="reset"
        >
          Reset counts
        </button>
      </div>
      <dl class="counts">
        <div
          v-for="item in COUNTS"
          :key="item.name"
          :class="{ 'is-bad': item.isBad }"
        >
          <dt>{{ item.name }}</dt>
          <dd class="num">
            {{ item.value }}<small v-if="item.note"> {{ item.note }}</small>
          </dd>
        </div>
      </dl>
      <FingerLanes
        class="lanes"
        :has-beat="beat === 'both' || beat === 'see'"
        :is-hidden="pace === 'memory'"
      />
    </div>
  </div>
</template>

<style scoped lang="scss">
.rhythm {
  display: grid;
  grid-template-columns: 232px minmax(0, 1fr);
  height: 100%;
  min-height: 0;
}
aside {
  overflow-y: auto;
  padding: 10px 0;
  border-right: 1px solid var(--line);
  background: var(--surface);
  h2 {
    margin: 8px 14px 4px;
    font: 600 15px/1.3 var(--condensed);
    color: var(--muted);
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
}
aside button {
  width: 100%;
  padding: 8px 14px;
  border: 0;
  border-left: 3px solid transparent;
  background: none;
  color: var(--text);
  text-align: left;
  font: 500 16px/1.25 var(--condensed);
  &:hover {
    background: var(--raised);
  }
  &[aria-pressed="true"] {
    border-color: var(--accent);
    background: var(--raised);
    font-weight: 700;
  }
}
.main {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}
.stage {
  position: relative;
  flex: 1;
  min-height: 160px;
  overflow: hidden;
}
.say {
  position: absolute;
  left: 50%;
  bottom: 10px;
  translate: -50% 0;
  max-width: 92%;
  margin: 0;
  padding: 6px 16px;
  border-radius: var(--radius);
  background: color-mix(in srgb, var(--surface) 92%, transparent);
  font: 500 20px/1.3 var(--condensed);
  text-align: center;
  pointer-events: none;
  b {
    margin-right: 6px;
  }
  &.is-bad b {
    color: var(--wrong);
  }
}
.controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 14px;
  padding: 6px 12px;
  border-top: 1px solid var(--line);
  background: var(--surface);
  font-size: 15px;
  label {
    display: flex;
    align-items: center;
    gap: 6px;
    white-space: nowrap;
  }
  .field {
    min-height: 32px;
  }
}
.number {
  width: 68px;
}
.note {
  font-size: 14px;
}
@media (max-width: 1500px) {
  .note {
    display: none;
  }
}
.reset {
  margin-left: auto;
}
.counts {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  margin: 0;
  border-top: 1px solid var(--line);
  background: var(--surface);
  div {
    padding: 5px 12px;
    border-right: 1px solid var(--line);
  }
  dt {
    font: 500 14px/1.2 var(--condensed);
    color: var(--muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  dd {
    margin: 0;
    font: 700 22px/1.15 var(--condensed);
  }
  small {
    margin-left: 5px;
    font-size: 14px;
    font-weight: 500;
    color: var(--muted);
  }
  .is-bad dd {
    color: var(--wrong);
  }
}
.lanes {
  flex: none;
  height: clamp(120px, 24vh, 210px);
  border-top: 1px solid var(--line);
}
@media (max-width: 900px) {
  .rhythm {
    grid-template-columns: 1fr;
    grid-template-rows: auto minmax(0, 1fr);
  }
  aside {
    display: flex;
    overflow-x: auto;
    padding: 0;
    h2 {
      display: none;
    }
    ul {
      display: flex;
    }
    button {
      white-space: nowrap;
      border-left: 0;
      border-bottom: 3px solid transparent;
    }
  }
  .counts {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    div {
      padding: 5px 8px;
    }
  }
  .stage {
    min-height: 220px;
  }
  .say {
    bottom: 4px;
    font-size: 16px;
  }
}
</style>
