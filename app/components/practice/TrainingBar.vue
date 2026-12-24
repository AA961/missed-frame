<script setup lang="ts">
import { computed } from 'vue'
import { CATEGORIES, CHARACTERS, type Route } from '@/types/technique'
import { CATEGORY_NAMES, CHARACTER_INFO, methodsFor } from '@/techniques/library'
import { MODE_INFO, MODES, type ModeId } from '@/techniques/modes'
import { useTrainer } from '@/composables/useTrainer'
import { useSettings } from '@/stores/settings'
import AppIcon from '@/components/ui/AppIcon.vue'

export type PanelId = 'steps' | 'timing' | 'stats' | 'options'
const panel = defineModel<PanelId | null>('panel', { required: true })

const trainer = useTrainer()
const settings = useSettings()
const { state } = settings

const PANELS: { id: PanelId; name: string }[] = [{ id: 'steps', name: 'Steps' }, { id: 'timing', name: 'Timing' }, { id: 'stats', name: 'Stats' }, { id: 'options', name: 'Options' }]
const SPEEDS = Array.from({ length: 23 }, (_, index) => Math.round((0.1 + index * 0.05) * 100) / 100)

const groups = computed(() => CATEGORIES.map((id) => ({ id, name: CATEGORY_NAMES[id], items: settings.available.filter((item) => item.category === id) })).filter((group) => group.items.length))
const methods = computed(() => methodsFor(settings.technique, state.character))
const isPossible = (route: Route): boolean => !route.needsNeutralSocd || trainer.hasOpposites.value
const isRunning = computed(() => (void trainer.version.value, trainer.session.value.isRunning))
const speedChoices = computed(() => (SPEEDS.includes(state.speed) ? SPEEDS : [...SPEEDS, state.speed].sort((a, b) => a - b)))
const pick = (event: Event): string => (event.target as HTMLSelectElement).value
const chooseTechnique = (id: string): void => {
  state.techniqueId = id
  if (state.mode === 'challenge' || state.mode === 'custom') trainer.setMode('rhythm')
}
</script>

<template>
  <div class="bar" role="toolbar" aria-label="Training">
    <button type="button" class="btn is-primary start" @click="trainer.toggle()"><AppIcon :name="isRunning ? 'stop' : 'play'" />{{ isRunning ? 'Stop' : 'Start' }}</button>
    <select class="field" aria-label="Character" :value="state.character" @change="state.character = pick($event) as typeof state.character">
      <option v-for="id in CHARACTERS" :key="id" :value="id">{{ CHARACTER_INFO[id].name }}</option>
    </select>
    <select class="field technique" aria-label="Technique" :value="settings.technique.id" @change="chooseTechnique(pick($event))">
      <optgroup v-for="group in groups" :key="group.id" :label="group.name"><option v-for="item in group.items" :key="item.id" :value="item.id">{{ item.name }}</option></optgroup>
    </select>
    <select v-if="methods.length > 1" class="field method" aria-label="Method" :value="trainer.routeId.value" @change="state.routes[settings.technique.id] = pick($event)">
      <option v-for="route in methods" :key="route.id" :value="route.id" :disabled="!isPossible(route)">{{ route.name }}{{ isPossible(route) ? '' : ' (keyboards)' }}</option>
      <option value="any">Any of these</option>
    </select>
    <select class="field mode" aria-label="Mode" :value="state.mode" :title="MODE_INFO[state.mode].summary" @change="trainer.setMode(pick($event) as ModeId)">
      <option v-for="id in MODES" :key="id" :value="id">{{ MODE_INFO[id].name }}</option>
    </select>
    <button type="button" class="btn side" title="Switch side (Tab while practising)" :aria-label="`Side ${state.side.toUpperCase()}. Switch side`" @click="trainer.switchSide()"><AppIcon name="swap" :size="16" />{{ state.side.toUpperCase() }}</button>
    <button type="button" class="btn timing" :class="{ 'is-on': state.isTimed }" :aria-pressed="state.isTimed" title="Timing checks (T)" @click="state.isTimed = !state.isTimed"><i />Timing {{ state.isTimed ? 'on' : 'off' }}</button>
    <select v-model.number="state.speed" class="field speed" aria-label="Speed" title="Speed">
      <option v-for="speed in speedChoices" :key="speed" :value="speed">{{ Math.round(speed * 100) }}%</option>
    </select>
    <div class="panels">
      <button v-for="item in PANELS" :key="item.id" type="button" class="btn is-quiet" :class="{ 'is-on': panel === item.id }" :aria-pressed="panel === item.id" @click="panel = panel === item.id ? null : item.id">{{ item.name }}</button>
    </div>
  </div>
</template>

<style scoped lang="scss">
.bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 7px 14px; border-bottom: 1px solid var(--line); background: var(--surface); }
.start { min-width: 88px; }
.technique { width: 214px; }
.method { width: 170px; }
.mode { width: 134px; }
.side { padding: 0 11px; }
.timing { min-width: 104px; padding: 0 12px; i { width: 9px; height: 9px; border-radius: 50%; border: 2px solid var(--muted); } &.is-on i { background: var(--accent); border-color: var(--accent); } }
.speed { width: 86px; }
.panels { display: flex; gap: 2px; margin-left: auto; }
@media (max-width: 720px) {
  .bar { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; padding: 8px 10px; }
  .bar > * { width: 100%; min-width: 0; }
  .start, .side, .timing { grid-column: span 2; padding: 0 6px; }
  .technique { grid-column: span 4; order: -1; }
  .bar > select:nth-of-type(1) { grid-column: span 2; order: -1; }
  .method, .mode { grid-column: span 2; }
  .speed { grid-column: span 2; }
  .panels { grid-column: 1 / -1; justify-content: space-between; margin: 0; }
}
</style>
