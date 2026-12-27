<script setup lang="ts">
import { computed } from "vue";
import { has, inputsIn, isAttack } from "@/types/input";
import { FingerWords } from "@/engine/coaching/fingerCoach";
import { maskAt } from "@/engine/execution/execution";
import { directionCells, fingerLanes } from "@/engine/execution/fingerRows";
import { SHOWN_AT, finalFrame } from "@/engine/execution/player";
import { cellAt, sequenceOf } from "@/engine/execution/sequence";
import { frameAt } from "@/engine/execution/stageFrame";
import { TimelineActor } from "@/engine/session/timelineActor";
import type { FighterView } from "@/engine/simulation/fighterActor";
import { useFrame } from "@/composables/useFrame";
import { useLab } from "@/composables/useLab";
import { sharedRig } from "@/composables/useStageControls";
import { useSettings } from "@/stores/settings";
import type { StageFrame } from "@/render/lab/stagePainter";
import LabGame from "./LabGame.vue";
import LabPlayback from "./LabPlayback.vue";
import LabTimeline from "./LabTimeline.vue";
import LabView from "./LabView.vue";
import SequenceRows from "./SequenceRows.vue";
import SyncPanel, { type SyncInfo } from "./SyncPanel.vue";

/** The correct execution on the chosen controller. */
const {
  hasRows = true,
  hasSync = true,
  hasLanes = true,
} = defineProps<{ hasRows?: boolean; hasSync?: boolean; hasLanes?: boolean }>();
const lab = useLab();
const { state } = useSettings();
const demo = lab.demo;
const words = computed(() => new FingerWords(demo.value.setup));
const cells = computed(() =>
  sequenceOf(demo.value.execution, demo.value.setup),
);

let last = 0;
useFrame((now) => {
  const elapsed = Math.min(100, now - last);
  last = now;
  const player = lab.player.value;
  const before = player.t;
  const wasPlaying = player.isPlaying;
  player.advance(elapsed);
  if (player.t !== before || wasPlaying !== player.isPlaying) lab.pulse.value++;
});

const time = (): number => lab.player.value.t;
const read = (): StageFrame => frameAt(demo.value, lab.player.value.t);
const t = computed(() => {
  void lab.pulse.value;
  return lab.player.value.t;
});
const isPlaying = computed(() => {
  void lab.pulse.value;
  return lab.player.value.isPlaying;
});
const isLooping = computed({
  get: () => {
    void lab.pulse.value;
    return lab.player.value.isLooping;
  },
  set: (value) => lab.touch((player) => (player.isLooping = value)),
});
const active = computed(() =>
  cellAt(cells.value, demo.value.execution, t.value),
);
const lanes = computed(() => {
  const { execution, plan } = demo.value;
  return {
    lanes: fingerLanes(execution, plan.firstFinger),
    cells: directionCells(execution),
    labels: labels.value,
    frames: execution.frames,
    zoom: execution.frames > 90 ? 11 : 0,
  };
});
const labels = computed(() =>
  Object.fromEntries(
    demo.value.device.controls.map((item) => [
      item.id,
      item.label || item.name || item.id,
    ]),
  ),
);

/** Views of the fighter for every frame, so the stage can be scrubbed as freely as the hands. */
const fighters = computed<FighterView[]>(() => {
  const { route, execution } = demo.value;
  const actor = new TimelineActor(
    route,
    route.loop.length ? 4 : 1,
    state.character,
  );
  const lead = execution.steps[0]?.frame ?? 0;
  return Array.from({ length: Math.ceil(execution.frames) + 1 }, (_, frame) => {
    if (frame >= lead) actor.step();
    return actor.actor.view(0);
  });
});
const fighter = (): FighterView | null =>
  fighters.value[Math.min(fighters.value.length - 1, lab.player.value.frame)] ??
  null;

