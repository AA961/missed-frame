<script setup lang="ts">
import { computed, defineAsyncComponent, ref, watch } from "vue";
import { useMedia } from "@/composables/useMedia";
import { useStageView } from "@/composables/useStageView";
import { useTrainer } from "@/composables/useTrainer";
import { useSettings } from "@/stores/settings";
import { CORNER_SHARES, REPLAY_VIEW_NAMES } from "@/stores/displaySettings";
import AlignmentTable from "@/components/practice/AlignmentTable.vue";
import AnalysisPanel from "@/components/practice/AnalysisPanel.vue";
import ArenaHud from "@/components/practice/ArenaHud.vue";
import ArenaView from "@/components/practice/ArenaView.vue";
import ChallengePicker from "@/components/practice/ChallengePicker.vue";
import CoachPanel from "@/components/practice/CoachPanel.vue";
import FighterPicker from "@/components/practice/FighterPicker.vue";
import InputCompare from "@/components/practice/InputCompare.vue";
import LaneView from "@/components/practice/LaneView.vue";
import LiveKeys from "@/components/practice/LiveKeys.vue";
import OptionsPanel from "@/components/practice/OptionsPanel.vue";
import ReplayBar from "@/components/practice/ReplayBar.vue";
import SplitHandle from "@/components/practice/SplitHandle.vue";
import StatsPanel from "@/components/practice/StatsPanel.vue";
import StepsPanel from "@/components/practice/StepsPanel.vue";
import SwapButton from "@/components/practice/SwapButton.vue";
import TimingPanel from "@/components/practice/TimingPanel.vue";
import TrainingBar, {
  type PanelId,
} from "@/components/practice/TrainingBar.vue";
import ViewPanel from "@/components/practice/ViewPanel.vue";
import AppIcon from "@/components/ui/AppIcon.vue";

/** The 3D hands are only loaded when they are switched on. The rest of the page never waits for them. */
const PracticeHands = defineAsyncComponent({
  loader: () => import("@/components/controller-lab/PracticeHands.vue"),
  suspensible: false,
});
const ReplayCompare = defineAsyncComponent({
  loader: () => import("@/components/practice/ReplayCompare.vue"),
  suspensible: false,
});

const trainer = useTrainer();
const { state } = useSettings();
const panel = ref<PanelId | null>(null);
const { view } = useStageView();
/** The small one of the two. The other fills the stage behind it. */
const inset = computed(() =>
  view.value === "corner"
    ? "hands"
    : view.value === "cornerFighter"
      ? "fighter"
      : null,
);
const insetClass = computed(() => ["inset", `at-${state.display.corner}`]);
/** Upright screens have room below, so nothing has to lie over the large view. The styles ask the same. */
const isStacked = useMedia(
  "(max-width: 720px), (max-width: 1024px) and (orientation: portrait)",
);
/** Two fighters need less width than two hands, and the hands behind them stay free. */
const insetShare = computed(() =>
  inset.value && !isStacked.value
    ? CORNER_SHARES[state.display.cornerSize] *
      (inset.value === "fighter" ? 0.75 : 1)
    : 0,
);
const covered = computed(
  () =>
    insetShare.value &&
    (insetShare.value + 0.02) *
      (state.display.corner.endsWith("Left") ? -1 : 1),
);
/** The words at the bottom leave room for the small view. */
const stageStyle = computed(() => ({
  "--split": state.display.split,
  "--inset": `${insetShare.value * 100}%`,
  ...(covered.value && state.display.corner.startsWith("bottom")
    ? {
        [covered.value < 0 ? "--hud-left" : "--hud-right"]:
          `${Math.abs(covered.value) * 100}%`,
      }
    : {}),
}));
/** Without a large fighter the page puts its words over the hands. */
const areHandsMain = computed(
  () => view.value === "hands" || inset.value === "fighter",
);
watch(
  () => state.layout,
  (layout) => {
    if (layout === "focus") panel.value = null;
  },
);

const isReplay = computed(() => trainer.player.value !== null);
const isFocus = computed(() => state.layout === "focus");
const PANEL_NAMES: Record<PanelId, string> = {
  steps: "How to do it",
  timing: "Timing of the last rep",
  stats: "This session",
  fighter: "Your fighter",
  view: "View and guidance",
  options: "Practice options",
};
</script>

