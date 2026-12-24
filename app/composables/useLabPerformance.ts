import { ref } from 'vue'

const LEVELS = ['high', 'medium', 'low'] as const
/** Level that "Automatic" uses right now. It only ever goes down during a visit. */
export const autoLevel = ref<(typeof LEVELS)[number]>('high')
/** 3D is hopeless here, so automatic quality shows the flat drawing. */
export const isTooSlow = ref(false)
export const renderFps = ref(0)

const SLOW_MS = 27
const HOPELESS_MS = 110
const WINDOW = 45
let samples: number[] = []
let last = 0

/** Call for every picture that was really drawn. Judges the time between pictures, not the logic. */
export const noteRender = (now: number, isAuto: boolean): void => {
  const elapsed = now - last
  last = now
  if (elapsed <= 0 || elapsed > 900) return
  samples.push(elapsed)
  if (samples.length < WINDOW) return
  const sorted = [...samples].sort((a, b) => a - b)
  const typical = sorted[Math.floor(sorted.length / 2)]
  samples = []
  renderFps.value = Math.round(1000 / typical)
  if (!isAuto || typical <= SLOW_MS) return
  const index = LEVELS.indexOf(autoLevel.value)
  if (index < LEVELS.length - 1) autoLevel.value = LEVELS[index + 1]
  else if (typical > HOPELESS_MS) isTooSlow.value = true
}
export const resetPerformance = (): void => {
  samples = []
  autoLevel.value = 'high'
  isTooSlow.value = false
}
