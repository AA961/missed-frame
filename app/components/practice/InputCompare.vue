<script setup lang="ts">
import { computed } from "vue";
import { ATTACKS, has, type RelInput } from "@/types/input";
import { toAbsolute } from "@/engine/input/bindings";
import {
  attacksOf,
  compareBy,
  usePracticeView,
  type KeyViews,
} from "@/composables/usePracticeView";
import { useSettings } from "@/stores/settings";
import FullKeyboard, { type CodeView } from "@/components/FullKeyboard.vue";
import KeyPanel from "./KeyPanel.vue";

/** The player's keys beside the right ones, at the moment the replay shows. */
const { state } = useSettings();
const view = usePracticeView();
const attacks = computed(() =>
  ATTACKS.filter(
    (attack) =>
      has(view.value.mine, attack) ||
      attacksOf(view.value.route).includes(attack),
  ),
);
const toCodes = (keys: KeyViews): Record<string, CodeView> =>
  Object.fromEntries(
    (Object.entries(keys) as [RelInput, CodeView][]).flatMap(([input, item]) =>
      view.value.bindings[toAbsolute(input, view.value.side)].map((code) => [
        code,
        item,
      ]),
    ),
  );
const hasNumpad = computed(() =>
  Object.values(view.value.bindings).some((codes) =>
    codes.some((code) => code.startsWith("Numpad")),
  ),
);
</script>

<template>
  <div class="compare">
    <section
      v-for="part in [
        { name: 'My input', keys: view.mineKeys, mask: view.mine },
        {
          name: 'Correct input',
          keys: view.correctKeys,
          mask: view.correct ?? 0,
        },
      ]"
      :key="part.name"
      :aria-label="part.name"
    >
      <header>
        <h3>{{ part.name }}</h3>
        <span class="notation">{{ view.labels.notation(part.mask) }}</span>
        <span v-if="part.name === 'Correct input'" class="modes">
          <button
            type="button"
            :aria-pressed="compareBy === 'step'"
            title="Line up by the input you reached"
            @click="compareBy = 'step'"
          >
            By step
          </button>
          <button
            type="button"
            :aria-pressed="compareBy === 'time'"
            title="Line up by the clock"
            @click="compareBy = 'time'"
          >
            By time
          </button>
        </span>
      </header>
      <FullKeyboard
        v-if="state.keyboard === 'full'"
        :views="toCodes(part.keys)"
        :has-numpad="hasNumpad"
      />
      <KeyPanel
        v-else
        :views="part.keys"
        :bindings="view.bindings"
        :side="view.side"
        :attacks="attacks"
      />
    </section>
  </div>
</template>

<style scoped lang="scss">
.compare {
  display: grid;
  grid-template-columns: 1fr 1fr;
  min-width: 0;
}
section {
  container: keys / inline-size;
  display: grid;
  grid-template-rows: auto 1fr;
  gap: 8px;
  min-width: 0;
  padding: 10px 14px;
  border-right: 1px solid var(--line);
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 26px;
}
h3 {
  font-size: 19px;
  white-space: nowrap;
}
.modes {
  display: flex;
  button {
    border: 0;
    background: none;
    padding: 3px 7px;
    font: 600 14px/1.2 var(--condensed);
    color: var(--muted);
    border-bottom: 2px solid transparent;
    &[aria-pressed="true"] {
      color: var(--text);
      border-color: var(--accent);
    }
  }
}
.notation {
  margin-right: auto;
  padding: 1px 8px;
  border-radius: 4px;
  background: var(--raised);
  font: 700 17px/1.3 var(--condensed);
}
@media (max-width: 640px) {
  section {
    padding: 8px 6px;
  }
  h3 {
    font-size: 16px;
  }
}
</style>
