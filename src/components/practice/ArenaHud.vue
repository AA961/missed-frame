<script setup lang="ts">
import { computed, ref } from 'vue'
import type { RepResult, Verdict } from '@/types/result'
import { describeMove, explain, keysOf } from '@/engine/coaching/explain'
import { useFrame } from '@/composables/useFrame'
import { handsDemo } from '@/composables/useLiveHands'
import { usePracticeView } from '@/composables/usePracticeView'
import { useTrainer } from '@/composables/useTrainer'
import { useSettings } from '@/stores/settings'
import SequenceStrip from '@/components/SequenceStrip.vue'

const trainer = useTrainer()
const { state } = useSettings()
const view = usePracticeView()

const VERDICTS: Record<Verdict, string> = {
  perfect: 'Perfect', good: 'Good', early: 'Early', late: 'Late', correct: 'Correct', wgf: 'Wind God Fist', electric: 'Electric', perfectElectric: 'Perfect electric', miss: 'Missed',
}
const isIdle = ref(true)
useFrame((now) => {
  const session = trainer.session.value
  const last = session.history[session.history.length - 1]
  const next = !last || now - last.t > 900
  if (next !== isIdle.value) isIdle.value = next
})

const session = computed(() => {
  void trainer.version.value
  return trainer.session.value
})

/** A short word beside the fighter after each rep. */
const popup = computed(() => {
  const { outcome, isRunning } = (void trainer.version.value, trainer.session.value)
  if (!outcome || !isRunning || trainer.player.value) return null
  if (outcome.type === 'wall') return { key: outcome.at, text: 'Wall reached', tone: 'neutral' }
  if (outcome.type === 'detection') return { key: outcome.at, text: outcome.detection.name, tone: outcome.detection.isGood ? 'good' : 'neutral' }
  if (outcome.type === 'note') return { key: outcome.at, text: outcome.title, tone: 'bad' }
  if (outcome.type === 'chainEnd') return null
  return { key: outcome.at, ...wordFor(outcome.result) }
})
const wordFor = (result: RepResult): { text: string; tone: string } => {
  if (result.isOk) {
    const electric = view.value.technique.electric
    const name = result.verdict === 'electric' && electric ? electric.electricName : result.verdict === 'wgf' && electric ? electric.moveName : VERDICTS[result.verdict]
    return { text: name, tone: result.verdict === 'perfectElectric' ? 'gold' : result.verdict === 'electric' ? 'electric' : 'good' }
  }
  const { mistake } = result
  const delta = mistake?.deltaFrames
  if (delta && (mistake.code === 'timingEarly' || mistake.code === 'timingLate' || mistake.code === 'attackEarly' || mistake.code === 'attackLate')) {
    return { text: `${delta < 0 ? 'Early' : 'Late'}, ${Math.abs(delta)} ${Math.abs(delta) === 1 ? 'frame' : 'frames'}`, tone: 'bad' }
  }
  return { text: mistake ? explain(mistake, trainer.coachContext.value).title : VERDICTS[result.verdict], tone: 'bad' }
}

const step = computed(() => {
  void trainer.version.value
  const { runner } = trainer.session.value
  if (!trainer.session.value.isRunning) return { index: handsDemo.value?.index ?? -1, wrong: -1 }
  if (!runner) return { index: -1, wrong: -1 }
  if (runner.phase === 'fix') return { index: -2, wrong: runner.index }
  if (runner.phase === 'running') return { index: runner.index, wrong: -1 }
  // With back still held the chain goes on from its resting step, so the opening is not asked for again.
  return { index: runner.recoveryMask ? runner.stepCount - 1 : -1, wrong: -1 }
})

/** One line that says what the fingers do next. */
const prompt = computed<{ text: string; tone?: string } | null>(() => {
  void trainer.version.value
  const current = trainer.session.value
  const context = { bindings: view.value.bindings, side: view.value.side, technique: view.value.technique, mover: view.value.mover }
  if (trainer.player.value) return null
  if (current.countdownLeft > 0) return { text: String(current.countdownLeft) }
  if (current.config.mode === 'free') return { text: current.isRunning ? 'Move as you like. Every move gets its name.' : 'Press any move key to begin.' }
  const first = current.route.opening[0] ?? current.route.loop[0]
  if (!current.isRunning) {
    if (current.scenario) return { text: 'Press start, then watch the partner.' }
    return { text: first ? `Press ${keysOf(first.mask, context)} to begin` : 'Press start' }
  }
  const { outcome, runner, scenario } = current
  if (scenario && !scenario.isAnswering) return { text: scenario.phase === 'windup' ? 'Now' : scenario.phase === 'done' ? 'Reset your hands' : 'Watch the partner' }
  const expected = current.expectedMask
  if (current.areGuidesHidden || !state.hasGuide || !runner || expected === null) return null
  if (outcome?.type === 'wall' && !current.mask) return { text: state.stageMode === 'wallToWall' ? 'Wall reached. Switch side to go back.' : 'Wall reached. Reset your position to go again.', tone: 'wait' }
  const isLearning = current.config.mode === 'learn'
  if (runner.phase === 'broken' || runner.phase === 'fix') return { text: describeMove(current.mask, expected, context), tone: 'fix' }
  if (!isLearning && !isIdle.value) return null
  if (expected === current.mask) return { text: `${runner.isWaitingForHold ? 'Keep holding' : 'Hold'} ${keysOf(current.mask, context)}` }
  return { text: describeMove(current.mask, expected, context) }
})

