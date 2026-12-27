<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted } from "vue";
import { explainWithFingers, FingerWords } from "@/engine/coaching/fingerCoach";
import { MISTAKE_NAMES } from "@/engine/coaching/explain";
import { useControllers } from "@/composables/useControllers";
import { useLab } from "@/composables/useLab";
import { isLabPlaying } from "@/composables/useLabKeys";
import { useLiveHands } from "@/composables/useLiveHands";
import {
  areCamerasLinked,
  secondRig,
  sharedRig,
} from "@/composables/useStageControls";
import { useTrainer } from "@/composables/useTrainer";
import { useSettings } from "@/stores/settings";
import AppIcon from "@/components/ui/AppIcon.vue";
import ArenaView from "@/components/practice/ArenaView.vue";
import LaneView from "@/components/practice/LaneView.vue";
import LabView from "./LabView.vue";
import SyncPanel, { type SyncInfo } from "./SyncPanel.vue";

/** Real input with the player's own hands on screen. The first key starts it. */
const { hasGuideHands = true, isFixed = false } = defineProps<{
  /** Off when the technique has to be done from memory. */
  hasGuideHands?: boolean;
  /** Speed and timing belong to the exercise around this. */
  isFixed?: boolean;
}>();
const lab = useLab();
const trainer = useTrainer();
const controllers = useControllers();
const { state } = useSettings();
const hands = useLiveHands();
const { setup, source, next } = hands;

onMounted(() => {
  trainer.closeReplay();
  trainer.endGoals();
  if (
    !isFixed &&
    (state.mode === "challenge" ||
      state.mode === "custom" ||
      state.mode === "endurance" ||
      state.mode === "free" ||
      state.mode === "reaction")
  )
    trainer.setMode("rhythm");
  isLabPlaying.value = true;
});
onBeforeUnmount(() => {
  isLabPlaying.value = false;
  if (trainer.session.value.isRunning) trainer.stop();
});

const session = computed(() => {
  void trainer.version.value;
  const { isRunning, attempts, successes, streak, outcome, results } =
    trainer.session.value;
  return {
    isRunning,
    attempts,
    successes,
    streak,
    outcome,
    last: results.at(-1) ?? null,
  };
});
const words = computed(() => new FingerWords(setup.value));
const hint = computed(() => {
  if (!session.value.isRunning)
    return "Press the first key and it starts. Your hands follow every press.";
  return next.value ? words.value.move(next.value.before, next.value.mask) : "";
});
const note = computed(() => {
  const { outcome } = session.value;
  if (outcome?.type === "rep") {
    const { result } = outcome;
    if (result.mistake)
      return {
        tone: "bad",
        title: words.value.hasMover
          ? trainer.adviceFor(result).title
          : MISTAKE_NAMES[result.mistake.code],
        text: explainWithFingers(result.mistake, setup.value),
      };
    const praise = trainer.adviceFor(result);
    return {
      tone: "good",
      title: praise.title,
      text: { what: praise.what, fix: "" },
    };
  }
  if (outcome?.type === "chainEnd")
    return {
      tone: "neutral",
      title: "Chain ended",
      text: { what: "You let go. Start again from the opening tap.", fix: "" },
    };
  if (outcome?.type === "wall")
    return {
      tone: "neutral",
      title: "Wall reached",
      text: {
        what: "Reset your position or choose the infinite stage on the Practice page.",
        fix: "",
      },
    };
  if (outcome?.type === "note")
    return {
      tone: "bad",
      title: outcome.title,
      text: { what: outcome.text, fix: "" },
    };
  return null;
});
const electric = computed<SyncInfo | null>(() => {
  const spec = lab.technique.value.electric;
  if (!spec) return null;
  void trainer.version.value;
  const { mask } = trainer.session.value;
  const { last } = session.value;
  const sync = last?.electric ? last.electric.sync : null;
  const isDown = (mask & 2) !== 0;
  const isForward = (mask & 8) !== 0;
  const button = words.value.button(spec.button);
  const isPunch = (mask & (16 << (Number(spec.button) - 1))) !== 0;
  const arrow = words.value.arrow(mask);
  return {
    arrow: arrow === "the middle" ? "N" : arrow,
    isDown,
    isForward,
    moveText:
      isDown && isForward ? "Down-forward is held" : "Ends on down-forward",
    punchText: `${words.value.finger(spec.button).replace("your ", "")} on ${button}`,
    punchButton: button,
    isPunch,
    delta: sync,
    frame: 0,
    result: last?.electric
      ? last.verdict === "perfectElectric"
        ? `Perfect ${spec.electricName}`
        : last.verdict === "electric"
          ? spec.electricName
          : last.isOk
            ? "Wind God Fist"
            : "Not an electric"
      : "Your last try shows here",
  };
});
const hasReplay = computed(
  () => (
    void trainer.version.value,
    trainer.lastRecording.value !== null || trainer.session.value.attempts > 0
  ),
);
const compareNow = (): void => {
  if (trainer.session.value.isRunning) trainer.stop();
  lab.mode.value = "compare";
};
const deviceNote = computed(() =>
  controllers.isOnlyShown.value
    ? `Shown on ${setup.value.device.name}, which is not connected. Follows your keyboard`
    : controllers.source.value === "gamepad"
      ? `Playing on ${controllers.activePad.value?.name ?? "your controller"}`
      : `Playing on ${setup.value.device.name}`,
);
const hasGame = computed(() => lab.lab.view.startsWith("game"));
const only = computed(() =>
  lab.lab.view === "controller" || lab.lab.view === "gameController"
    ? { shown: "none" as const }
    : undefined,
);
const lamp = computed(
  () =>
    ({ good: "is-good", bad: "is-bad", neutral: "" })[
      note.value?.tone ?? "neutral"
    ],
);
</script>