<template>
  <main
    class="practice"
    :class="{
      'is-focus': isFocus,
      'is-replay': isReplay,
      'has-side': (panel || isReplay) && !isFocus,
    }"
  >
    <TrainingBar
      v-if="!isFocus && !isReplay"
      v-model:panel="panel"
      class="bar"
    />
    <ChallengePicker
      v-if="
        !isFocus &&
        !isReplay &&
        (state.mode === 'challenge' || state.mode === 'custom')
      "
      class="goal"
    />
    <div
      class="stage"
      :class="isReplay ? 'is-compare' : `is-${view}`"
      :style="stageStyle"
    >
      <ReplayCompare v-if="isReplay" />
      <template v-else>
        <div
          v-if="view !== 'hands'"
          class="half fighter"
          :class="inset === 'fighter' && insetClass"
        >
          <ArenaView
            :is-small="inset === 'fighter'"
            :covered="inset === 'hands' ? covered : 0"
          />
          <SwapButton v-if="inset === 'fighter'" class="swap" />
          <ArenaHud v-else />
        </div>
        <SplitHandle v-if="view === 'both'" v-model="state.display.split" />
        <div
          v-if="view !== 'character'"
          class="half"
          :class="inset === 'hands' && insetClass"
        >
          <PracticeHands
            :is-compact="inset === 'hands' || view === 'analysis'"
            :is-alone="areHandsMain"
            :has-tools="view === 'both' || view === 'hands'"
            ><SwapButton
              v-if="inset === 'hands' || view === 'both'"
              class="swap"
          /></PracticeHands>
        </div>
        <ArenaHud v-if="areHandsMain" class="over-hands" />
        <AnalysisPanel v-if="view === 'analysis'" class="analysis" />
      </template>
      <button
        v-if="isFocus && !isReplay"
        type="button"
        class="btn is-small corner leave"
        @click="state.layout = 'advanced'"
      >
        <AppIcon name="close" :size="15" />Leave focus
      </button>
      <label v-if="isReplay" class="corner versus"
        >Compare
        <select
          v-model="state.display.replay"
          class="field"
          aria-label="Compare"
        >
          <option v-for="(name, id) in REPLAY_VIEW_NAMES" :key="id" :value="id">
            {{ name }}
          </option>
        </select></label
      >
    </div>
    <ReplayBar v-if="isReplay" class="replay" />
    <LaneView v-else-if="state.hasLane && state.mode !== 'free'" class="lane" />
    <div class="deck">
      <InputCompare v-if="isReplay" />
      <LiveKeys v-else />
      <CoachPanel />
    </div>
    <aside v-if="isReplay && !isFocus" class="side"><AlignmentTable /></aside>
    <aside v-else-if="panel && !isFocus" class="side">
      <header>
        <h3>{{ PANEL_NAMES[panel] }}</h3>
        <button
          type="button"
          class="btn is-small is-icon is-quiet"
          aria-label="Close panel"
          @click="panel = null"
        >
          <AppIcon name="close" :size="16" />
        </button>
      </header>
      <StepsPanel v-if="panel === 'steps'" />
      <TimingPanel v-else-if="panel === 'timing'" />
      <StatsPanel v-else-if="panel === 'stats'" />
      <FighterPicker v-else-if="panel === 'fighter'" />
      <ViewPanel v-else-if="panel === 'view'" />
      <OptionsPanel v-else />
    </aside>
  </main>
</template>

