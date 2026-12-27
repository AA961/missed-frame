<script setup lang="ts">
import type { Cap } from "@/landing/demo";
import KeyCap from "./KeyCap.vue";

/** A sequence as key caps, with arrows for directions, and the notation of the game under them. */
const { caps, step = -1 } = defineProps<{
  caps: readonly Cap[];
  step?: number;
}>();
</script>

<template>
  <ol class="row">
    <li v-for="cap in caps" :key="cap.step">
      <span class="keys">
        <KeyCap
          v-if="cap.arrow"
          :text="cap.arrow"
          :tone="
            cap.isNeutral ? 'quiet' : cap.isDiagonal ? 'direction' : 'plain'
          "
          :name="cap.isNeutral ? 'neutral' : cap.name.split(' and ')[0]"
          :is-active="cap.step === step"
        />
        <template v-for="attack in cap.attacks" :key="attack"
          ><i v-if="cap.arrow">+</i
          ><KeyCap
            :text="attack"
            tone="strike"
            :name="`attack ${attack}`"
            :is-active="cap.step === step"
        /></template>
      </span>
      <small aria-hidden="true">{{ cap.notation }}</small>
    </li>
  </ol>
</template>

<style scoped lang="scss">
.row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--cap-gap, 9px);
}
li {
  display: grid;
  justify-items: center;
  gap: 3px;
}
.keys {
  display: flex;
  align-items: center;
  gap: 6px;
}
small {
  color: var(--muted);
  font: 600 16px/1 var(--condensed);
}
i {
  font-style: normal;
  color: var(--muted);
}
</style>
