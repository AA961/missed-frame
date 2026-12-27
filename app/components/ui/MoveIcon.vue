<script setup lang="ts">
import { computed } from "vue";
import {
  ATTACKS,
  DIRECTION_BITS,
  inputsIn,
  isAttack,
  type Dir,
  type InputMask,
} from "@/types/input";
import { dirOfMask, screenDirOf } from "@/engine/input/direction";

/** One input the way a Tekken command list draws it: an arrow, a star for neutral, and the four buttons with the right ones filled. */
const { mask, isMirrored = false } = defineProps<{
  mask: InputMask;
  isMirrored?: boolean;
}>();
const TURN: Record<Exclude<Dir, "n">, number> = {
  f: 0,
  df: 45,
  d: 90,
  db: 135,
  b: 180,
  ub: 225,
  u: 270,
  uf: 315,
};
const attacks = computed(() => inputsIn(mask).filter(isAttack));
const dir = computed(() => screenDirOf(dirOfMask(mask), isMirrored));
/** An attack alone needs no star. */
const hasDirection = computed(
  () => (mask & DIRECTION_BITS) !== 0 || !attacks.value.length,
);
</script>

<template>
  <span class="move" aria-hidden="true">
    <svg v-if="hasDirection && dir === 'n'" viewBox="0 0 24 24">
      <path
        class="star"
        d="m12 3.500 2.600 5.700 6.200.7-4.600 4.200 1.300 6.100-5.500-3.100-5.500 3.100 1.300-6.100L3.200 9.900l6.200-.7z"
      />
    </svg>
    <svg
      v-else-if="hasDirection"
      viewBox="0 0 24 24"
      :style="{ transform: `rotate(${TURN[dir as Exclude<Dir, 'n'>]}deg)` }"
    >
      <path d="M2.500 9h9.500V3.500L22 12l-10 8.500V15H2.500z" />
    </svg>
    <svg v-if="attacks.length" viewBox="0 0 24 24">
      <circle
        v-for="(attack, index) in ATTACKS"
        :key="attack"
        :class="{ 'is-on': attacks.includes(attack) }"
        :cx="index % 2 ? 17.5 : 6.5"
        :cy="index > 1 ? 17.5 : 6.5"
        r="4.300"
      />
    </svg>
  </span>
</template>

<style scoped>
.move {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}
svg {
  width: var(--icon, 24px);
  height: var(--icon, 24px);
  fill: currentColor;
}
.star,
circle {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.8;
}
.star {
  stroke-linejoin: round;
}
.is-on {
  fill: currentColor;
}
</style>
