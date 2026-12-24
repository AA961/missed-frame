<script setup lang="ts">
import { computed } from 'vue'
import type { RepResult } from '@/types/result'
import type { Advice } from '@/engine/coaching/explain'
import { DIR_NAMES, dirOfMask } from '@/engine/input/direction'
import { codeLabel } from '@/engine/input/bindings'
import { usePracticeView } from '@/composables/usePracticeView'
import { useTrainer } from '@/composables/useTrainer'
import { useSettings } from '@/stores/settings'
import { MISTAKE_CODES } from '@/types/result'
import { notesFor } from '@/techniques/library'
import AppIcon from '@/components/ui/AppIcon.vue'
import ElectricLanes from './ElectricLanes.vue'

const { hasLanes = true } = defineProps<{ hasLanes?: boolean }>()
const trainer = useTrainer()
const { state } = useSettings()
const view = usePracticeView()

interface Note extends Partial<Advice> {
  tone: 'good' | 'bad' | 'neutral'
  title: string
  result?: RepResult
}

const live = computed<Note>(() => {
  void trainer.version.value
  const { outcome, results, technique } = trainer.session.value
  if (outcome?.type === 'rep') return { ...trainer.adviceFor(outcome.result), tone: outcome.result.isOk ? 'good' : 'bad', result: outcome.result }
  if (outcome?.type === 'wall') return { tone: 'neutral', title: 'Wall reached', what: 'No more room this way.', fix: 'Reset your position, switch side, or pick another stage length in the options.' }
  if (outcome?.type === 'note') return { tone: 'bad', title: outcome.title, what: outcome.text }
  if (outcome?.type === 'chainEnd') return { tone: 'neutral', title: 'Chain ended', what: 'You let go, so the chain is over. That is fine.', fix: 'Start again from the opening tap.', result: results[results.length - 1] }
  if (outcome?.type === 'detection') return { tone: outcome.detection.isGood ? 'good' : 'neutral', title: outcome.detection.name, what: outcome.detection.detail }
  const [tip] = notesFor(technique, view.value.route).tips
  return { tone: 'neutral', title: technique.name, what: technique.purpose, fix: tip }
})

const replayNote = computed<Note | null>(() => {
  const player = trainer.player.value
  void trainer.pulse.value
  if (!player) return null
  const { activeMistake, inputIndex, replay } = player
  if (activeMistake) return { ...trainer.adviceFor({ isOk: false, mistake: activeMistake.mistake } as RepResult, trainer.replayContext.value), tone: 'bad' }
  const item = replay.inputs[inputIndex]
  if (!item) return { tone: 'neutral', title: 'Before the first input', what: 'Press play, or step with the arrow keys.' }
  const labels = view.value.labels
  return {
    tone: 'neutral',
    title: `Input ${inputIndex + 1} of ${replay.inputs.length}: ${codeLabel(item.code)} ${item.isDown ? 'pressed' : 'released'}`,
    what: `Before: ${labels.state(item.heldBefore)}. After: ${labels.state(item.heldAfter)}, which is ${DIR_NAMES[dirOfMask(item.heldAfter)]}.`,
    fix: `Correct here: ${labels.state(item.expectedMask)}.`,
  }
})
const note = computed(() => replayNote.value ?? live.value)
const detections = computed(() => {
  void trainer.version.value
  return trainer.player.value ? [] : trainer.session.value.detections.slice(1, 6)
})
const hasRecording = computed(() => (void trainer.version.value, trainer.lastRecording.value !== null || trainer.session.value.attempts > 0))
const canPractise = computed(() => !trainer.player.value && note.value.result?.mistake !== undefined && MISTAKE_CODES.includes(note.value.result.mistake.code))
</script>

<template>
  <section class="coach" :class="`is-${note.tone}`" aria-label="Coach">
    <header>
      <h3><AppIcon v-if="note.tone !== 'neutral'" :name="note.tone === 'good' ? 'check' : 'cross'" />{{ note.title }}</h3>
      <button v-if="!trainer.player.value && hasRecording" type="button" class="btn is-small" title="Replay the last attempt in slow motion (P)" @click="trainer.replayLast()"><AppIcon name="play" :size="14" />Replay</button>
      <button v-if="canPractise" type="button" class="btn is-small" title="Practise this mistake on its own" @click="note.result && trainer.practiseMistake(note.result)">Drill it</button>
    </header>
    <template v-if="state.hasCoaching || trainer.player.value">
      <ElectricLanes v-if="hasLanes && note.result?.electric && note.result.segments.length" :result="note.result" />
      <p v-if="note.what">{{ note.what }}</p>
      <p v-if="note.fix" class="fix">{{ note.fix }}</p>
    </template>
    <ul v-if="detections.length" class="row">
      <li v-for="(item, index) in detections" :key="index" class="label">{{ item.name }}</li>
    </ul>
  </section>
</template>

<style scoped lang="scss">
.coach { display: flex; flex-direction: column; gap: 5px; min-width: 0; min-height: 0; padding: 10px 14px; overflow-y: auto; border-top: 3px solid transparent; margin-top: -1px; }
.is-good { border-color: var(--correct); h3 svg { color: var(--correct); } }
.is-bad { border-color: var(--wrong); h3 svg { color: var(--wrong); } }
header { display: flex; align-items: flex-start; gap: 6px; }
h3 { display: flex; align-items: center; gap: 7px; flex: 1; min-height: 30px; }
p { line-height: 1.4; }
.fix { color: var(--muted); }
ul { gap: 4px 12px; }
</style>
