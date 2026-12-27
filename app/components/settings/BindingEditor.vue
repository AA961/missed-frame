<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
import {
  ACTION_NAMES,
  APP_ACTIONS,
  assignBinding,
  ATTACK_ACTIONS,
  codeLabel,
  COMBO_ACTIONS,
  findConflict,
  GAME_ACTIONS,
  isGameAction,
  MOVE_ACTIONS,
  SPECIAL_ACTIONS,
  type ActionId,
} from "@/engine/input/bindings";
import { ask } from "@/composables/useConfirm";
import { isKeyboardCaptured } from "@/composables/useKeyboard";
import { useSettings } from "@/stores/settings";
import AppIcon from "@/components/ui/AppIcon.vue";

const settings = useSettings();
const GROUPS: { name: string; note?: string; actions: readonly ActionId[] }[] =
  [
    {
      name: "Movement",
      note: "Left and right are screen directions. They turn into back and forward for the side you play.",
      actions: MOVE_ACTIONS,
    },
    { name: "Attacks", actions: ATTACK_ACTIONS },
    {
      name: "Button combinations",
      note: "One key that presses several buttons, as in the game settings.",
      actions: COMBO_ACTIONS,
    },
    {
      name: "Heat and Rage Art",
      note: "Kept with your layout and shown in the key test. No drill needs them.",
      actions: SPECIAL_ACTIONS,
    },
    {
      name: "App shortcuts",
      note: "If a shortcut shares a key with a move, the move wins while you practise.",
      actions: APP_ACTIONS,
    },
  ];
const MAX_KEYS = 3;
const capturing = ref<{ action: ActionId; slot: number } | null>(null);

const stopCapture = (): void => {
  capturing.value = null;
  isKeyboardCaptured.value = false;
  window.removeEventListener("keydown", onKey, true);
};
const startCapture = (action: ActionId, slot: number): void => {
  stopCapture();
  capturing.value = { action, slot };
  isKeyboardCaptured.value = true;
  window.addEventListener("keydown", onKey, true);
};
const onKey = (event: KeyboardEvent): void => {
  const target = capturing.value;
  if (!target) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (event.repeat) return;
  if (event.code === "Escape" && target.action !== "exit") return stopCapture();
  const isShortcut = !isGameAction(target.action);
  // A shortcut may use Shift with another key, so Shift alone waits for that key.
  if (isShortcut && event.code.startsWith("Shift")) return;
  const code =
    isShortcut && event.shiftKey ? `Shift+${event.code}` : event.code;
  if (!event.code) return;
  stopCapture();
  void assign(target.action, target.slot, code);
};
const assign = async (
  action: ActionId,
  slot: number,
  code: string,
): Promise<void> => {
  const conflict = findConflict(settings.bindings, action, code);
  let choice: "swap" | "replace" = "replace";
  if (conflict) {
    const other = ACTION_NAMES[conflict.action];
    const canSwap = settings.bindings[action][slot] !== undefined;
    const answer = await ask({
      title: `${codeLabel(code)} is already ${other}`,
      text: `${canSwap ? `Swap gives ${other} the key that ${ACTION_NAMES[action]} had. ` : ""}Replace leaves ${other} without this key.`,
      choices: [
        ...(canSwap ? [{ id: "swap", name: "Swap", isPrimary: true }] : []),
        { id: "replace", name: "Replace", isPrimary: !canSwap },
      ],
    });
    if (answer !== "swap" && answer !== "replace") return;
    choice = answer;
  }
  settings.setBindings(
    assignBinding(settings.bindings, action, code, slot, choice),
  );
};
const remove = (action: ActionId, slot: number): void => {
  settings.setBindings({
    ...settings.bindings,
    [action]: settings.bindings[action].filter((_, index) => index !== slot),
  });
};
const missing = computed(() =>
  [...MOVE_ACTIONS, ...ATTACK_ACTIONS]
    .filter((action) => settings.bindings[action].length === 0)
    .map((action) => ACTION_NAMES[action]),
);
const sharedKeys = computed(() => {
  const gameCodes = new Set(
    GAME_ACTIONS.flatMap((action) => settings.bindings[action]),
  );
  return APP_ACTIONS.filter((action) =>
    settings.bindings[action].some((code) => gameCodes.has(code)),
  );
});
onBeforeUnmount(stopCapture);
</script>

