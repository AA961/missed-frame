<script setup lang="ts">
import { onMounted, useTemplateRef, watch } from 'vue'
import { LaneRenderer, type LaneColours } from '@/render/laneRenderer'
import { useFrame } from '@/composables/useFrame'
import { usePracticeView } from '@/composables/usePracticeView'
import { useTrainer } from '@/composables/useTrainer'
import { useSettings } from '@/stores/settings'

const trainer = useTrainer()
const { state } = useSettings()
const view = usePracticeView()
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
let renderer: LaneRenderer | null = null
let colours: LaneColours | null = null

const readColours = (): void => {
  const style = getComputedStyle(document.documentElement)
  const of = (name: string): string => style.getPropertyValue(`--${name}`).trim()
  colours = { surface: of('surface'), line: of('line'), text: of('text'), muted: of('muted'), expected: of('expected'), correct: of('correct'), wrong: of('wrong'), hold: of('hold') }
}
onMounted(() => {
  if (canvas.value) renderer = new LaneRenderer(canvas.value)
  readColours()
})
watch(() => state.theme, readColours, { flush: 'post' })

useFrame(() => {
  const session = trainer.session.value
  if (!renderer || !colours) return
  renderer.render(session.lane, session.mask, { colours, labelOf: view.value.labels.input, areCuesHidden: session.areGuidesHidden || !state.hasGuide, hasFrameGrid: session.config.isTimed })
})
</script>

<template>
  <div class="lane">
    <canvas ref="canvas" role="img" aria-label="Rhythm lane. Cues scroll left toward the line. Your own presses are drawn under them." />
    <span class="key"><i class="cue" />Cue <i class="mine" />You</span>
  </div>
</template>

<style scoped lang="scss">
.lane { display: flex; min-height: 0; border-block: 1px solid var(--line); background: var(--surface); }
canvas { flex: 1; min-width: 0; height: 100%; }
.key { flex: none; display: grid; grid-template-columns: 14px auto; align-items: center; align-content: center; gap: 4px 6px; padding: 0 10px; border-left: 1px solid var(--line); font: 500 13px/1.4 var(--condensed); color: var(--muted); }
i { border-radius: 2px; }
.cue { height: 9px; background: var(--expected); }
.mine { height: 5px; background: var(--correct); }
</style>
