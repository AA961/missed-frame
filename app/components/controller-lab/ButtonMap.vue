<script setup lang="ts">
import { computed } from "vue";
import {
  ACTION_NAMES,
  ATTACK_ACTIONS,
  COMBO_ACTIONS,
  MOVE_ACTIONS,
  SPECIAL_ACTIONS,
  type GameAction,
} from "@/engine/input/bindings";
import { controlName } from "@/controllers/setup";
import { useLab } from "@/composables/useLab";
import { useTrainer } from "@/composables/useTrainer";
import { useSettings } from "@/stores/settings";

/** What every button does. Keyboards follow the key settings of the whole app. */
const lab = useLab();
const trainer = useTrainer();
const settings = useSettings();
const { state } = settings;
const deviceId = computed(() => lab.setup.value.device.id.split("/")[0]);
const isKeyboard = computed(() => lab.setup.value.device.live === "keyboard");
const choices = computed(() =>
  lab.setup.value.device.controls.filter(
    (item) =>
      !item.isDecor &&
      item.id !== lab.setup.value.device.mover &&
      !["stick", "lever", "dpad", "menu"].includes(item.kind),
  ),
);
const rows = computed<GameAction[]>(() => [
  ...(lab.setup.value.device.mover ? [] : MOVE_ACTIONS),
  ...ATTACK_ACTIONS,
  ...SPECIAL_ACTIONS,
  ...COMBO_ACTIONS.filter((action) =>
    ["1+2", "3+4", "1+3", "2+4", "1+2+3+4"].includes(action),
  ),
]);
const current = (action: GameAction): string =>
  lab.setup.value.controls[action]?.id ?? "";
const set = (action: GameAction, id: string): void => {
  const next = { ...state.lab.actions[deviceId.value] };
  // The first change writes the whole map down, so the other buttons stay where they are.
  if (!Object.keys(next).length)
    for (const [name, item] of Object.entries(lab.setup.value.controls))
      next[name as GameAction] = item!.id;
  for (const [name, other] of Object.entries(next))
    if (other === id && name !== action)
      next[name as GameAction] = current(action) || "";
  next[action] = id;
  state.lab.actions[deviceId.value] = next;
};
const PRESETS: { name: string; order: readonly string[] }[] = [
  { name: "Tekken 8 default", order: [] },
  { name: "Punches on the shoulders", order: ["l1", "r1", "west", "south"] },
];
const canPreset = computed(
  () =>
    lab.setup.value.device.controls.some((item) => item.id === "west") &&
    lab.setup.value.device.controls.some((item) => item.id === "l1"),
);
const usePreset = (order: readonly string[]): void => {
  delete state.lab.actions[deviceId.value];
  if (order.length)
    state.lab.actions[deviceId.value] = {
      "1": order[0],
      "2": order[1],
      "3": order[2],
      "4": order[3],
      heat: "north",
      rage: "east",
    };
};
const nameOf = (id: string): string =>
  controlName(lab.setup.value.device.controls.find((item) => item.id === id)) ||
  id;
</script>

<template>
  <div class="map">
    <template v-if="isKeyboard">
      <p>
        {{ lab.setup.value.device.name }} follows the keys of the whole app.
        Change them once and every page and every hand follows.
      </p>
      <button
        type="button"
        class="btn is-primary"
        @click="trainer.page.value = 'settings'"
      >
        Open the key settings
      </button>
    </template>
    <template v-else>
      <p>What does each button do on {{ lab.setup.value.device.name }}?</p>
      <div v-if="canPreset" class="row">
        <button
          v-for="item in PRESETS"
          :key="item.name"
          type="button"
          class="btn is-small"
          @click="usePreset(item.order)"
        >
          {{ item.name }}
        </button>
      </div>
      <label v-for="action in rows" :key="action"
        ><span>{{ ACTION_NAMES[action] }}</span
        ><select
          class="field"
          :value="current(action)"
          @change="set(action, ($event.target as HTMLSelectElement).value)"
        >
          <option value="">Not set</option>
          <option v-for="item in choices" :key="item.id" :value="item.id">
            {{ nameOf(item.id)
            }}{{ item.name && item.label ? `, ${item.name}` : "" }}
          </option>
        </select></label
      >
      <button
        v-if="state.lab.actions[deviceId]"
        type="button"
        class="btn is-small is-quiet"
        @click="usePreset([])"
      >
        Back to the usual buttons
      </button>
    </template>
  </div>
</template>

<style scoped lang="scss">
.map {
  display: grid;
  justify-items: start;
  align-content: start;
  gap: 8px;
  p {
    margin: 0;
    line-height: 1.45;
  }
  label {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    width: 100%;
  }
  .field {
    width: 190px;
  }
}
.row {
  display: flex;
  gap: 6px;
}
</style>
