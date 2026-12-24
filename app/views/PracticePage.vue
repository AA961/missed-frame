<script setup lang="ts">
import { computed, defineAsyncComponent, ref, watch } from 'vue'
import type { StageMode } from '@/engine/session/practiceSession'
import { useTrainer } from '@/composables/useTrainer'
import { useSettings } from '@/stores/settings'
import AlignmentTable from '@/components/practice/AlignmentTable.vue'
import ArenaHud from '@/components/practice/ArenaHud.vue'
import ArenaView from '@/components/practice/ArenaView.vue'
import ChallengePicker from '@/components/practice/ChallengePicker.vue'
import CoachPanel from '@/components/practice/CoachPanel.vue'
import InputCompare from '@/components/practice/InputCompare.vue'
import LaneView from '@/components/practice/LaneView.vue'
import OptionsPanel from '@/components/practice/OptionsPanel.vue'
import ReplayBar from '@/components/practice/ReplayBar.vue'
import StatsPanel from '@/components/practice/StatsPanel.vue'
import StepsPanel from '@/components/practice/StepsPanel.vue'
import TimingPanel from '@/components/practice/TimingPanel.vue'
import TrainingBar, { type PanelId } from '@/components/practice/TrainingBar.vue'
import AppIcon from '@/components/ui/AppIcon.vue'
import SegmentedControl from '@/components/ui/SegmentedControl.vue'

/** The 3D hands are only loaded when they are switched on. The rest of the page never waits for them. */
const PracticeHands = defineAsyncComponent({ loader: () => import('@/components/controller-lab/PracticeHands.vue'), suspensible: false })

const trainer = useTrainer()
const { state } = useSettings()
const panel = ref<PanelId | null>(state.layout === 'advanced' ? 'timing' : null)
const isSplit = ref(false)
watch(() => state.layout, (layout) => (panel.value = layout === 'advanced' ? (panel.value ?? 'timing') : null))

const isReplay = computed(() => trainer.player.value !== null)
const isFocus = computed(() => state.layout === 'focus')
const ENDS: { value: StageMode; name: string }[] = [{ value: 'walls', name: 'Walls' }, { value: 'wallToWall', name: 'Wall to wall' }, { value: 'endless', name: 'Infinite' }]
/** "Reset at the wall" is a walled stage too. It is chosen under Options. */
const ends = computed<StageMode>({ get: () => (state.stageMode === 'reset' ? 'walls' : state.stageMode), set: (mode) => (state.stageMode = mode) })
const PANEL_NAMES: Record<PanelId, string> = { steps: 'How to do it', timing: 'Timing of the last rep', stats: 'This session', options: 'Practice options' }
</script>

<template>
  <main class="practice" :class="{ 'is-focus': isFocus, 'is-replay': isReplay, 'has-side': (panel || isReplay) && !isFocus }">
    <TrainingBar v-if="!isFocus && !isReplay" v-model:panel="panel" class="bar" />
    <ChallengePicker v-if="!isFocus && !isReplay && (state.mode === 'challenge' || state.mode === 'custom')" class="goal" />
    <div class="stage">
      <template v-if="isReplay && isSplit">
        <div class="half"><ArenaView source="mine" /><span class="tag">My input</span></div>
        <div class="half"><ArenaView source="reference" /><span class="tag">Correct input</span></div>
      </template>
      <template v-else-if="state.lab.hasPracticeHands && !isReplay">
        <div class="half"><ArenaView /><ArenaHud /></div>
        <PracticeHands class="half" />
      </template>
      <template v-else>
        <ArenaView />
        <span v-if="isReplay" class="tag">Solid is you. The ghost shows the correct input.</span>
      </template>
      <ArenaHud v-if="isReplay || !state.lab.hasPracticeHands" />
      <div v-if="!isReplay" class="corner">
        <button v-if="isFocus" type="button" class="btn is-small leave" @click="state.layout = 'beginner'"><AppIcon name="close" :size="15" />Leave focus</button>
        <SegmentedControl v-model="ends" class="ends" label="Stage ends" :options="ENDS" />
        <button type="button" class="btn ends" :class="{ 'is-on': state.lab.hasPracticeHands }" :aria-pressed="state.lab.hasPracticeHands" title="Shows your fingers on your controller while you play" @click="state.lab.hasPracticeHands = !state.lab.hasPracticeHands">Hands</button>
      </div>
    </div>
    <ReplayBar v-if="isReplay" v-model:split="isSplit" class="replay" />
    <LaneView v-else-if="state.hasLane && state.mode !== 'free'" class="lane" />
    <div class="deck">
      <InputCompare />
      <CoachPanel v-if="!isFocus" :has-lanes="panel !== 'timing' || isReplay" />
    </div>
    <aside v-if="isReplay && !isFocus" class="side"><AlignmentTable /></aside>
    <aside v-else-if="panel && !isFocus" class="side">
      <header><h3>{{ PANEL_NAMES[panel] }}</h3><button type="button" class="btn is-small is-icon is-quiet" aria-label="Close panel" @click="panel = null"><AppIcon name="close" :size="16" /></button></header>
      <StepsPanel v-if="panel === 'steps'" />
      <TimingPanel v-else-if="panel === 'timing'" />
      <StatsPanel v-else-if="panel === 'stats'" />
      <OptionsPanel v-else />
    </aside>
  </main>