<style scoped lang="scss">
.practice {
  height: 100%;
  min-height: 0;
  display: grid;
  grid-template:
    "bar" auto "goal" auto "stage" minmax(150px, 1fr)
    "lane" auto "deck" auto / minmax(0, 1fr);
  &.has-side {
    grid-template:
      "bar bar" auto "goal goal" auto "stage side" minmax(150px, 1fr)
      "lane side" auto "deck side" auto / minmax(0, 1fr) 336px;
  }
}
.bar {
  grid-area: bar;
}
.goal {
  grid-area: goal;
}
.stage {
  grid-area: stage;
  position: relative;
  display: flex;
  min-height: 0;
  overflow: hidden;
  background: var(--bg);
  > canvas {
    flex: 1;
    min-width: 0;
  }
}
.half {
  position: relative;
  display: flex;
  flex: 1;
  min-width: 0;
  > .hands {
    flex: 1;
    min-width: 0;
  }
}
.is-both {
  .fighter {
    flex: var(--split) 1 0;
  }
  .fighter ~ .half {
    flex: calc(1 - var(--split)) 1 0;
  }
}
.inset {
  position: absolute;
  z-index: 2;
  width: var(--inset);
  aspect-ratio: 16 / 9;
  max-height: calc(100% - 96px);
  overflow: hidden;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius);
  &.fighter {
    aspect-ratio: 4 / 3;
  }
  &.at-topLeft {
    left: 12px;
    top: 84px;
  }
  &.at-topRight {
    right: 12px;
    top: 84px;
  }
  &.at-bottomLeft {
    left: 12px;
    bottom: 12px;
  }
  &.at-bottomRight {
    right: 12px;
    bottom: 12px;
  }
}
.swap {
  position: absolute;
  z-index: 1;
  right: 5px;
  top: 5px;
  background: color-mix(in srgb, var(--surface) 90%, transparent);
}
.is-both .swap {
  right: 10px;
  top: 10px;
}
.is-analysis {
  display: grid;
  grid-template: minmax(0, 1.2fr) minmax(0, 1fr) / minmax(0, 2fr) minmax(
      0,
      3fr
    );
  .analysis {
    grid-area: 1 / 2 / 3 / 3;
  }
}
.over-hands {
  z-index: 1;
  --hud-row: 60px;
}
// The list of controllers keeps its own place, at the right or below.
@media (min-width: 721px) {
  .stage:has(.hands .list) > .over-hands {
    right: 212px;
  }
}
@media (max-width: 720px) {
  .stage:has(.hands .list) > .over-hands {
    bottom: 76px;
  }
}
.corner {
  position: absolute;
  z-index: 2;
  top: 10px;
  left: 12px;
  display: flex;
  gap: 8px;
}
.versus {
  left: auto;
  right: 12px;
  align-items: center;
  padding: 3px 4px 3px 12px;
  border-radius: var(--radius);
  background: color-mix(in srgb, var(--surface) 92%, transparent);
  font: 600 15px/1 var(--condensed);
}
.is-focus .stage {
  --hud-top: 54px;
}
.leave {
  background: color-mix(in srgb, var(--surface) 92%, transparent);
}
.lane {
  grid-area: lane;
  height: clamp(104px, 15vh, 140px);
}
.replay {
  grid-area: lane;
}
.deck {
  grid-area: deck;
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  height: 132px;
  background: var(--raised);
  --key-w: 78px;
  --key-h: 88px;
}
.is-replay .deck {
  grid-template-columns: minmax(0, 2fr) minmax(280px, 1fr);
  height: 190px;
  background: var(--surface);
  --key-w: 60px;
  --key-h: 58px;
}
// Two rows of keys, or a whole keyboard, need more height.
.deck:has(.history, .board, .keys:not(.is-row)) {
  height: 190px;
  --key-w: 66px;
  --key-h: 58px;
}
.side {
  grid-area: side;
  min-height: 0;
  overflow-y: auto;
  padding: 12px 16px 20px;
  border-left: 1px solid var(--line);
  background: var(--surface);
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 10px;
  }
}
@media (max-height: 700px) and (min-width: 1025px) {
  .lane {
    height: 84px;
  }
  .deck {
    height: 112px;
    --key-h: 74px;
  }
  .is-replay .deck,
  .deck:has(.history, .board, .keys:not(.is-row)) {
    height: 160px;
    --key-h: 48px;
  }
}
@media (max-width: 1024px) {
  .practice,
  .practice.has-side {
    height: auto;
    min-height: 100%;
    grid-template:
      "bar" auto "goal" auto "stage" minmax(44vh, 1fr)
      "lane" auto "deck" auto "side" auto / minmax(0, 1fr);
  }
  .side {
    border-left: 0;
    border-top: 1px solid var(--line);
    max-height: none;
  }
  .deck,
  .is-replay .deck,
  .deck:has(.history, .board, .keys:not(.is-row)) {
    height: auto;
    min-height: 120px;
  }
  .practice.is-focus {
    height: 100%;
    grid-template: "stage" 1fr "lane" auto "deck" auto / minmax(0, 1fr);
  }
}
@media (max-width: 720px) {
  .deck,
  .is-replay .deck {
    grid-template-columns: minmax(0, 1fr);
  }
  .practice,
  .practice.has-side {
    grid-template-rows: auto auto minmax(36vh, 1fr) auto auto auto;
  }
  .stage:is(.is-both, .is-hands, .is-corner, .is-cornerFighter) {
    flex-direction: column;
    height: 84vh;
    min-height: 480px;
    > .handle {
      display: none;
    }
    > .half {
      flex: 1;
      min-height: 0;
    }
  }
  .stage.is-both > .fighter ~ .half {
    flex: 1;
  }
  .stage.is-compare {
    min-height: 60vh;
  }
  .stage.is-analysis {
    display: flex;
    flex-direction: column;
    min-height: 0;
    > .half {
      flex: none;
      height: 38vh;
    }
  }
}
// Upright screens show the small view below the large one.
@media (max-width: 720px), (max-width: 1024px) and (orientation: portrait) {
  .stage:is(.is-corner, .is-cornerFighter) {
    flex-direction: column;
    height: 66vh;
    min-height: 480px;
    > .half {
      min-height: 0;
    }
    > .inset {
      position: relative;
      inset: auto;
      order: 1;
      flex: 0 0 34%;
      width: auto;
      max-height: none;
      aspect-ratio: auto;
      border-width: 2px 0 0;
      border-radius: 0;
    }
    > .over-hands {
      bottom: 34%;
    }
  }
}
@media (min-width: 721px) {
  .is-focus .stage:is(.is-corner, .is-cornerFighter) {
    height: auto;
  }
}
// Upright tablets have room below, not beside.
@media (min-width: 721px) and (max-width: 1024px) and (orientation: portrait) {
  .stage.is-both {
    flex-direction: column;
    > .handle {
      display: none;
    }
    .half {
      min-height: 0;
    }
    .fighter ~ .half {
      border-top: 2px solid var(--line-strong);
    }
  }
}
</style>