<template>
  <div>
    <p v-if="missing.length" class="warn">
      No key yet for {{ missing.join(", ") }}. Drills that use them cannot be
      finished.
    </p>
    <section v-for="group in GROUPS" :key="group.name">
      <h3>{{ group.name }}</h3>
      <p v-if="group.note" class="label">{{ group.note }}</p>
      <ul>
        <li v-for="action in group.actions" :key="action">
          <span
            >{{ ACTION_NAMES[action]
            }}<small v-if="sharedKeys.includes(action as never)" class="label">
              same key as a move</small
            ></span
          >
          <span class="slots">
            <span
              v-for="(code, slot) in settings.bindings[action]"
              :key="slot"
              class="slot"
            >
              <button
                type="button"
                class="key"
                :class="{
                  'is-waiting':
                    capturing?.action === action && capturing.slot === slot,
                }"
                :aria-label="`Change ${ACTION_NAMES[action]}, now ${codeLabel(code)}`"
                @click="startCapture(action, slot)"
              >
                {{
                  capturing?.action === action && capturing.slot === slot
                    ? "Press a key"
                    : codeLabel(code)
                }}
              </button>
              <button
                type="button"
                class="drop"
                :aria-label="`Remove ${codeLabel(code)} from ${ACTION_NAMES[action]}`"
                @click="remove(action, slot)"
              >
                <AppIcon name="close" :size="13" />
              </button>
            </span>
            <button
              v-if="settings.bindings[action].length < MAX_KEYS"
              type="button"
              class="key is-add"
              :class="{
                'is-waiting':
                  capturing?.action === action &&
                  capturing.slot === settings.bindings[action].length,
              }"
              :aria-label="`Add a key for ${ACTION_NAMES[action]}`"
              @click="startCapture(action, settings.bindings[action].length)"
            >
              {{
                capturing?.action === action &&
                capturing.slot === settings.bindings[action].length
                  ? "Press a key"
                  : settings.bindings[action].length
                    ? "+"
                    : "Set key"
              }}
            </button>
          </span>
        </li>
      </ul>
    </section>
    <p v-if="capturing" class="hint" role="status">
      Press the key you want for <b>{{ ACTION_NAMES[capturing.action] }}</b>.
      Esc cancels.
      <button type="button" class="btn is-small" @click="stopCapture">
        Cancel
      </button>
    </p>
  </div>
</template>

<style scoped lang="scss">
section {
  margin-top: 20px;
}
ul {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 330px), 1fr));
  gap: 0 32px;
  margin-top: 6px;
}
li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 44px;
  border-bottom: 1px solid var(--line);
}
.slots {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
}
.slot {
  display: flex;
}
.key {
  min-width: 42px;
  min-height: 32px;
  padding: 0 10px;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius) 0 0 var(--radius);
  background: var(--raised);
  font: 700 16px/1 var(--condensed);
  &:hover {
    border-color: var(--accent);
  }
  &.is-add {
    border-radius: var(--radius);
    background: none;
    color: var(--muted);
  }
  &.is-waiting {
    border-color: var(--accent);
    color: var(--accent);
    background: color-mix(in srgb, var(--accent) 14%, transparent);
  }
}
.drop {
  width: 24px;
  border: 1px solid var(--line-strong);
  border-left: 0;
  border-radius: 0 var(--radius) var(--radius) 0;
  background: none;
  color: var(--muted);
  display: grid;
  place-items: center;
  padding: 0;
  &:hover {
    color: var(--wrong);
  }
}
.warn {
  padding: 8px 12px;
  border-left: 3px solid var(--release);
  background: var(--raised);
  margin-top: 12px;
}
.hint {
  position: fixed;
  left: 50%;
  bottom: 24px;
  z-index: 5;
  translate: -50% 0;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 18px;
  border: 1px solid var(--accent);
  border-radius: var(--radius);
  background: var(--surface);
  max-width: calc(100vw - 32px);
}
</style>
