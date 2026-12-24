<script setup lang="ts">
import { onBeforeUnmount, onMounted, useTemplateRef } from 'vue'
import type { FighterView } from '@/engine/simulation/fighterActor'
import { ArenaRenderer, type ArenaScene, type ArenaTag } from '@/render/arena'
import { keyFor } from '@/engine/input/bindings'
import { useFrame } from '@/composables/useFrame'
import { useTrainer } from '@/composables/useTrainer'
import { useSettings } from '@/stores/settings'
import type { ScenarioCue } from '@/engine/session/scenario'

const { source = 'both' } = defineProps<{ source?: 'both' | 'mine' | 'reference' }>()
const trainer = useTrainer()
const settings = useSettings()
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
let renderer: ArenaRenderer | null = null
onMounted(() => {
  if (canvas.value) renderer = new ArenaRenderer(canvas.value)
})
onBeforeUnmount(() => {
  renderer?.dispose()
  renderer = null
})

/** The input strip sits on the floor, below the feet. */
const GUIDE_ROOM = 72

const blend = (from: FighterView, to: FighterView, fraction: number): FighterView => ({
  ...from,
  x: from.x + (to.x - from.x) * fraction,
  z: from.z + (to.z - from.z) * fraction,
  pose: from.pose.map((value, index) => value + (to.pose[index] - value) * fraction),
})

const CUES: Record<ScenarioCue, ArenaTag[]> = {
  mid: [{ text: 'Mid' }], low: [{ text: 'Low' }], '1': [{ text: 'Left arm', hand: 'L' }], '2': [{ text: 'Right arm', hand: 'R' }], '1+2': [{ text: 'Both arms' }],
}

const replayScene = (): ArenaScene | null => {
  const player = trainer.player.value
  if (!player) return null
  const { replay, frameIndex } = player
  const frame = replay.frames[frameIndex]
  const after = replay.frames[Math.min(replay.frames.length - 1, frameIndex + 1)]
  const isMoving = player.isPlaying && Math.abs(after.mine.x - frame.mine.x) < 0.5
  const fraction = isMoving ? Math.min(1, Math.max(0, (player.t + replay.recording.gridOffsetMs) / replay.frameMs - frameIndex)) : 0
  const mine = blend(frame.mine, after.mine, fraction)
  const reference = blend(frame.reference, after.reference, fraction)
  return {
    side: replay.recording.side, me: source === 'reference' ? reference : mine, partner: null, ghost: source === 'both' ? reference : null, isDemo: false,
    limits: replay.recording.limits, tags: [], strike: null, wallHitAt: -1e9, floorRoom: 26,
  }
}

const liveScene = (now: number): ArenaScene => {
  const session = trainer.session.value
  const fraction = session.fraction(now)
  const { config, scenario } = session
  const hasPartner = config.stage.mode !== 'wallToWall' && (config.hasOpponent || scenario !== null)
  const isShowingCue = scenario !== null && (scenario.phase === 'windup' || (scenario.phase === 'answer' && scenario.kind !== 'punish'))
  const tags = isShowingCue && settings.state.hasGuide ? CUES[scenario.cue].map((tag) => (scenario.kind === 'throwBreak' ? tag : { text: `${tag.text}${answerFor(scenario.cue)}` })) : []
  return {
    side: config.side, me: session.me.view(fraction), partner: hasPartner ? { view: session.opponent.view(fraction), x: session.opponentX } : null,
    ghost: session.ghost ? session.ghost.actor.view(fraction) : null, isDemo: !session.isRunning && session.ghost !== null,
    limits: session.limits, tags, strike: trainer.strike.value, wallHitAt: trainer.wallHitAt.value, floorRoom: settings.state.hasGuide ? GUIDE_ROOM : 26,
  }
}
const answerFor = (cue: ScenarioCue): string => {
  const { config } = trainer.session.value
  const back = keyFor(config.bindings, 'back', config.side)
  if (cue === 'low') return `: ${keyFor(config.bindings, 'down', config.side)} + ${keyFor(config.bindings, 'fwd', config.side)}`
  return config.technique.scenario === 'whiffPunish' ? '' : `: ${back}`
}

useFrame((now) => {
  if (!renderer) return
  const scene = trainer.player.value ? replayScene() : liveScene(now)
  if (scene) renderer.render(scene, settings.state.arena, now)
})
</script>

<template>
  <canvas ref="canvas" role="img" aria-label="Training stage with your fighter" />
</template>

<style scoped>
canvas { width: 100%; height: 100%; }
</style>
