<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { ATTACKS, inputsIn, type RelInput } from '@/types/input'
import { toAbsolute } from '@/engine/input/bindings'
import { compareBy, useDemoKeys, usePracticeView, type KeyViews } from '@/composables/usePracticeView'
import { useFrame } from '@/composables/useFrame'
import { useTrainer } from '@/composables/useTrainer'
import { useSettings } from '@/stores/settings'
import FullKeyboard, { type CodeView } from '@/components/FullKeyboard.vue'
import KeyPanel from './KeyPanel.vue'

const { state } = useSettings()
const trainer = useTrainer()
const view = usePracticeView()
useDemoKeys()

const now = ref(0)
useFrame((time) => {
  if (view.value.mine && !view.value.isReplay && time - now.value > 60) now.value = time
})

const attacks = computed(() => {
  const session = trainer.session.value
  if (session.config.mode === 'free' && !view.value.isReplay) return ATTACKS
  const used = view.value.technique.routes.reduce((mask, route) => [...route.opening, ...route.loop].reduce((all, step) => all | step.mask, mask), 0)
  const list = inputsIn(used | view.value.mine)
  return ATTACKS.filter((attack) => list.includes(attack))
})

/** With enough room the player always sees which hand or leg each attack button moves. */
const roomy = matchMedia('(min-width: 721px)')
const isRoomy = ref(roomy.matches)
const onRoom = (): void => void (isRoomy.value = roomy.matches)
onMounted(() => roomy.addEventListener('change', onRoom))
onBeforeUnmount(() => roomy.removeEventListener('change', onRoom))
const shownAttacks = computed(() => (isRoomy.value && !view.value.isReplay ? ATTACKS : attacks.value))

const toCodes = (keys: KeyViews): Record<string, CodeView> =>
  Object.fromEntries((Object.entries(keys) as [RelInput, CodeView][]).flatMap(([input, item]) => view.value.bindings[toAbsolute(input, view.value.side)].map((code) => [code, item])))
const hasNumpad = computed(() => Object.values(view.value.bindings).some((codes) => codes.some((code) => code.startsWith('Numpad'))))

const history = computed(() => {
  void trainer.version.value
  const items = trainer.session.value.history
  return items.slice(-9).map((item, index, list) => ({ ...item, gap: index > 0 ? Math.round(item.t - list[index - 1].t) : null }))
})
const performanceNow = (): number => performance.now()
const release = (code: string): void => trainer.session.value.keyUp(code, performance.now())
const isDemo = computed(() => {
  void trainer.version.value
  return !view.value.isReplay && !trainer.session.value.isRunning
})
</script>

<template>
  <div class="compare">
    <section aria-label="My input">
      <header>
        <h3>My input</h3>
        <span class="label">{{ view.side === 'p1' ? 'P1, facing right' : 'P2, facing left' }}</span>
      </header>
      <FullKeyboard v-if="state.keyboard === 'full'" :views="toCodes(view.mineKeys)" :has-numpad="hasNumpad" />
      <KeyPanel v-else :views="view.mineKeys" :bindings="view.bindings" :side="view.side" :attacks="shownAttacks" :now="view.isReplay ? 0 : now" :is-touchable="!view.isReplay" @press="trainer.press($event, performanceNow())" @release="release" />
      <ol v-if="state.hasInputHistory && !view.isReplay" class="history" aria-label="Last inputs">
        <li v-for="item in history" :key="item.id" :class="{ 'is-up': !item.isDown, 'is-wrong': item.isWrong }" :title="item.gap === null ? undefined : `${item.gap} ms after the one before`">
          {{ view.labels.input(item.input) }}<i>{{ item.isDown ? '↓' : '↑' }}</i>
        </li>
        <li v-if="history.length === 0" class="is-empty">Your presses show up here</li>
      </ol>
    </section>
    <section aria-label="Correct input">
      <header>
        <h3>Correct input</h3>
        <span v-if="isDemo" class="label">Demo</span>
        <span v-else-if="view.isReplay" class="modes">
          <button type="button" :aria-pressed="compareBy === 'step'" title="Line up by the input you reached" @click="compareBy = 'step'">By step</button>
          <button type="button" :aria-pressed="compareBy === 'time'" title="Line up by the clock" @click="compareBy = 'time'">By time</button>
        </span>
        <span v-else class="label">Next</span>
      </header>
      <FullKeyboard v-if="state.keyboard === 'full'" :views="toCodes(view.correctKeys)" :has-numpad="hasNumpad" />
      <KeyPanel v-else :views="view.correctKeys" :bindings="view.bindings" :side="view.side" :attacks="attacks" :is-dimmed="view.correct === null" />
      <p v-if="state.hasInputHistory && !view.isReplay" class="target">
        <template v-if="view.correct === null">Hidden. {{ state.hasGuide ? 'Do it from memory.' : 'Guidance is off.' }}</template>
        <template v-else>{{ view.labels.state(view.correct) }}</template>
      </p>
    </section>
  </div>
</template>

<style scoped lang="scss">
.compare { display: grid; grid-template-columns: 1fr 1fr; min-width: 0; }
section { container: keys / inline-size; display: grid; grid-template-rows: auto 1fr auto; gap: 8px; min-width: 0; padding: 10px 14px; border-right: 1px solid var(--line); }
header { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 26px; }
h3 { font-size: 17px; white-space: nowrap; }
.modes { display: flex; button { border: 0; background: none; padding: 3px 7px; font: 600 14px/1.2 var(--condensed); color: var(--muted); border-bottom: 2px solid transparent; &[aria-pressed='true'] { color: var(--text); border-color: var(--accent); } } }
.history {
  display: flex; justify-content: center; gap: 4px; height: 24px; overflow: hidden;
  li { flex: none; display: flex; align-items: center; padding: 0 5px; border-radius: 3px; background: var(--raised); font: 600 14px/1 var(--condensed); white-space: nowrap; }
  i { font-style: normal; color: var(--hold); }
  .is-up { background: none; color: var(--muted); i { color: var(--release); } }
  .is-wrong { background: var(--wrong); color: var(--on-state); i { color: inherit; } }
  .is-empty { background: none; color: var(--muted); font-weight: 500; }
}
.target { height: 24px; max-width: none; text-align: center; font: 600 16px/24px var(--condensed); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
@media (max-width: 640px) { section { padding: 8px 6px; } h3 { font-size: 16px; } .label { display: none; } }
</style>
