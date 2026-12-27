<script setup lang="ts">
import { computed, ref } from "vue";
import type { ControlDef } from "@/types/device";
import { GAME_ACTIONS, type GameAction } from "@/engine/input/bindings";
import {
  applyFix,
  findConflicts,
  type FingerConflict,
} from "@/engine/hands/fingerConflicts";
import { FINGER_COLORS, FINGER_LABELS } from "@/engine/hands/fingerAssignment";
import {
  FINGER_NAMES,
  HAND_SIDES,
  fingerId,
  nameOf,
  sideOf,
  type FingerId,
} from "@/engine/hands/rig";
import { controlName } from "@/controllers/setup";
import { useLab } from "@/composables/useLab";
import { useSettings } from "@/stores/settings";

/** Which finger works which button. Changes show up in every view at once. */
const lab = useLab();
const { state } = useSettings();
const setup = lab.setup;
const deviceId = computed(() => setup.value.device.id.split("/")[0]);
const picked = ref<string | null>(null);

const NAMES: Partial<Record<GameAction, string>> = {
  left: "←",
  right: "→",
  up: "↑",
  down: "↓",
  heat: "Heat",
  rage: "Rage art",
};
interface Row {
  control: ControlDef;
  does: string;
  finger: FingerId | undefined;
}
const rows = computed<Row[]>(() => {
  const { device, controls, fingers } = setup.value;
  const list: Row[] = [];
  const mover = device.controls.find((item) => item.id === device.mover);
  if (mover && mover.kind !== "lever")
    list.push({
      control: mover,
      does: "Directions",
      finger: fingers[mover.id],
    });
  for (const action of GAME_ACTIONS) {
    const control = controls[action];
    if (!control || list.some((row) => row.control.id === control.id)) continue;
    list.push({
      control,
      does: NAMES[action] ?? action,
      finger: fingers[control.id],
    });
  }
  return list;
});
const conflicts = computed(() =>
  findConflicts(setup.value, lab.demo.value.route),
);
const hasOwn = computed(
  () => Object.keys(state.lab.fingers[deviceId.value] ?? {}).length > 0,
);
const setFinger = (control: string, finger: FingerId): void => {
  lab.setFinger(deviceId.value, control, finger);
  picked.value = null;
};
const fix = (conflict: FingerConflict): void => {
  const next = applyFix(setup.value.fingers, conflict);
  for (const id of new Set([...conflict.controls, conflict.fix?.control ?? ""]))
    if (id && next[id] !== setup.value.fingers[id])
      lab.setFinger(deviceId.value, id, next[id]);
};
const reset = (): void => void delete state.lab.fingers[deviceId.value];
const grip = computed({
  get: () => setup.value.grip.id,
  set: (id) => (state.lab.grips[deviceId.value] = id),
});
const colorOf = (finger: FingerId | undefined): string =>
  finger ? FINGER_COLORS[nameOf(finger)] : "var(--line-strong)";
const labelOf = (finger: FingerId | undefined): string =>
  finger
    ? `${sideOf(finger) === "left" ? "Left" : "Right"} ${FINGER_LABELS[nameOf(finger)].replace(" finger", "")}`
    : "Not set";
</script>

<template>
  <div class="plan">
    <label class="line"
      >Grip
      <select v-model="grip" class="field">
        <option
          v-for="item in setup.device.grips"
          :key="item.id"
          :value="item.id"
        >
          {{ item.name }}
        </option>
      </select></label
    >
    <p class="muted">{{ setup.grip.note }}</p>
    <div
      v-for="(item, index) in conflicts"
      :key="index"
      class="conflict"
      :class="{ 'is-bad': item.isBlocking }"
    >
      <p>{{ item.text }}</p>
      <template v-if="item.fix"
        ><p class="muted">{{ item.fix.text }}</p>
        <button type="button" class="btn is-small" @click="fix(item)">
          Do that
        </button></template
      >
    </div>
    <p v-if="!conflicts.length" class="good">
      This plan works for {{ lab.technique.value.name }}.
    </p>
    <p v-if="setup.missing.length" class="conflict">
      {{ setup.device.name }} has no button for
      {{ setup.missing.map((action) => NAMES[action] ?? action).join(", ") }}.
      Set one under Set up, Buttons.
    </p>
    <ul>
      <li v-for="row in rows" :key="row.control.id">
        <button
          type="button"
          :aria-expanded="picked === row.control.id"
          @click="picked = picked === row.control.id ? null : row.control.id"
        >
          <b :style="{ '--tone': colorOf(row.finger) }">{{
            controlName(row.control)
          }}</b><span class="does">{{ row.does }}</span
          ><span>{{ labelOf(row.finger) }}</span>
        </button>
        <div v-if="picked === row.control.id" class="fingers">
          <div v-for="side in HAND_SIDES" :key="side" class="hand">
            <span>{{ side === "left" ? "Left" : "Right" }}</span>
            <button
              v-for="name in side === 'left'
                ? [...FINGER_NAMES].reverse()
                : FINGER_NAMES"
              :key="name"
              type="button"
              :class="{ 'is-on': row.finger === fingerId(side, name) }"
              :style="{ '--tone': FINGER_COLORS[name] }"
              :title="`${side} ${FINGER_LABELS[name]}`"
              :aria-label="`${side} ${FINGER_LABELS[name]}`"
              @click="setFinger(row.control.id, fingerId(side, name))"
            >
              {{ name.charAt(0).toUpperCase() }}
            </button>
          </div>
        </div>
      </li>
    </ul>
    <button
      v-if="hasOwn"
      type="button"
      class="btn is-small is-quiet"
      @click="reset"
    >
      Back to the usual fingers
    </button>
  </div>
</template>

<style scoped lang="scss">
.plan {
  display: grid;
  gap: 8px;
  align-content: start;
  p {
    margin: 0;
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
}
.line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  .field {
    max-width: 200px;
  }
}
li {
  border-top: 1px solid var(--line);
  > button {
    display: grid;
    grid-template-columns: 62px 1fr auto;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-height: 40px;
    padding: 4px 0;
    border: 0;
    background: none;
    color: var(--text);
    text-align: left;
    font: 500 16px/1.2 var(--condensed);
    &:hover {
      background: var(--raised);
    }
  }
  b {
    justify-self: start;
    min-width: 32px;
    padding: 4px 7px;
    border-radius: 4px;
    background: var(--tone);
    color: #11161a;
    text-align: center;
    font: 700 16px/1.1 var(--condensed);
  }
}
.does {
  color: var(--muted);
}
.fingers {
  display: grid;
  gap: 6px;
  padding: 4px 0 10px;
}
.hand {
  display: flex;
  align-items: center;
  gap: 5px;
  span {
    width: 46px;
    font: 500 15px/1 var(--condensed);
    color: var(--muted);
  }
  button {
    width: 38px;
    height: 34px;
    border: 2px solid var(--tone);
    border-radius: var(--radius);
    background: none;
    color: var(--text);
    font: 700 16px/1 var(--condensed);
    &.is-on,
    &:hover {
      background: var(--tone);
      color: #11161a;
    }
  }
}
.conflict {
  display: grid;
  justify-items: start;
  gap: 6px;
  padding: 8px 10px;
  border-left: 3px solid var(--hold);
  background: var(--raised);
  &.is-bad {
    border-color: var(--wrong);
  }
}
.good {
  color: var(--correct);
  font-weight: 600;
}
</style>
