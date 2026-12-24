<script setup lang="ts">
import { computed } from 'vue'
import { inputsIn, type InputMask } from '@/types/input'
import type { Route, Step } from '@/types/technique'
import type { Labels } from '@/composables/useLabels'

const { route, labels, index = -1, wrongIndex = -1, hasFrames = false } = defineProps<{
  route: Route
  labels: Labels
  /** The step the player is in. */
  index?: number
  wrongIndex?: number
  hasFrames?: boolean
}>()

/** Inputs that stay down through the whole loop are shown once, above it, as a hold. */
const anchor = computed<InputMask>(() => (route.loop.length > 1 ? route.loop.reduce((mask, step) => mask & step.mask, -1) : 0))
const textOf = (step: Step, held: InputMask): string => (step.mask === 0 ? labels.rest : step.mask === held ? '·' : labels.state(step.mask & ~held))
const titleOf = (step: Step): string => `${labels.state(step.mask)}, ${step.ideal} frames (target ${step.min} to ${step.max})`
const stateOf = (position: number): string => (position === wrongIndex ? 'is-wrong' : position === index ? 'is-current' : position === index + 1 || (index < 0 && position === 0) ? 'is-next' : '')
</script>

<template>
  <div class="strip">
    <ol v-if="route.opening.length" class="part">
      <li v-for="(step, position) in route.opening" :key="position" :class="[stateOf(position), { 'is-neutral': step.mask === 0 }]" :title="titleOf(step)">
        <b>{{ textOf(step, 0) }}</b><small v-if="hasFrames" class="num">{{ step.ideal }}f</small>
      </li>
    </ol>
    <div v-if="route.loop.length" class="loop" :class="{ 'is-anchored': anchor }">
      <span class="band">{{ anchor ? `Keep ${inputsIn(anchor).map(labels.key).join(' + ')} held` : '' }}<em>repeat</em></span>
      <ol class="part">
        <li v-for="(step, position) in route.loop" :key="position" :class="[stateOf(route.opening.length + position), { 'is-neutral': step.mask === anchor }]" :title="titleOf(step)">
          <b>{{ textOf(step, anchor) }}</b><small v-if="hasFrames" class="num">{{ step.ideal }}f</small>
        </li>
      </ol>
    </div>
  </div>
</template>

<style scoped lang="scss">
.strip { display: flex; align-items: flex-end; gap: 10px; max-width: 100%; }
.part { display: flex; gap: 4px; flex-wrap: wrap; }
li {
  display: grid; justify-items: center; align-content: center; min-width: 34px; min-height: 34px; padding: 0 9px;
  border: 1px solid var(--line-strong); border-radius: var(--radius); background: color-mix(in srgb, var(--surface) 88%, transparent); white-space: nowrap;
  b { font: 700 18px/1.2 var(--condensed); }
  small { font: 500 13px/1 var(--condensed); color: var(--muted); padding-bottom: 3px; }
}
.is-neutral { min-width: 24px; padding: 0 6px; color: var(--muted); border-color: var(--line); }
.is-current { background: var(--hold); border-color: var(--hold); color: var(--on-state); small { color: inherit; } }
.is-next { box-shadow: inset 0 0 0 2px var(--expected); border-color: var(--expected); }
.is-wrong { background: var(--wrong); border-color: var(--wrong); color: var(--on-state); }
.loop { display: grid; gap: 3px; }
.band {
  display: flex; justify-content: space-between; gap: 14px; padding: 2px 8px; border-radius: 3px; background: color-mix(in srgb, var(--surface) 80%, transparent); font: 600 14px/1.3 var(--condensed); white-space: nowrap;
  em { font-style: normal; color: var(--muted); margin-left: auto; }
}
.is-anchored .band { background: var(--hold); color: var(--on-state); em { color: inherit; } }
</style>
