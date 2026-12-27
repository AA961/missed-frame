<script setup lang="ts">
import { computed } from "vue";
import { useComparison } from "@/composables/useComparison";
import { usePracticeView } from "@/composables/usePracticeView";
import { sharedRig } from "@/composables/useStageControls";
import { useTrainer } from "@/composables/useTrainer";
import type { Token } from "@/engine/replay/alignment";
import { timeOfFrame } from "@/engine/execution/attempt";
import { useSettings } from "@/stores/settings";
import LabView from "@/components/controller-lab/LabView.vue";
import ArenaView from "./ArenaView.vue";

/** My attempt beside the correct one: fighters, hands or both. Everything reads the one replay clock, so it can never drift apart. */
const trainer = useTrainer();
const { state } = useSettings();
const view = usePracticeView();
const compare = useComparison();

const mode = computed(() => state.display.replay);
const hasFighters = computed(() => mode.value !== "hands");
const hasHands = computed(() => mode.value !== "character");
const SIDES = [
  { id: "mine", name: "My input" },
  { id: "reference", name: "Correct input" },
] as const;

/** Inputs shown before and after the current one. */
const AROUND = 4;
interface Item {
  key: string;
  text: string;
  isWrong: boolean;
  state: "done" | "now" | "next";
  t: number;
}
const sequences = computed<Record<"mine" | "reference", Item[]>>(() => {
  void trainer.pulse.value;
  const player = compare.player.value;
  if (!player || mode.value !== "both") return { mine: [], reference: [] };
  const { replay } = player;
  const words = (token: Pick<Token, "input" | "isDown">): string =>
    `${view.value.labels.input(token.input)}${token.isDown ? "↓" : "↑"}`;
  const cut = (items: Item[], current: number): Item[] => {
    const first = Math.max(
      0,
      Math.min(current - AROUND, items.length - AROUND * 2 - 1),
    );
    return items.slice(first, first + AROUND * 2 + 1).map((item, index) => ({
      ...item,
      state:
        first + index < current
          ? "done"
          : first + index === current
            ? "now"
            : "next",
    }));
  };
  const mine = replay.inputs.map<Item>((item) => ({
    key: `m${item.index}`,
    text: words(item),
    isWrong: item.mistake !== undefined,
    state: "next",
    t: item.t,
  }));
  const wanted = replay.rows.flatMap((row) =>
    row.type === "extra" ? [] : [row.expected],
  );
  const place = compare.correctFrame();
  const reference = wanted.map<Item>((item, index) => ({
    key: `r${index}`,
    text: words(item),
    isWrong: false,
    state: "next",
    t: timeOfFrame(replay, item.frame + 0.5),
  }));
  return {
    mine: cut(mine, player.inputIndex),
    reference: cut(
      reference,
      wanted.findLastIndex((item) => item.frame <= place),
    ),
  };
});
</script>

<template>
  <div v-if="mode === 'ghost'" class="ghost">
    <ArenaView />
    <span class="tag">{{
      state.guide.hasGhost
        ? "Solid is you. The ghost shows the correct input."
        : "Your attempt"
    }}</span>
    <div v-if="state.lab.hasPracticeHands && compare.mine.value" class="inset">
      <LabView
        :read="compare.readMine"
        :execution="compare.mine.value.execution"
        :rig="sharedRig"
        :focus="compare.focus.value"
        label="Your hands in the replay"
      />
    </div>
  </div>
  <div v-else class="columns" :class="`is-${mode}`">
    <section v-for="side in SIDES" :key="side.id" :aria-label="side.name">
      <div v-if="hasFighters" class="fighter">
        <ArenaView :source="side.id" :correct-frame="compare.correctFrame" />
      </div>
      <div
        v-if="hasHands && compare.mine.value && compare.correct.value"
        class="hands-view"
      >
        <LabView
          v-if="side.id === 'mine'"
          :read="compare.readMine"
          :execution="compare.mine.value.execution"
          :rig="sharedRig"
          :focus="compare.focus.value"
          label="Your hands in the replay"
        />
        <LabView
          v-else
          :read="compare.readCorrect"
          :execution="compare.correct.value.execution"
          :rig="sharedRig"
          :focus="compare.focus.value"
          label="The correct hands"
        />
      </div>
      <ol
        v-if="mode === 'both'"
        class="inputs"
        :aria-label="`${side.name}, one after the other`"
      >
        <li
          v-for="item in sequences[side.id]"
          :key="item.key"
          :class="[`is-${item.state}`, { 'is-wrong': item.isWrong }]"
        >
          <button
            type="button"
            tabindex="-1"
            @click="
              side.id === 'mine' &&
              trainer.touchReplay((current) => current.seek(item.t))
            "
          >
            {{ item.text }}
          </button>
        </li>
      </ol>
      <span class="tag">{{ side.name }}</span>
    </section>
  </div>
</template>

<style scoped lang="scss">
.ghost {
  position: relative;
  flex: 1;
  min-width: 0;
  display: flex;
  > canvas {
    flex: 1;
    min-width: 0;
  }
}
.inset {
  position: absolute;
  right: 12px;
  bottom: 12px;
  width: clamp(180px, 27%, 380px);
  aspect-ratio: 16 / 9;
  display: flex;
  overflow: hidden;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius);
}
.columns {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  min-width: 0;
  min-height: 0;
}
section {
  position: relative;
  display: grid;
  grid-template-rows: minmax(0, 1fr);
  min-width: 0;
  min-height: 0;
  & + section {
    border-left: 2px solid var(--line-strong);
  }
}
.is-both section {
  grid-template-rows: minmax(0, 1.15fr) minmax(0, 1fr) auto;
}
.fighter,
.hands-view {
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}
.is-both .hands-view {
  border-top: 1px solid var(--line-strong);
}
.tag {
  position: absolute;
  top: 10px;
  left: 12px;
  padding: 3px 10px;
  border-radius: 3px;
  background: color-mix(in srgb, var(--surface) 86%, transparent);
  font: 600 15px/1.4 var(--condensed);
}
.inputs {
  display: flex;
  justify-content: center;
  gap: 4px;
  margin: 0;
  padding: 5px 8px;
  overflow: hidden;
  list-style: none;
  background: var(--surface);
  border-top: 1px solid var(--line);
  button {
    min-width: 34px;
    min-height: 26px;
    padding: 0 6px;
    border: 1px solid var(--line);
    border-radius: 3px;
    background: none;
    color: var(--text);
    font: 600 16px/1 var(--condensed);
  }
  .is-next button {
    color: var(--muted);
  }
  .is-now button {
    border-color: var(--accent);
    box-shadow: 0 0 0 1px var(--accent);
  }
  .is-wrong button {
    background: var(--wrong);
    color: var(--on-state);
  }
}
@media (max-width: 640px) {
  .inputs {
    flex-wrap: wrap;
    max-height: 66px;
  }
  .tag {
    font-size: 13px;
    top: 6px;
    left: 6px;
  }
}
</style>