</template>

<style scoped lang="scss">
.practice {
  height: 100%; min-height: 0; display: grid;
  grid-template: 'bar' auto 'goal' auto 'stage' minmax(150px, 1fr) 'lane' auto 'deck' auto / minmax(0, 1fr);
  &.has-side { grid-template: 'bar bar' auto 'goal goal' auto 'stage side' minmax(150px, 1fr) 'lane side' auto 'deck side' auto / minmax(0, 1fr) 336px; }
}
.bar { grid-area: bar; }
.goal { grid-area: goal; }
.stage { grid-area: stage; position: relative; display: flex; min-height: 0; overflow: hidden; background: #0b0f13; > canvas { flex: 1; min-width: 0; } }
.half { position: relative; flex: 1; min-width: 0; & + .half { border-left: 2px solid var(--line-strong); } }
.tag { position: absolute; top: 10px; left: 12px; padding: 3px 10px; border-radius: 3px; background: color-mix(in srgb, var(--surface) 86%, transparent); font: 600 15px/1.4 var(--condensed); }
.corner { position: absolute; top: 10px; left: 12px; display: flex; gap: 8px; }
.leave, .ends:not(.is-on) { background: color-mix(in srgb, var(--surface) 92%, transparent); }
.lane { grid-area: lane; height: clamp(92px, 15vh, 150px); }
.replay { grid-area: lane; }
.deck { grid-area: deck; display: grid; grid-template-columns: minmax(0, 2fr) minmax(280px, 1fr); height: 214px; background: var(--surface); }
.is-replay .deck { height: 176px; }
.is-focus .deck { grid-template-columns: minmax(0, 900px); justify-content: center; > :deep(.compare section:last-child) { border-right: 0; } }
.side {
  grid-area: side; min-height: 0; overflow-y: auto; padding: 12px 16px 20px; border-left: 1px solid var(--line); background: var(--surface);
  header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px; }
}
@media (max-height: 700px) and (min-width: 1025px) { .lane { height: 84px; } .deck { height: 192px; --key-h: 44px; } .is-replay .deck { height: 160px; } }
@media (max-width: 1024px) {
  .practice, .practice.has-side { height: auto; min-height: 100%; grid-template: 'bar' auto 'goal' auto 'stage' minmax(44vh, 1fr) 'lane' auto 'deck' auto 'side' auto / minmax(0, 1fr); }
  .side { border-left: 0; border-top: 1px solid var(--line); max-height: none; }
  .deck { height: auto; min-height: 200px; }
  .practice.is-focus { height: 100%; grid-template: 'stage' 1fr 'lane' auto 'deck' auto / minmax(0, 1fr); }
}
@media (max-width: 720px) { .deck { grid-template-columns: minmax(0, 1fr); } .practice, .practice.has-side { grid-template-rows: auto auto minmax(36vh, 1fr) auto auto auto; } .stage:has(.hands) { flex-direction: column; min-height: 78vh; } }
// Upright tablets have room below, not beside.
@media (min-width: 721px) and (max-width: 1024px) and (orientation: portrait) { .stage:has(.hands) { flex-direction: column; .half { min-height: 0; } .half + .half { border-left: 0; border-top: 2px solid var(--line-strong); } } }
</style>
