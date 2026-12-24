<script setup lang="ts">
import { computed } from 'vue'
import { ATTACKS, type RelInput, type Side } from '@/types/input'
import { codeLabel, toRelative, type Bindings, type MoveAction } from '@/engine/input/bindings'
import type { Attack } from '@/types/input'
import type { KeyViews } from '@/composables/usePracticeView'
import { LEFT_COLOR, RIGHT_COLOR } from '@/render/fighter/outfits'

const { views, bindings, side, attacks, now = 0, isDimmed = false, isTouchable = false } = defineProps<{
  views: KeyViews
  bindings: Bindings
  side: Side
  /** Attack buttons this technique uses. */
  attacks: readonly Attack[]
  now?: number
  isDimmed?: boolean
  isTouchable?: boolean
}>()
const emit = defineEmits<{ press: [code: string]; release: [code: string] }>()

interface Key {
  id: string
  code: string
  input: RelInput
  label: string
  hint: string
  area: string
  /** What an attack button moves. */
  limb?: { name: string; color: string }
}

const LIMBS: Record<Attack, { name: string; color: string }> = {
  1: { name: 'Left punch', color: LEFT_COLOR }, 2: { name: 'Right punch', color: RIGHT_COLOR }, 3: { name: 'Left kick', color: LEFT_COLOR }, 4: { name: 'Right kick', color: RIGHT_COLOR },
}
const HINTS: Record<MoveAction, string> = { up: '↑', left: '←', down: '↓', right: '→' }

const keys = computed<Key[]>(() => {
  const moves = (['up', 'left', 'down', 'right'] as const).map((action) => ({
    id: action, code: bindings[action][0] ?? '', input: toRelative(action, side), label: codeLabel(bindings[action][0] ?? ''), hint: HINTS[action], area: action,
  }))
  const buttons = ATTACKS.filter((attack) => attacks.includes(attack)).map((attack) => ({
    id: attack, code: bindings[attack][0] ?? '', input: attack as RelInput, label: codeLabel(bindings[attack][0] ?? ''), hint: attack, area: `a${attack}`, limb: LIMBS[attack],
  }))
  return [...moves, ...buttons]
})
const onTouch = (event: PointerEvent, key: Key): void => {
  if (!isTouchable || !key.code || event.pointerType === 'mouse') return
  event.preventDefault()
  emit('press', key.code)
}
const viewOf = (key: Key) => views[key.input]
const heldFor = (key: Key): number => {
  const since = viewOf(key)?.since
  return since === undefined || !now ? 0 : Math.max(0, now - since)
}
</script>

<template>
  <div class="keys" :class="{ 'has-attacks': attacks.length > 0, 'is-dimmed': isDimmed, 'is-touchable': isTouchable }">
    <div
      v-for="key in keys" :key="key.id" class="key" :class="`is-${viewOf(key)?.state ?? 'idle'}`" :style="{ gridArea: key.area }"
      @pointerdown="onTouch($event, key)" @pointerup="emit('release', key.code)" @pointercancel="emit('release', key.code)" @contextmenu.prevent
    >
      <small class="hint" :class="{ 'is-limb': key.limb }" :style="key.limb && { background: key.limb.color }">{{ key.hint }}</small>
      <strong :class="{ 'is-long': key.label.length > 2 }">{{ key.label }}</strong>
      <span class="word">{{ viewOf(key)?.text || key.limb?.name }}</span>
      <i v-if="heldFor(key)" class="bar" :style="{ width: `${Math.min(100, heldFor(key) / 10)}%` }" />
    </div>
  </div>
</template>

<style scoped lang="scss">
.keys {
  display: grid; justify-content: center; gap: 5px;
  align-content: center;
  grid-template-areas: '. up .' 'left down right'; grid-template-rows: repeat(2, var(--key-h, 52px)); grid-template-columns: repeat(3, var(--key-w, 60px));
  &.has-attacks { grid-template-areas: '. up . gap a1 a2' 'left down right gap a3 a4'; grid-template-columns: repeat(3, var(--key-w, 60px)) 8px repeat(2, var(--key-w, 60px)); }
  &.is-dimmed { opacity: 0.35; }
}
.key {
  position: relative; display: grid; place-content: center; justify-items: center; overflow: hidden;
  border: 1px solid var(--line-strong); border-radius: 5px; background: var(--raised); color: var(--muted); line-height: 1;
  strong { font: 700 22px/1 var(--condensed); &.is-long { font-size: 15px; } }
}
@media (pointer: coarse) { .is-touchable { touch-action: none; user-select: none; } }
.hint { position: absolute; top: 4px; left: 6px; font: 500 13px/1 var(--condensed); opacity: 0.8; }
.is-limb { top: 0; left: 0; padding: 2px 5px 3px; border-radius: 3px 0 4px; color: #0b1116; font-weight: 700; opacity: 1; }
.word { min-height: 14px; margin-top: 3px; font: 600 14px/1 var(--condensed); white-space: nowrap; }
.bar { position: absolute; left: 0; bottom: 0; height: 3px; background: currentColor; }

.is-held, .is-keep { background: var(--hold); border-color: var(--hold); color: var(--on-state); }
.is-held { animation: land 260ms ease-out; }
.is-press { border: 2px solid var(--expected); color: var(--expected); background: color-mix(in srgb, var(--expected) 14%, var(--raised)); }
.is-release { border: 2px dashed var(--release); color: var(--release); }
.is-wrong { background: var(--wrong); border-color: var(--wrong); color: var(--on-state); }
@keyframes land { from { background: var(--correct); border-color: var(--correct); } }
@media (max-width: 1100px) { .keys { --key-w: 50px; } }
// With a panel open beside the stage there is less room for the keys.
@container keys (max-width: 340px) { .keys { --key-w: 50px; .word { font-size: 12px; } } }
@media (max-width: 420px) { .keys { --key-w: 44px; } }
</style>
