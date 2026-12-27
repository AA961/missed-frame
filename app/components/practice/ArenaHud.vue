<script setup lang="ts">
import { computed } from "vue";
import type { RepResult, Verdict } from "@/types/result";
import { explain } from "@/engine/coaching/explain";
import { handsDemo } from "@/composables/useLiveHands";
import { usePracticeView } from "@/composables/usePracticeView";
import { useTrainer } from "@/composables/useTrainer";
import { useSettings } from "@/stores/settings";
import SequenceStrip from "@/components/SequenceStrip.vue";

const trainer = useTrainer();
const { state } = useSettings();
const view = usePracticeView();

const VERDICTS: Record<Verdict, string> = {
  perfect: "Perfect",
  good: "Good",
  early: "Early",
  late: "Late",
  correct: "Correct",
  wgf: "Wind God Fist",
  electric: "Electric",
  perfectElectric: "Perfect electric",
  miss: "Missed",
};
const session = computed(() => {
  void trainer.version.value;
  return trainer.session.value;
});

/** A short word beside the fighter after each rep. */
const popup = computed(() => {
  const { outcome, isRunning } =
    (void trainer.version.value, trainer.session.value);
  if (!outcome || !isRunning || trainer.player.value) return null;
  if (outcome.type === "wall")
    return { key: outcome.at, text: "Wall reached", tone: "neutral" };
  if (outcome.type === "detection")
    return {
      key: outcome.at,
      text: outcome.detection.name,
      tone: outcome.detection.isGood ? "good" : "neutral",
    };
  if (outcome.type === "note")
    return { key: outcome.at, text: outcome.title, tone: "bad" };
  if (outcome.type === "chainEnd") return null;
  return { key: outcome.at, ...wordFor(outcome.result) };
});
const wordFor = (result: RepResult): { text: string; tone: string } => {
  if (result.isOk) {
    const electric = view.value.technique.electric;
    const name =
      result.verdict === "electric" && electric
        ? electric.electricName
        : result.verdict === "wgf" && electric
          ? electric.moveName
          : VERDICTS[result.verdict];
    return {
      text: name,
      tone:
        result.verdict === "perfectElectric"
          ? "gold"
          : result.verdict === "electric"
            ? "electric"
            : "good",
    };
  }
  const { mistake } = result;
  const delta = mistake?.deltaFrames;
  if (
    delta &&
    (mistake.code === "timingEarly" ||
      mistake.code === "timingLate" ||
      mistake.code === "attackEarly" ||
      mistake.code === "attackLate")
  ) {
    const word = delta < 0 ? "Early" : "Late";
    if (!state.guide.hasTimings) return { text: "Timing off", tone: "bad" };
    return {
      text: state.guide.hasFrameNumbers
        ? `${word}, ${Math.abs(delta)} ${Math.abs(delta) === 1 ? "frame" : "frames"}`
        : word,
      tone: "bad",
    };
  }
  return {
    text: mistake
      ? explain(mistake, trainer.coachContext.value).title
      : VERDICTS[result.verdict],
    tone: "bad",
  };
};

const step = computed(() => {
  void trainer.version.value;
  const { runner } = trainer.session.value;
  if (!trainer.session.value.isRunning)
    return { index: handsDemo.value?.index ?? -1, wrong: -1 };
  if (!runner) return { index: -1, wrong: -1 };
  if (runner.phase === "fix") return { index: -2, wrong: runner.index };
  if (runner.phase === "running") return { index: runner.index, wrong: -1 };
  // With back still held the chain goes on from its resting step, so the opening is not asked for again.
  return { index: runner.recoveryMask ? runner.stepCount - 1 : -1, wrong: -1 };
});

const distance = computed(() => {
  void trainer.pulse.value;
  void trainer.version.value;
  return Math.abs(trainer.session.value.travelled);
});
const status = computed(() => trainer.status.value);
const isStripShown = computed(() => {
  const current = session.value;
  return (
    !trainer.player.value &&
    state.hasGuide &&
    !current.areGuidesHidden &&
    current.config.mode !== "free" &&
    !(current.scenario && !current.scenario.needsRunner)
  );
});
</script>