<template>
  <div class="practise">
    <div
      class="stage"
      :class="{
        'is-single': lab.lab.view === 'game' || (!hasGame && !hasGuideHands),
      }"
    >
      <section v-if="hasGame" class="side is-game"><ArenaView /></section>
      <section
        v-if="lab.lab.view !== 'game'"
        class="side"
        aria-label="Your hands"
      >
        <LabView
          :read="hands.readMine"
          :execution="source.execution"
          :rig="sharedRig"
          :hand="only"
          label="Your hands, live"
        />
        <header>
          <h2>You</h2>
          <p>{{ deviceNote }}. Fingers follow your finger plan.</p>
        </header>
      </section>
      <section
        v-if="!hasGame && hasGuideHands"
        class="side"
        aria-label="Correct hands"
      >
        <LabView
          :read="hands.readGuide"
          :execution="source.execution"
          :rig="areCamerasLinked ? sharedRig : secondRig"
          :hand="only"
          label="The correct hands, waiting for your next step"
        />
        <header>
          <h2>Correct</h2>
          <p>
            {{
              session.isRunning
                ? "Waits for your next step."
                : "Shows the technique until you start."
            }}
          </p>
        </header>
      </section>
      <slot />
      <p v-if="hint" class="hint" role="status">{{ hint }}</p>
    </div>
    <SyncPanel v-if="electric" :info="electric" />
    <div class="strip" :class="lamp">
      <button
        type="button"
        class="btn"
        :class="{ 'is-primary': !session.isRunning }"
        @click="trainer.toggle()"
      >
        <AppIcon :name="session.isRunning ? 'stop' : 'play'" />{{
          session.isRunning ? "Stop" : "Start"
        }}
      </button>
      <p class="score num">
        <b>{{ session.streak }}</b> in a row
        <span class="muted"
          >{{ session.successes }} of {{ session.attempts }} clean</span
        >
      </p>
      <div class="note">
        <template v-if="note"
          ><h3>{{ note.title }}</h3>
          <p>
            {{ note.text.what }} <b v-if="note.text.fix">{{ note.text.fix }}</b>
          </p></template
        >
        <p v-else class="muted">The result of every try shows here.</p>
      </div>
      <button v-if="hasReplay" type="button" class="btn" @click="compareNow">
        Compare my hands
      </button>
      <label v-if="!isFixed" class="timing"
        ><input v-model="state.isTimed" type="checkbox" />Judge timing</label
      >
      <span v-if="isFixed" class="timing num"
        >Speed {{ Math.round(state.speed * 100) }}%</span
      >
      <label v-else class="timing"
        >Speed
        <select v-model.number="state.speed" class="field">
          <option
            v-for="value in [0.25, 0.4, 0.5, 0.6, 0.75, 0.9, 1]"
            :key="value"
            :value="value"
          >
            {{ Math.round(value * 100) }}%
          </option>
          <option
            v-if="![0.25, 0.4, 0.5, 0.6, 0.75, 0.9, 1].includes(state.speed)"
            :value="state.speed"
          >
            {{ Math.round(state.speed * 100) }}%
          </option>
        </select></label
      >
    </div>
    <LaneView v-if="hasGuideHands" class="lane" />
  </div>