const electric = computed(() => lab.technique.value.electric ?? null);
const final = computed(() =>
  electric.value ? finalFrame(demo.value.execution) : null,
);
const sync = computed<SyncInfo | null>(() => {
  if (final.value === null || !electric.value) return null;
  const mask = maskAt(demo.value.execution, t.value);
  const { button } = electric.value;
  const isPunch = has(mask, button);
  const move = inputsIn(mask).filter((input) => !isAttack(input));
  const isPast = t.value >= final.value;
  return {
    arrow:
      words.value.arrow(mask) === "the middle" ? "N" : words.value.arrow(mask),
    isDown: has(mask, "down"),
    isForward: has(mask, "fwd"),
    moveText: move.length
      ? words.value.hasMover
        ? `Holds ${words.value.arrow(mask)}`
        : move
            .map(
              (input) =>
                `${words.value.finger(input).replace("your ", "")} on ${words.value.button(input)}`,
            )
            .join(", ")
      : "No direction held",
    punchText: isPunch
      ? `${words.value.finger(button).replace("your ", "")} is down`
      : `${words.value.finger(button).replace("your ", "")} waits`,
    punchButton: words.value.button(button),
    isPunch,
    delta: isPast ? 0 : null,
    frame: lab.player.value.frame + 1,
    result: isPast
      ? electric.value.electricName
      : `Together on frame ${final.value + 1}`,
  };
});
const caption = computed(() =>
  active.value >= 0
    ? cells.value[active.value].sentence
    : "Hands rest on the keys.",
);
/** Why something else is shown than what was picked, and buttons that are not there. */
const notes = computed(() => {
  const { swap, route, device, execution } = demo.value;
  const missing = execution.notes;
  return [
    ...(swap === "opposites"
      ? [
          `${device.name} cannot hold left and right together, so this shows “${route.name}”.`,
        ]
      : []),
    ...(swap === "socd"
      ? [
          `Your left and right setting gives another result here, so this shows “${route.name}”.`,
        ]
      : []),
    ...(missing.length
      ? [
          `No button is set for ${missing.map((action) => (Number(action) ? `attack ${action}` : action)).join(", ")}. Set it under Set up, Buttons.`,
        ]
      : []),
  ];
});
const canRead = computed(() => !isPlaying.value || lab.lab.rate <= 0.25);
const isSplitView = computed(
  () => lab.lab.view === "gameBoth" || lab.lab.view === "gameController",
);
const isSizedTo = (index: number): void =>
  lab.touch((player) =>
    player.seek(
      cells.value[index].start +
        SHOWN_AT -
        (cells.value[index].end - cells.value[index].start < 1 ? 0.5 : 0),
    ),
  );
</script>

<template>
  <div class="watch">
    <div class="stage" :class="{ 'is-split': isSplitView }">
      <LabGame
        v-if="lab.lab.view.startsWith('game')"
        :view="fighter"
        :side="state.side"
        label="The fighter doing the technique"
      />
      <LabView
        v-if="lab.lab.view !== 'game'"
        :read="read"
        :execution="demo.execution"
        :rig="sharedRig"
        :hand="
          lab.lab.view === 'controller' || lab.lab.view === 'gameController'
            ? { shown: 'none' }
            : undefined
        "
        :label="`${lab.technique.value.name} on ${demo.device.name}`"
      />
      <p v-if="notes.length" class="notes">{{ notes.join(" ") }}</p>
      <p v-if="canRead" class="caption" aria-live="off">{{ caption }}</p>
      <slot />
    </div>
    <SyncPanel v-if="sync && hasSync" :info="sync" />
    <SequenceRows
      v-if="hasRows"
      :cells="cells"
      :active="active"
      :is-lever="demo.device.lever !== undefined"
      @pick="isSizedTo"
    />
    <LabPlayback
      v-model:rate="lab.lab.rate"
      v-model:loop="isLooping"
      v-model:freeze="lab.lab.hasFreeze"
      :is-playing="isPlaying"
      :position="Math.floor(t) + 1"
      :total="Math.round(demo.execution.frames)"
      :freeze-label="final === null ? undefined : 'Stop before the punch'"
      @toggle="lab.touch((player) => player.toggle())"
      @restart="lab.touch((player) => player.restart())"
      @frame="(step) => lab.touch((player) => player.stepFrame(step))"
      @input="(step) => lab.touch((player) => player.stepInput(step))"
    />
    <LabTimeline
      v-if="hasLanes"
      class="lanes"
      :data="lanes"
      :time="time"
      @seek="(frame) => lab.touch((player) => player.seek(frame + SHOWN_AT))"
    />
  </div>
</template>

<style scoped lang="scss">
.watch {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}
.stage {
  position: relative;
  flex: 1;
  display: grid;
  min-height: 180px;
  overflow: hidden;
  &.is-split {
    grid-template-columns: 2fr 3fr;
  }
}
.notes {
  position: absolute;
  z-index: 1;
  left: 14px;
  top: 10px;
  max-width: min(430px, 40%);
  margin: 0;
  padding: 5px 12px;
  border-left: 3px solid var(--hold);
  background: color-mix(in srgb, var(--surface) 92%, transparent);
  font-size: 15px;
  line-height: 1.35;
}
.stage > :deep(canvas) {
  position: relative;
  min-height: 0;
}
.caption {
  position: absolute;
  left: 14px;
  bottom: 12px;
  max-width: min(430px, 80%);
  padding: 6px 14px;
  border-radius: var(--radius);
  background: color-mix(in srgb, var(--surface) 88%, transparent);
  font: 600 20px/1.35 var(--condensed);
  pointer-events: none;
}
.lanes {
  flex: none;
  background: var(--surface);
}
</style>