<template>
  <div class="hud">
    <div class="top">
      <div v-if="status && !trainer.player.value" class="status">
        <span class="label">{{ status.label }}</span>
        <strong>{{ status.value }}</strong>
        <span v-if="status.progress !== null" class="meter"
          ><i
            :style="{
              width: `${Math.max(0, Math.min(1, status.progress)) * 100}%`,
            }"
        /></span>
        <span v-if="status.note" class="label">{{ status.note }}</span>
      </div>
      <p
        v-if="popup"
        :key="popup.key"
        class="popup"
        :class="`is-${popup.tone}`"
        role="status"
      >
        {{ popup.text }}
      </p>
      <dl v-if="!trainer.player.value && session.attempts > 0" class="score">
        <div>
          <dt>In a row</dt>
          <dd>{{ session.streak }}</dd>
        </div>
        <div>
          <dt>Clean</dt>
          <dd>
            {{
              session.accuracy === null
                ? "–"
                : `${Math.round(session.accuracy * 100)}%`
            }}
          </dd>
        </div>
        <div class="wide">
          <dt>Distance</dt>
          <dd class="num">{{ distance.toFixed(1) }} m</dd>
        </div>
      </dl>
    </div>
    <div class="foot">
      <SequenceStrip
        v-if="isStripShown"
        :route="view.route"
        :labels="view.labels"
        :index="step.index"
        :wrong-index="step.wrong"
      />
    </div>
  </div>
</template>

<style scoped lang="scss">
.hud {
  position: absolute;
  inset: 0;
  container-type: inline-size;
  pointer-events: none;
}
// The words at the top share one grid, so none can lie on another. It starts under the page's own buttons, whose height the page says in --hud-top.
.top {
  position: absolute;
  inset: var(--hud-top, 12px) 12px auto;
  display: grid;
  grid-template:
    minmax(var(--hud-row, 0), auto) auto / minmax(0, 1fr)
    auto minmax(max-content, 1fr);
  align-items: start;
  gap: 8px 12px;
}
.status,
.score div {
  padding: 6px 12px 8px;
  border-radius: var(--radius);
  background: var(--surface);
}
.status {
  grid-area: 1 / 1;
  justify-self: start;
  display: grid;
  gap: 1px;
  margin-top: var(--hud-row, 0);
  strong {
    font: 700 22px/1.2 var(--condensed);
  }
}
.meter {
  height: 4px;
  margin: 4px 0 2px;
  border-radius: 2px;
  background: var(--line-strong);
  overflow: hidden;
  i {
    display: block;
    height: 100%;
    background: var(--accent);
  }
}
.score {
  grid-area: 1 / 3;
  justify-self: end;
  display: flex;
  gap: 8px;
  div {
    display: flex;
    flex-direction: column-reverse;
    justify-content: flex-end;
    min-width: 74px;
  }
  dt {
    font: 500 14px/1.2 var(--body);
    color: var(--muted);
  }
  dd {
    font: 700 32px/1 var(--condensed);
  }
}
.popup {
  grid-area: 1 / 2;
  padding: 4px 22px 6px;
  border-radius: 8px;
  font: 700 34px/1.1 var(--condensed);
  text-align: center;
  background: var(--surface);
  animation: fade 1200ms ease-out both;
  &.is-bad {
    color: var(--wrong);
    animation-duration: 2400ms;
  }
  &.is-good,
  &.is-electric {
    background: var(--accent);
    color: var(--on-accent);
  }
  &.is-gold {
    background: var(--perfect);
    color: var(--on-state);
  }
}
@keyframes fade {
  0%,
  80% {
    opacity: 1;
  }
  100% {
    opacity: 0;
  }
}
.foot {
  position: absolute;
  inset: auto var(--hud-right, 10px) 8px var(--hud-left, 10px);
  display: flex;
  justify-content: center;
}
// Beside the hands there is no room in the middle, so the word moves to the left of the numbers and never over the fighters.
@container (max-width: 900px) {
  .top {
    display: flex;
    flex-wrap: wrap;
  }
  .score {
    order: 2;
    margin-left: auto;
  }
  .popup {
    margin-top: var(--hud-row, 0);
    font-size: 28px;
  }
}
@container (max-width: 480px) {
  .status ~ .popup {
    order: 3;
    margin-top: 0;
  }
}
@media (max-width: 640px) {
  .popup {
    font-size: 24px;
  }
  .status strong {
    font-size: 17px;
  }
  .score {
    gap: 6px;
    div {
      min-width: 0;
      padding: 4px 9px 5px;
    }
    dd {
      font-size: 22px;
    }
    .wide {
      display: none;
    }
  }
}
@media (prefers-reduced-motion: reduce) {
  .popup {
    animation: none;
  }
}
</style>