</template>

<style scoped lang="scss">
.practise {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}
.stage {
  position: relative;
  flex: 1;
  display: grid;
  grid-template-columns: 1fr 1fr;
  min-height: 200px;
  overflow: hidden;
  &.is-single {
    grid-template-columns: 1fr;
  }
}
.side {
  position: relative;
  display: flex;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  & + .side {
    border-left: 1px solid var(--line);
  }
  > :deep(canvas) {
    flex: 1;
    min-width: 0;
  }
}
.side header {
  position: absolute;
  left: 12px;
  top: 10px;
  pointer-events: none;
  padding: 4px 10px;
  border-radius: var(--radius);
  background: color-mix(in srgb, var(--surface) 86%, transparent);
  h2 {
    margin: 0;
    font: 700 20px/1.15 var(--condensed);
  }
  p {
    margin: 0;
    max-width: 250px;
    font-size: 13px;
    line-height: 1.3;
    color: var(--muted);
  }
}
.side + .side header p {
  max-width: 130px;
}
.hint {
  position: absolute;
  left: 50%;
  bottom: 12px;
  translate: -50% 0;
  max-width: min(760px, 92%);
  margin: 0;
  padding: 7px 18px;
  border-radius: var(--radius);
  background: color-mix(in srgb, var(--surface) 92%, transparent);
  text-align: center;
  font: 600 22px/1.3 var(--condensed);
  pointer-events: none;
}
.strip {
  display: flex;
  align-items: center;
  gap: 8px 16px;
  padding: 6px 14px;
  border-top: 3px solid var(--line);
  background: var(--surface);
  min-height: 62px;
  &.is-good {
    border-color: var(--correct);
  }
  &.is-bad {
    border-color: var(--wrong);
  }
}
.score {
  margin: 0;
  white-space: nowrap;
  font: 500 16px/1.2 var(--condensed);
  b {
    font-size: 26px;
  }
  span {
    display: block;
  }
}
.note {
  flex: 1;
  min-width: 0;
  h3,
  p {
    margin: 0;
  }
  h3 {
    font: 700 19px/1.2 var(--condensed);
  }
  p {
    font-size: 15px;
    line-height: 1.35;
  }
}
.timing {
  display: flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
  font-size: 15px;
  .field {
    min-height: 32px;
  }
}
.lane {
  height: clamp(84px, 14vh, 130px);
  flex: none;
}
@media (max-width: 860px) {
  .strip {
    flex-wrap: wrap;
  }
  .note {
    order: 9;
    flex-basis: 100%;
  }
  .stage {
    grid-template-columns: 1fr;
    grid-auto-rows: 1fr;
    min-height: 320px;
  }
  .hint {
    font-size: 18px;
  }
  .side header p {
    display: none;
  }
}
</style>
