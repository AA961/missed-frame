<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { isFullscreen } from '@/composables/useFullscreen'
import { useControllerInput } from '@/composables/useControllerInput'
import { useKeyboard } from '@/composables/useKeyboard'
import { isLabPlaying } from '@/composables/useLabKeys'
import { runFrame } from '@/composables/useFrame'
import { disposeShared } from '@/composables/oncePerBrowser'
import { useTrainer } from '@/composables/useTrainer'
import { useTrainingShell } from '@/composables/useTrainingShell'
import { useSettings } from '@/stores/settings'
import { useTraining } from '@/stores/training'
import ConfirmDialog from '@/components/ui/ConfirmDialog.vue'

/**
 * Everything that has to exist exactly once while someone trains: the trainer, its clock, the keys and the controllers.
 * It is mounted beside the pages, not inside one, so moving between pages never starts a second one.
 */
const trainer = useTrainer()
const { state } = useSettings()
const training = useTraining()
const shell = useTrainingShell()
useKeyboard(trainer)
useControllerInput(trainer)
void training.load()

watch(() => state.theme, (theme) => (document.documentElement.dataset.look = theme), { immediate: true })
watch(() => trainer.page.value, (page) => {
  if (page !== 'practice' && page !== 'lab' && trainer.session.value.isRunning) trainer.stop()
  // The wind of the stage does not follow anyone to the public pages.
  trainer.sound.setLevels(page === null ? { ...state.sound, master: 0 } : { ...state.sound })
})

watch(() => {
  const isPlayPage = trainer.page.value === 'practice' || (trainer.page.value === 'lab' && isLabPlaying.value)
  if (!isPlayPage) return true
  void trainer.version.value
  const isRunningFull = isFullscreen.value && trainer.session.value.isRunning && trainer.player.value === null
  return state.layout !== 'focus' && !isRunningFull
}, (hasNav) => (shell.hasNav = hasNav), { immediate: true })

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
onMounted(() => {
  handle = requestAnimationFrame(loop)
  shell.isReady = true
})
onBeforeUnmount(() => {
  cancelAnimationFrame(handle)
  clearTimeout(toastTimer)
  shell.isReady = false
  disposeShared()
})
</script>

<template>
  <div>
    <p v-if="shownToast" class="toast" role="status">{{ shownToast }}</p>
    <ConfirmDialog />
  </div>
</template>

<style scoped>
.toast { position: fixed; left: 50%; bottom: 26px; z-index: 10; translate: -50% 0; margin: 0; padding: 9px 18px; border-radius: var(--radius); background: var(--text); color: var(--bg); font: 600 17px/1.3 var(--condensed); }
</style>