const distance = computed(() => {
  void trainer.pulse.value
  void trainer.version.value
  return Math.abs(trainer.session.value.travelled)
})
const status = computed(() => trainer.status.value)
const isStripShown = computed(() => {
  const current = session.value
  return !trainer.player.value && state.hasGuide && !current.areGuidesHidden && current.config.mode !== 'free' && !(current.scenario && !current.scenario.needsRunner)
})
</script>

<template>
  <div class="hud">
    <div v-if="status && !trainer.player.value" class="status">
      <span class="label">{{ status.label }}</span>
      <strong>{{ status.value }}</strong>
      <span v-if="status.progress !== null" class="meter"><i :style="{ width: `${Math.max(0, Math.min(1, status.progress)) * 100}%` }" /></span>
      <span v-if="status.note" class="label">{{ status.note }}</span>
    </div>
    <dl v-if="!trainer.player.value && session.attempts > 0" class="score">
      <div><dt>In a row</dt><dd>{{ session.streak }}</dd></div>
      <div><dt>Clean</dt><dd>{{ session.accuracy === null ? '–' : `${Math.round(session.accuracy * 100)}%` }}</dd></div>
      <div class="wide"><dt>Distance</dt><dd class="num">{{ distance.toFixed(1) }} m</dd></div>
    </dl>
    <p v-if="popup" :key="popup.key" class="popup" :class="`is-${popup.tone}`" role="status">{{ popup.text }}</p>
    <div class="foot">
      <p v-if="prompt" class="prompt" :class="prompt.tone && `is-${prompt.tone}`" aria-live="polite">{{ prompt.text }}</p>
      <SequenceStrip v-if="isStripShown" :route="view.route" :labels="view.labels" :index="step.index" :wrong-index="step.wrong" />
    </div>
  </div>
</template>

<style scoped lang="scss">
.hud { position: absolute; inset: 0; container-type: inline-size; pointer-events: none; }
.status { position: absolute; top: 54px; left: 12px; display: grid; gap: 1px; max-width: 46%; padding: 7px 12px; border-radius: var(--radius); background: color-mix(in srgb, var(--surface) 86%, transparent); strong { font: 600 20px/1.2 var(--condensed); } }
.meter { height: 4px; margin: 4px 0 2px; border-radius: 2px; background: var(--line-strong); overflow: hidden; i { display: block; height: 100%; background: var(--accent); } }
.score {
  position: absolute; top: 10px; right: 12px; display: flex; gap: 16px; padding: 6px 12px; border-radius: var(--radius); background: color-mix(in srgb, var(--surface) 80%, transparent);
  dt { font: 500 13px/1.2 var(--condensed); color: var(--muted); }
  dd { font: 700 21px/1.1 var(--condensed); }
  .wide { min-width: 58px; }
}
.popup {
  position: absolute; top: 8px; left: 50%; translate: -50% 0; max-width: 60%; padding: 3px 16px; border-radius: var(--radius); font: 700 26px/1.25 var(--condensed); text-align: center;
  background: color-mix(in srgb, var(--surface) 88%, transparent); border-left: 4px solid var(--line-strong); animation: pop 1500ms ease-out both;
  &.is-good { border-color: var(--correct); }
  &.is-bad { border-color: var(--wrong); animation-duration: 2600ms; }
  &.is-electric { background: var(--electric); color: #fff; border-color: #fff; }
  &.is-gold { background: var(--perfect); color: var(--on-state); border-color: #fff; }
}
@keyframes pop { 0% { opacity: 0; transform: translateY(8px); } 6%, 72% { opacity: 1; transform: none; } 100% { opacity: 0; } }
.foot { position: absolute; inset: auto 10px 7px; display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: center; gap: 6px 12px; }
.prompt { max-width: 100%; padding: 4px 14px; border-radius: var(--radius); background: color-mix(in srgb, var(--surface) 90%, transparent); font: 600 21px/1.3 var(--condensed); text-align: center; &.is-fix { box-shadow: inset 4px 0 0 var(--release); } }
// Beside the hands there is no room between the buttons and the score.
@container (max-width: 900px) { .popup { top: 56px; max-width: 80%; } }
@media (max-width: 640px) {
  .prompt { font-size: 18px; }
  .popup { top: 54px; font-size: 22px; }
  .status { max-width: 58%; strong { font-size: 17px; } }
  .score { gap: 12px; padding: 5px 9px; .wide { display: none; } }
}
@media (prefers-reduced-motion: reduce) { .popup { animation: none; } }
</style>
