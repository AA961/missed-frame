<script setup lang="ts">
import { computed } from "vue";
import {
  ATTACKS,
  BIT,
  has,
  type Attack,
  type InputMask,
  type RelInput,
  type Side,
} from "@/types/input";
import { DIR_NAMES, notationOf } from "@/engine/input/direction";
import {
  codeLabel,
  MOVE_ACTIONS,
  toRelative,
  type Bindings,
  type MoveAction,
} from "@/engine/input/bindings";
import type { KeyViews } from "@/composables/usePracticeView";
import { LEFT_COLOR, RIGHT_COLOR } from "@/render/fighter/outfits";

const {
  views,
  bindings,
  side,
  attacks,
  moves = MOVE_ACTIONS,
  down = 0,
  isRow = false,
  isDimmed = false,
  isTouchable = false,
} = defineProps<{
  views: KeyViews;
  bindings: Bindings;
  side: Side;
  /** Attack buttons this technique uses. */
  attacks: readonly Attack[];
  /** Directions to show. */
  moves?: readonly MoveAction[];
  /** What the player really holds. Those keys look pressed. */
  down?: InputMask;
  /** All keys side by side instead of as they lie on the keyboard. */
  isRow?: boolean;
  isDimmed?: boolean;
  isTouchable?: boolean;
}>();
const emit = defineEmits<{ press: [code: string]; release: [code: string] }>();

interface Key {
  id: string;
  code: string;
  input: RelInput;
  label: string;
  /** The input in Tekken notation, and in words. */
  notation: string;
  name: string;
  area: string;
  /** Left limbs are blue and right limbs red, as on the fighter. */
  color?: string;
}

const LIMBS: Record<Attack, { name: string; color: string }> = {
  1: { name: "Left punch", color: LEFT_COLOR },
  2: { name: "Right punch", color: RIGHT_COLOR },
  3: { name: "Left kick", color: LEFT_COLOR },
  4: { name: "Right kick", color: RIGHT_COLOR },
};
const NAMES = {
  up: DIR_NAMES.u,
  down: DIR_NAMES.d,
  back: DIR_NAMES.b,
  fwd: DIR_NAMES.f,
} as const;

const keys = computed<Key[]>(() => {
  const directions = moves.map((action) => {
    const input = toRelative(action, side) as keyof typeof NAMES;
    return {
      id: action,
      code: bindings[action][0] ?? "",
      input,
      label: codeLabel(bindings[action][0] ?? ""),
      notation: notationOf(BIT[input]),
      name: NAMES[input],
      area: action,
    };
  });
  const buttons = ATTACKS.filter((attack) => attacks.includes(attack)).map(
    (attack) => ({
      id: attack,
      code: bindings[attack][0] ?? "",
      input: attack as RelInput,
      label: codeLabel(bindings[attack][0] ?? ""),
      notation: attack,
      name: LIMBS[attack].name,
      area: `a${attack}`,
      color: LIMBS[attack].color,
    }),
  );
  return [...directions, ...buttons];
});
const onTouch = (event: PointerEvent, key: Key): void => {
  if (!isTouchable || !key.code || event.pointerType === "mouse") return;
  event.preventDefault();
  emit("press", key.code);
};
const viewOf = (key: Key) => views[key.input];
</script>

<template>
  <div
    class="keys"
    :class="{
      'has-attacks': attacks.length > 0,
      'is-dimmed': isDimmed,
      'is-touchable': isTouchable,
      'is-row': isRow,
    }"
  >
    <div
      v-for="key in keys"
      :key="key.id"
      class="key"
      :class="[
        `is-${viewOf(key)?.state ?? 'idle'}`,
        { 'is-down': has(down, key.input) },
      ]"
      :style="isRow ? undefined : { gridArea: key.area }"
      @pointerdown="onTouch($event, key)"
      @pointerup="emit('release', key.code)"
      @pointercancel="emit('release', key.code)"
      @contextmenu.prevent
    >
      <small
        class="notation"
        :style="key.color && { background: key.color }"
        :class="{ 'is-attack': key.color }"
        >{{ key.notation }}</small
      >
      <strong :class="{ 'is-long': key.label.length > 2 }">{{
        key.label
      }}</strong>
      <span class="word">{{ viewOf(key)?.text || key.name }}</span>
    </div>
  </div>
</template>

<style scoped lang="scss">
.keys {
  display: grid;
  justify-content: center;
  gap: 5px;
  align-content: center;
  grid-template-areas: ". up ." "left down right";
  grid-template-rows: repeat(2, var(--key-h, 52px));
  grid-template-columns: repeat(3, var(--key-w, 60px));
  &.has-attacks {
    grid-template-areas: ". up . gap a1 a2" "left down right gap a3 a4";
    grid-template-columns: repeat(3, var(--key-w, 60px)) 8px repeat(
        2,
        var(--key-w, 60px)
      );
  }
  &.is-dimmed {
    opacity: 0.35;
  }
}
.is-row {
  display: flex;
  gap: 8px;
}
.key {
  position: relative;
  display: grid;
  place-content: center;
  justify-items: center;
  min-width: var(--key-w, 60px);
  min-height: var(--key-h, 52px);
  overflow: hidden;
  border: 2px solid var(--line-strong);
  border-bottom-width: 5px;
  border-radius: 8px;
  background: var(--surface);
  color: var(--text);
  line-height: 1;
  strong {
    font: 700 26px/1 var(--condensed);
    &.is-long {
      font-size: 16px;
    }
  }
}
@media (pointer: coarse) {
  .is-touchable {
    touch-action: none;
    user-select: none;
  }
}
.notation {
  position: absolute;
  top: 0;
  left: 0;
  min-width: 18px;
  padding: 2px 5px 3px;
  border-radius: 0 0 5px;
  background: var(--raised);
  color: var(--text);
  font: 700 14px/1 var(--condensed);
  text-align: center;
  &.is-attack {
    color: #270811;
  }
}
.word {
  margin-top: 3px;
  font: 500 14px/1.1 var(--condensed);
  color: var(--muted);
  white-space: nowrap;
  &::first-letter {
    text-transform: uppercase;
  }
}
.is-down {
  border-bottom-width: 2px;
}
.is-press {
  border-color: var(--accent);
  color: var(--accent);
  .word {
    color: inherit;
  }
}
.is-held,
.is-keep {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--on-accent);
  .word {
    color: inherit;
  }
}
.is-release {
  border-color: var(--release);
  color: var(--release);
  .word {
    color: inherit;
  }
}
.is-wrong {
  background: var(--wrong);
  border-color: var(--wrong);
  color: var(--on-state);
  .word {
    color: inherit;
  }
}
// With a panel open beside the stage there is less room for the keys.
@container keys (max-width: 340px) {
  .keys {
    --key-w: 50px;
    .word {
      font-size: 12px;
    }
  }
}
@media (max-width: 420px) {
  .keys {
    --key-w: 46px;
  }
}
</style>
