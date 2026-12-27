<script setup lang="ts">
import { computed, reactive } from "vue";
import { MODE_INFO, type ModeId } from "@/techniques/modes";
import type { Plan, PlanBlock } from "@/techniques/plans";
import { TECHNIQUES } from "@/techniques/library";
import { useSettings } from "@/stores/settings";
import AppIcon from "@/components/ui/AppIcon.vue";

const { plan } = defineProps<{ plan: Plan }>();
const emit = defineEmits<{ save: [plan: Plan]; cancel: [] }>();
const settings = useSettings();

const draft = reactive<Plan>(JSON.parse(JSON.stringify(plan)) as Plan);
const BLOCK_MODES: ModeId[] = [
  "learn",
  "rhythm",
  "precision",
  "follow",
  "shadow",
  "reaction",
];
const choices = computed(() => [...TECHNIQUES, ...settings.customTechniques]);

const add = (isRest = false): void => {
  const last = draft.blocks[draft.blocks.length - 1];
  draft.blocks.push(
    isRest
      ? {
          techniqueId: last?.techniqueId ?? "kbd",
          mode: "rhythm",
          seconds: 20,
          isRest: true,
        }
      : {
          techniqueId: settings.technique.id,
          mode: "rhythm",
          reps: 10,
          isTimed: false,
          speed: 0.6,
        },
  );
};
const move = (index: number, by: number): void => {
  const to = index + by;
  if (to >= 0 && to < draft.blocks.length)
    draft.blocks.splice(to, 0, ...draft.blocks.splice(index, 1));
};
const setGoal = (block: PlanBlock, kind: string): void => {
  if (kind === "reps") {
    block.reps = 10;
    delete block.seconds;
  } else {
    block.seconds = 60;
    delete block.reps;
  }
};
const setAmount = (block: PlanBlock, event: Event): void => {
  const value = Math.max(
    1,
    Math.min(
      3600,
      Math.round(Number((event.target as HTMLInputElement).value) || 1),
    ),
  );
  if (block.reps !== undefined) block.reps = value;
  else block.seconds = value;
};
const isReady = computed(
  () => draft.name.trim() !== "" && draft.blocks.some((block) => !block.isRest),
);
const save = (): void => {
  if (isReady.value)
    emit(
      "save",
      JSON.parse(JSON.stringify({ ...draft, name: draft.name.trim() })) as Plan,
    );
};
</script>

<template>
  <div class="editor">
    <div class="row">
      <label class="name"
        >Session name<input v-model="draft.name" class="field" maxlength="60"
      /></label>
      <label class="row"
        ><input v-model="draft.isRepeating" type="checkbox" />Start again at the
        end</label
      >
    </div>
    <ol>
      <li v-for="(block, index) in draft.blocks" :key="index">
        <span class="num muted">{{ index + 1 }}</span>
        <template v-if="block.isRest"><span class="rest">Rest</span></template>
        <template v-else>
          <select
            v-model="block.techniqueId"
            class="field technique"
            aria-label="Technique"
          >
            <option v-for="item in choices" :key="item.id" :value="item.id">
              {{ item.name }}
            </option>
          </select>
          <select v-model="block.mode" class="field" aria-label="Mode">
            <option v-for="id in BLOCK_MODES" :key="id" :value="id">
              {{ MODE_INFO[id].name }}
            </option>
          </select>
        </template>
        <input
          type="number"
          class="field amount"
          min="1"
          :value="block.reps ?? block.seconds"
          aria-label="Amount"
          @change="setAmount(block, $event)"
        />
        <select
          v-if="!block.isRest"
          class="field"
          aria-label="Unit"
          :value="block.reps !== undefined ? 'reps' : 'seconds'"
          @change="setGoal(block, ($event.target as HTMLSelectElement).value)"
        >
          <option value="reps">clean reps</option>
          <option value="seconds">seconds</option>
        </select>
        <span v-else>seconds</span>
        <template v-if="!block.isRest">
          <select v-model.number="block.speed" class="field" aria-label="Speed">
            <option
              v-for="speed in [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]"
              :key="speed"
              :value="speed"
            >
              {{ Math.round(speed * 100) }}%
            </option>
          </select>
          <select v-model="block.side" class="field" aria-label="Side">
            <option :value="undefined">Same side</option>
            <option value="switch">Switch side</option>
            <option value="p1">P1</option>
            <option value="p2">P2</option>
          </select>
          <label class="row"
            ><input v-model="block.isTimed" type="checkbox" />Timing</label
          >
          <label class="row"
            ><input
              v-model="block.hasMetronome"
              type="checkbox"
            />Metronome</label
          >
        </template>
        <span class="tools">
          <button
            type="button"
            class="btn is-small is-icon is-quiet"
            aria-label="Move up"
            :disabled="index === 0"
            @click="move(index, -1)"
          >
            <AppIcon name="up" :size="15" />
          </button>
          <button
            type="button"
            class="btn is-small is-icon is-quiet"
            aria-label="Move down"
            :disabled="index === draft.blocks.length - 1"
            @click="move(index, 1)"
          >
            <AppIcon name="down" :size="15" />
          </button>
          <button
            type="button"
            class="btn is-small is-icon is-quiet"
            aria-label="Remove"
            @click="draft.blocks.splice(index, 1)"
          >
            <AppIcon name="close" :size="15" />
          </button>
        </span>
      </li>
    </ol>
    <div class="row">
      <button type="button" class="btn is-small" @click="add()">
        <AppIcon name="plus" :size="14" />Add a drill
      </button>
      <button type="button" class="btn is-small" @click="add(true)">
        <AppIcon name="plus" :size="14" />Add a rest
      </button>
    </div>
    <div class="row">
      <button
        type="button"
        class="btn is-primary"
        :disabled="!isReady"
        @click="save"
      >
        Save session
      </button>
      <button type="button" class="btn is-quiet" @click="emit('cancel')">
        Cancel
      </button>
      <span v-if="!isReady" class="label"
        >A session needs a name and at least one drill.</span
      >
    </div>
  </div>
</template>

<style scoped lang="scss">
.editor {
  display: grid;
  gap: 14px;
  padding: 16px 0;
  border-block: 1px solid var(--line);
}
.name {
  display: grid;
  gap: 4px;
  min-width: min(100%, 320px);
  margin-right: 18px;
}
li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 8px 0;
  border-bottom: 1px solid var(--line);
}
.technique {
  width: 230px;
}
.amount {
  width: 76px;
}
.rest {
  font-weight: 600;
  min-width: 120px;
}
.tools {
  margin-left: auto;
  display: flex;
}
</style>
