<script setup lang="ts">
import { computed, markRaw, onBeforeUnmount, ref, watch } from "vue";
import { deviceById, deviceGroups } from "@/controllers/registry";
import { FingerWords } from "@/engine/coaching/fingerCoach";
import { LabPlayer } from "@/engine/execution/player";
import { cellAt, sequenceOf } from "@/engine/execution/sequence";
import { frameAt } from "@/engine/execution/stageFrame";
import { useFrame } from "@/composables/useFrame";
import { useLab, type Demo } from "@/composables/useLab";
import { labActions } from "@/composables/useLabKeys";
import { useSettings } from "@/stores/settings";
import AppIcon from "@/components/ui/AppIcon.vue";
import LabPlayback from "./LabPlayback.vue";
import LabView from "./LabView.vue";

/** One technique on several controllers, step by step at the same time. */
const lab = useLab();
const { state } = useSettings();
const groups = computed(() => deviceGroups(state.lab.layouts));
const MAX = 4;

interface Item {
  id: string;
  demo: Demo;
  player: LabPlayer;
  cells: ReturnType<typeof sequenceOf>;
  words: FingerWords;
}
const items = computed<Item[]>(() =>
  state.lab.compareIds.slice(0, MAX).map((id) => {
    const demo = lab.demoFor(lab.setupFor(deviceById(id, state.lab.layouts)));
    return {
      id,
      demo,
      player: markRaw(new LabPlayer(demo.execution)),
      cells: sequenceOf(demo.execution, demo.setup),
      words: new FingerWords(demo.setup),
    };
  }),
);
const pulse = ref(0);
/** One clock. The first controller leads and the others follow, step by step. */
const lead = computed(() => items.value[0]?.player ?? null);
let position = 0;
let wasPlaying = true;
let isLooping = true;
watch(
  items,
  (next) => {
    const first = next[0]?.player;
    if (!first) return;
    first.t = Math.min(position, first.execution.frames - 0.01);
    first.isPlaying = wasPlaying;
    first.isLooping = isLooping;
  },
  { immediate: true },
);

const follow = (item: Item): number => {
  const from = lead.value!;
  if (item.player === from) return from.t;
  const step = from.execution.steps.findIndex(
    (entry) => from.t >= entry.frame && from.t < entry.end,
  );
  const mine = item.demo.execution.steps[step];
  // Between two steps, and for methods with other steps, plain time is the best guess.
  if (
    step < 0 ||
    !mine ||
    item.demo.execution.steps.length !== from.execution.steps.length
  )
    return Math.min(from.t, item.demo.execution.frames - 0.01);
  const theirs = from.execution.steps[step];
  return (
    mine.frame +
    ((from.t - theirs.frame) / (theirs.end - theirs.frame)) *
      (mine.end - mine.frame)
  );
};
let last = 0;
useFrame((now) => {
  const elapsed = Math.min(100, now - last);
  last = now;
  const player = lead.value;
  if (!player) return;
  const before = player.t;
  player.rate = lab.lab.rate;
  player.advance(elapsed);
  position = player.t;
  wasPlaying = player.isPlaying;
  if (before !== player.t) pulse.value++;
});
const act = (action: (player: LabPlayer) => void): void => {
  if (!lead.value) return;
  action(lead.value);
  isLooping = lead.value.isLooping;
  pulse.value++;
};
const view = computed(() => {
  void pulse.value;
  const player = lead.value;
  return {
    isPlaying: player?.isPlaying ?? false,
    isLooping: player?.isLooping ?? true,
    frame: (player?.frame ?? 0) + 1,
    frames: Math.round(player?.execution.frames ?? 1),
  };
});
const sentenceOf = (item: Item): string => {
  void pulse.value;
  const index = cellAt(item.cells, item.demo.execution, follow(item));
  return index >= 0 ? item.cells[index].sentence : "Hands at rest.";
};
labActions.value = (action) => {
  const jobs: Partial<Record<typeof action, () => void>> = {
    replayPause: () => act((player) => player.toggle()),
    prevInput: () => act((player) => player.stepInput(-1)),
    nextInput: () => act((player) => player.stepInput(1)),
    prevFrame: () => act((player) => player.stepFrame(-1)),
    nextFrame: () => act((player) => player.stepFrame(1)),
    replayStart: () => act((player) => player.seek(0)),
  };
  jobs[action]?.();
  return jobs[action] !== undefined;
};
onBeforeUnmount(() => (labActions.value = null));

