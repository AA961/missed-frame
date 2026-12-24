<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { isFullscreen } from '@/composables/useFullscreen'
import { useControllerInput } from '@/composables/useControllerInput'
import { useKeyboard } from '@/composables/useKeyboard'
import { isLabPlaying } from '@/composables/useLabKeys'
import { runFrame } from '@/composables/useFrame'
import { useTrainer } from '@/composables/useTrainer'
import { useSettings } from '@/stores/settings'
import { useTraining } from '@/stores/training'
import AppNav from '@/components/AppNav.vue'
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue'
import MechanicsPage from '@/pages/MechanicsPage.vue'
import PracticePage from '@/pages/PracticePage.vue'
import ProgressPage from '@/pages/ProgressPage.vue'
import ReplaysPage from '@/pages/ReplaysPage.vue'
import SettingsPage from '@/pages/SettingsPage.vue'
import TechniquesPage from '@/pages/TechniquesPage.vue'
import TrainPage from '@/pages/TrainPage.vue'

/** Hands and controllers are only loaded when they are looked at. */
const LabPage = defineAsyncComponent(() => import('@/pages/LabPage.vue'))

const trainer = useTrainer()
const { state } = useSettings()
const training = useTraining()
useKeyboard(trainer)
useControllerInput(trainer)
void training.load()

watch(() => state.theme, (theme) => (document.documentElement.dataset.look = theme), { immediate: true })
watch(() => trainer.page.value, (page) => {
  if (page !== 'practice' && page !== 'lab' && trainer.session.value.isRunning) trainer.stop()
})

/** The page menu makes room for the stage while you practise. */
const hasNav = computed(() => {
  const isPlayPage = trainer.page.value === 'practice' || (trainer.page.value === 'lab' && isLabPlaying.value)
  if (!isPlayPage) return true
  void trainer.version.value
  const isRunningFull = isFullscreen.value && trainer.session.value.isRunning && trainer.player.value === null
  return state.layout !== 'focus' && !isRunningFull
})

const shownToast = ref('')
let toastTimer: ReturnType<typeof setTimeout> | undefined
watch(() => trainer.toast.value, (toast) => {
  shownToast.value = toast?.text ?? ''
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (shownToast.value = ''), 2600)
})

const SLOW_FRAME_MS = 26
/** Below this even medium is too much, and the flat drawing takes over. */
const VERY_SLOW_FRAME_MS = 45
/** With the hands in view, those lower their own quality first. */
const SLOW_FRAMES_LIMIT = { alone: 240, withHands: 420 }
let slowFrames = 0
let lastNow = 0
/** Lowers the graphics quality on its own when frames keep arriving late. */
const watchSpeed = (now: number): void => {
  const elapsed = now - lastNow
  lastNow = now
  if (trainer.page.value !== 'practice' || elapsed > 400 || state.arena.quality === 'low') return
  slowFrames = elapsed > (state.arena.quality === 'high' ? SLOW_FRAME_MS : VERY_SLOW_FRAME_MS) ? slowFrames + 2 : Math.max(0, slowFrames - 1)
  if (slowFrames < (state.lab.hasPracticeHands ? SLOW_FRAMES_LIMIT.withHands : SLOW_FRAMES_LIMIT.alone)) return
  slowFrames = 0
  state.arena.quality = state.arena.quality === 'high' ? 'medium' : 'low'
  trainer.showToast('Graphics quality lowered to keep it smooth')
}

let handle = 0
const loop = (now: number): void => {
  handle = requestAnimationFrame(loop)
  watchSpeed(now)
  trainer.frame(now)
  runFrame(now)
}
onMounted(() => (handle = requestAnimationFrame(loop)))
onBeforeUnmount(() => cancelAnimationFrame(handle))
</script>

<template>
  <div class="app">
    <AppNav v-if="hasNav" />
    <div class="view">
      <PracticePage v-if="trainer.page.value === 'practice'" />
      <LabPage v-else-if="trainer.page.value === 'lab'" />
      <TechniquesPage v-else-if="trainer.page.value === 'techniques'" />
      <TrainPage v-else-if="trainer.page.value === 'train'" />
      <ReplaysPage v-else-if="trainer.page.value === 'replays'" />
      <ProgressPage v-else-if="trainer.page.value === 'progress'" />
      <MechanicsPage v-else-if="trainer.page.value === 'mechanics'" />
      <SettingsPage v-else />
    </div>
    <p v-if="shownToast" class="toast" role="status">{{ shownToast }}</p>
    <ConfirmDialog />
  </div>
</template>

<style scoped>
.app { height: 100dvh; display: flex; flex-direction: column; }
.view { flex: 1; min-height: 0; overflow-y: auto; }
.toast { position: fixed; left: 50%; bottom: 26px; z-index: 10; translate: -50% 0; margin: 0; padding: 9px 18px; border-radius: var(--radius); background: var(--text); color: var(--bg); font: 600 17px/1.3 var(--condensed); }
</style>
