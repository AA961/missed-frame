<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref } from "vue";
import { codeLabel, GAME_ACTIONS } from "@/engine/input/bindings";
import { isKeyboardCaptured } from "@/composables/useKeyboard";
import { useSettings } from "@/stores/settings";
import FullKeyboard, { type CodeView } from "@/components/FullKeyboard.vue";
import AppIcon from "@/components/ui/AppIcon.vue";

const settings = useSettings();
const isOn = ref(false);
const held = reactive(new Map<string, number>());
const most = ref(0);
const last = ref<{ label: string; ms: number | null }>({ label: "", ms: null });
const passed = reactive(new Set<string>());

const checks = computed(() => {
  const key = (action: "left" | "right" | "down" | "1" | "2"): string =>
    settings.bindings[action][0] ?? "";
  return [
    {
      id: "kbd1",
      name: "Hold left, add down",
      codes: [key("left"), key("down")],
    },
    {
      id: "kbd2",
      name: "Hold left, add right",
      codes: [key("left"), key("right")],
    },
    { id: "df", name: "Down and right", codes: [key("down"), key("right")] },
    {
      id: "ewgf1",
      name: "Down, right and 2 (electric on P1)",
      codes: [key("down"), key("right"), key("2")],
    },
    {
      id: "ewgf2",
      name: "Down, left and 2 (electric on P2)",
      codes: [key("down"), key("left"), key("2")],
    },
    {
      id: "three",
      name: "Down, right, 1 and 2",
      codes: [key("down"), key("right"), key("1"), key("2")],
    },
  ].filter((item) => item.codes.every(Boolean));
});
const onDown = (event: KeyboardEvent): void => {
  event.preventDefault();
  event.stopImmediatePropagation();
  if (event.repeat) return;
  held.set(event.code, event.timeStamp);
  most.value = Math.max(most.value, held.size);
  for (const check of checks.value)
    if (check.codes.every((code) => held.has(code))) passed.add(check.id);
};
const onUp = (event: KeyboardEvent): void => {
  event.preventDefault();
  event.stopImmediatePropagation();
  const since = held.get(event.code);
  held.delete(event.code);
  last.value = {
    label: codeLabel(event.code),
    ms: since === undefined ? null : Math.round(event.timeStamp - since),
  };
};
const onBlur = (): void => held.clear();
const stop = (): void => {
  isOn.value = false;
  isKeyboardCaptured.value = false;
  held.clear();
  window.removeEventListener("keydown", onDown, true);
  window.removeEventListener("keyup", onUp, true);
  window.removeEventListener("blur", onBlur);
};
const start = (): void => {
  passed.clear();
  most.value = 0;
  isOn.value = true;
  isKeyboardCaptured.value = true;
  window.addEventListener("keydown", onDown, true);
  window.addEventListener("keyup", onUp, true);
  window.addEventListener("blur", onBlur);
};
const views = computed<Record<string, CodeView>>(() => ({
  ...Object.fromEntries(
    GAME_ACTIONS.flatMap((action) => settings.bindings[action]).map((code) => [
      code,
      { state: "bound" },
    ]),
  ),
  ...Object.fromEntries(
    [...held.keys()].map((code) => [code, { state: "held" }]),
  ),
}));
onBeforeUnmount(stop);
</script>

<template>
  <div class="tester">
    <div class="row">
      <button
        type="button"
        class="btn"
        :class="{ 'is-primary': !isOn }"
        @click="isOn ? stop() : start()"
      >
        {{ isOn ? "Stop the test" : "Test my keyboard" }}
      </button>
      <span v-if="isOn" class="label"
        >Press keys. Click the button to stop. Nothing is stored.</span
      >
    </div>
    <FullKeyboard :views="views" has-numpad />
    <template v-if="isOn">
      <p>
        <b>{{ held.size }}</b> held now, <b>{{ most }}</b> at most{{
          last.ms === null ? "" : `. ${last.label} was held ${last.ms} ms`
        }}.
      </p>
      <ul>
        <li
          v-for="check in checks"
          :key="check.id"
          :class="{ 'is-ok': passed.has(check.id) }"
        >
          <AppIcon v-if="passed.has(check.id)" name="check" :size="16" /><span
            v-else
            class="box"
          />{{ check.name }}: {{ check.codes.map(codeLabel).join(" + ") }}
        </li>
      </ul>
    </template>
    <p class="muted">
      Hold each set together. If one never ticks, your keyboard cannot send
      those keys at once. That limit is called rollover. Move one action to
      another key and test again.
    </p>
  </div>
</template>

<style scoped lang="scss">
.tester {
  display: grid;
  gap: 12px;
}
ul {
  display: grid;
  gap: 5px;
}
li {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--muted);
  &.is-ok {
    color: var(--text);
    svg {
      color: var(--correct);
    }
  }
}
.box {
  width: 14px;
  height: 14px;
  margin: 1px;
  border: 1px solid var(--line-strong);
  border-radius: 2px;
}
</style>