const only = computed(() =>
  lab.lab.view === "controller" || lab.lab.view === "gameController"
    ? { shown: "none" as const }
    : undefined,
);
const setAt = (index: number, id: string): void =>
  void (state.lab.compareIds = state.lab.compareIds.map((item, place) =>
    place === index ? id : item,
  ));
const remove = (index: number): void =>
  void (state.lab.compareIds = state.lab.compareIds.filter(
    (_, place) => place !== index,
  ));
const add = (): void => {
  const known = groups.value.flatMap((group) =>
    group.items.map((item) => item.id),
  );
  const free = known.find((id) => !state.lab.compareIds.includes(id));
  if (free) state.lab.compareIds = [...state.lab.compareIds, free];
};
const noteOf = (demo: Demo): string =>
  demo.swap
    ? `Shown with "${demo.route.name}", because ${demo.swap === "opposites" ? "left and right cannot be held together here" : "your setting for opposite directions does not allow the other way"}.`
    : "";
</script>

<template>
  <div class="devices">
    <div class="grid" :class="`has-${items.length}`">
      <section v-for="(item, index) in items" :key="`${index}/${item.id}`">
        <LabView
          :read="() => frameAt(item.demo, follow(item))"
          :execution="item.demo.execution"
          :hand="only"
          :label="`${lab.technique.value.name} on ${item.demo.device.name}`"
        />
        <header>
          <select
            class="field"
            :value="item.id"
            :aria-label="`Controller ${index + 1}`"
            @change="setAt(index, ($event.target as HTMLSelectElement).value)"
          >
            <optgroup
              v-for="group in groups"
              :key="group.family"
              :label="group.name"
            >
              <option
                v-for="entry in group.items"
                :key="entry.id"
                :value="entry.id"
              >
                {{ entry.name }}
              </option>
            </optgroup>
          </select>
          <button
            v-if="items.length > 1"
            type="button"
            class="btn is-small is-icon"
            :aria-label="`Remove ${item.demo.device.name}`"
            @click="remove(index)"
          >
            <AppIcon name="close" :size="15" />
          </button>
        </header>
        <p class="say">
          {{ sentenceOf(item)
          }}<small v-if="noteOf(item.demo)">{{ noteOf(item.demo) }}</small>
        </p>
      </section>
    </div>
    <LabPlayback
      v-model:rate="lab.lab.rate"
      :loop="view.isLooping"
      :is-playing="view.isPlaying"
      :position="view.frame"
      :total="view.frames"
      @update:loop="
        (value) => act((player) => (player.isLooping = value ?? true))
      "
      @toggle="act((player) => player.toggle())"
      @restart="act((player) => player.restart())"
      @frame="(step) => act((player) => player.stepFrame(step))"
      @input="(step) => act((player) => player.stepInput(step))"
    >
      <button
        v-if="items.length < MAX"
        type="button"
        class="btn is-small"
        @click="add"
      >
        <AppIcon name="plus" :size="15" />Add a controller
      </button>
      <slot />
    </LabPlayback>
  </div>
</template>

<style scoped lang="scss">
.devices {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}
.grid {
  flex: 1;
  display: grid;
  grid-template-columns: 1fr 1fr;
  grid-auto-rows: minmax(0, 1fr);
  gap: 1px;
  min-height: 0;
  background: var(--line);
  &.has-1 {
    grid-template-columns: 1fr;
  }
}

.devices :slotted(.tools) {
  position: static;
}
.has-3 section:first-child {
  grid-row: 1 / 3;
}
section {
  position: relative;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background: var(--bg);
}
header {
  position: absolute;
  left: 10px;
  top: 10px;
  display: flex;
  gap: 6px;
  .field,
  .btn {
    min-height: 32px;
    background: color-mix(in srgb, var(--surface) 92%, transparent);
  }
}
.say {
  position: absolute;
  left: 10px;
  bottom: 8px;
  max-width: calc(100% - 20px);
  margin: 0;
  padding: 4px 12px;
  border-radius: var(--radius);
  background: color-mix(in srgb, var(--surface) 90%, transparent);
  font: 600 17px/1.3 var(--condensed);
  pointer-events: none;
  small {
    display: block;
    color: var(--muted);
    font-weight: 500;
    font-size: 14px;
  }
}
@media (max-width: 720px) {
  .grid {
    grid-template-columns: 1fr;
    overflow-y: auto;
    grid-auto-rows: 260px;
  }
  .has-3 section:first-child {
    grid-row: auto;
  }
}
</style>
