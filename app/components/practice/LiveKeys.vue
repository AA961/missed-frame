<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { ATTACKS, has, type RelInput } from "@/types/input";
import {
  MOVE_ACTIONS,
  toAbsolute,
  toRelative,
  type MoveAction,
} from "@/engine/input/bindings";
import {
  attacksOf,
  useDemoKeys,
  usedIn,
  usePracticeView,
  type KeyViews,
} from "@/composables/usePracticeView";
import { useTrainer } from "@/composables/useTrainer";
import { useSettings } from "@/stores/settings";
import FullKeyboard, { type CodeView } from "@/components/FullKeyboard.vue";
import KeyPanel from "./KeyPanel.vue";

/** One set of keys: what to press next, and what the player holds. */
const { state } = useSettings();
const trainer = useTrainer();
const view = usePracticeView();
useDemoKeys();

/** A touch screen is also the controller, so it always gets every direction. */
const touch = matchMedia("(pointer: coarse)");
const isTouch = ref(touch.matches);
const onPointer = (): void => void (isTouch.value = touch.matches);
onMounted(() => touch.addEventListener("change", onPointer));
onBeforeUnmount(() => touch.removeEventListener("change", onPointer));

const isFree = computed(
  () => (
    void trainer.version.value,
    trainer.session.value.config.mode === "free"
  ),
);
const hasAllMoves = computed(() => isFree.value || isTouch.value);
/** Left to right, as the fingers lie. */
const ROW: readonly MoveAction[] = ["left", "down", "up", "right"];
const moves = computed(() => {
  if (hasAllMoves.value) return MOVE_ACTIONS;
  const { route, mine, side } = view.value;
  return ROW.filter((action) =>
    has(usedIn(route) | mine, toRelative(action, side)),
  );
});
const attacks = computed(() => {
  const { route, mine } = view.value;
  return isFree.value
    ? ATTACKS
    : ATTACKS.filter(
        (attack) => has(mine, attack) || attacksOf(route).includes(attack),
      );
});

const keys = computed<KeyViews>(() => {
  const { mineKeys, correctKeys } = view.value;
  const wrong = Object.fromEntries(
    Object.entries(mineKeys).filter(([, key]) => key.state === "wrong"),
  ) as KeyViews;
  return { ...mineKeys, ...correctKeys, ...wrong };
});
const codes = computed<Record<string, CodeView>>(() =>
  Object.fromEntries(
    (Object.entries(keys.value) as [RelInput, CodeView][]).flatMap(
      ([input, item]) =>
        view.value.bindings[toAbsolute(input, view.value.side)].map((code) => [
          code,
          item,
        ]),
    ),
  ),
);
const hasNumpad = computed(() =>
  Object.values(view.value.bindings).some((list) =>
    list.some((code) => code.startsWith("Numpad")),
  ),
);

const history = computed(() => {
  void trainer.version.value;
  return state.hasInputHistory || isFree.value
    ? trainer.session.value.history.slice(-9)
    : null;
});
const press = (code: string): void => trainer.press(code, performance.now());
const release = (code: string): void =>
  trainer.session.value.keyUp(code, performance.now());
</script>

<template>
  <section class="live" aria-label="Your keys">
    <FullKeyboard
      v-if="state.keyboard === 'full'"
      :views="codes"
      :has-numpad="hasNumpad"
    />
    <KeyPanel
      v-else
      :views="keys"
      :bindings="view.bindings"
      :side="view.side"
      :attacks="attacks"
      :moves="moves"
      :down="view.mine"
      :is-row="!hasAllMoves"
      is-touchable
      @press="press"
      @release="release"
    />
    <ol v-if="history" class="history" aria-label="Last inputs">
      <li
        v-for="item in history"
        :key="item.id"
        :class="{ 'is-up': !item.isDown, 'is-wrong': item.isWrong }"
      >
        {{ view.labels.input(item.input) }}<i>{{ item.isDown ? "↓" : "↑" }}</i>
      </li>
      <li v-if="history.length === 0" class="is-empty">
        Your presses show up here
      </li>
    </ol>
  </section>
</template>

<style scoped lang="scss">
.live {
  display: grid;
  align-content: center;
  gap: 10px;
  min-width: 0;
  padding: 10px 16px;
}
.history {
  display: flex;
  justify-content: center;
  gap: 4px;
  height: 24px;
  overflow: hidden;
  li {
    flex: none;
    display: flex;
    align-items: center;
    padding: 0 5px;
    border-radius: 3px;
    background: var(--surface);
    font: 600 14px/1 var(--condensed);
    white-space: nowrap;
  }
  i {
    font-style: normal;
    color: var(--accent);
  }
  .is-up {
    background: none;
    color: var(--muted);
  }
  .is-wrong {
    background: var(--wrong);
    color: var(--on-state);
    i {
      color: inherit;
    }
  }
  .is-empty {
    background: none;
    color: var(--muted);
    font-weight: 500;
  }
}
@media (max-width: 640px) {
  .live {
    padding: 8px 6px;
  }
}
</style>
