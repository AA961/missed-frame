<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, useTemplateRef } from "vue";
import type { FighterView } from "@/engine/simulation/fighterActor";
import { FRAME_MS } from "@/engine/timing/constants";
import type { ReplayFrame } from "@/engine/replay/replay";
import { ArenaRenderer, type ArenaScene, type ArenaTag } from "@/render/arena";
import type { Past } from "@/render/fighter/fighterStage";
import { FREE_ZOOM, PITCH_LEAST, PITCH_MOST } from "@/render/view";
import { keyFor } from "@/engine/input/bindings";
import { drawTurn, useFrame } from "@/composables/useFrame";
import { useTrainer } from "@/composables/useTrainer";
import { useSettings } from "@/stores/settings";
import type { ScenarioCue } from "@/engine/session/scenario";

const {
  source = "both",
  correctFrame,
  isSmall = false,
  covered = 0,
} = defineProps<{
  source?: "both" | "mine" | "reference";
  /** Where the correct side of a replay stands, when it follows the steps instead of the clock. */
  correctFrame?: () => number;
  /** In a corner, without the input strip. */
  isSmall?: boolean;
  /** Share of the width behind a small view, negative at the left. */
  covered?: number;
}>();
const trainer = useTrainer();
const settings = useSettings();
const canvas = useTemplateRef<HTMLCanvasElement>("canvas");
let renderer: ArenaRenderer | null = null;
onMounted(() => {
  if (canvas.value) renderer = new ArenaRenderer(canvas.value);
});
onBeforeUnmount(() => {
  renderer?.dispose();
  renderer = null;
});

/** The input strip sits on the floor, below the feet. */
const GUIDE_ROOM = 100;

const blend = (
  from: FighterView,
  to: FighterView,
  fraction: number,
): FighterView => ({
  ...from,
  x: from.x + (to.x - from.x) * fraction,
  z: from.z + (to.z - from.z) * fraction,
  pose: from.pose.map(
    (value, index) => value + (to.pose[index] - value) * fraction,
  ),
});

const CUES: Record<ScenarioCue, ArenaTag[]> = {
  mid: [{ text: "Mid" }],
  low: [{ text: "Low" }],
  "1": [{ text: "Left arm", hand: "L" }],
  "2": [{ text: "Right arm", hand: "R" }],
  "1+2": [{ text: "Both arms" }],
};

const pastOf = (
  frames: readonly ReplayFrame[],
  who: "mine" | "reference",
  frame: number,
): Past => ({
  frame,
  at: (index) =>
    frames[Math.max(0, Math.min(frames.length - 1, Math.floor(index)))][who],
});
const viewAt = (
  frames: readonly ReplayFrame[],
  who: "mine" | "reference",
  position: number,
): FighterView => {
  const index = Math.min(frames.length - 1, Math.floor(position));
  const from = frames[index][who];
  const to = frames[Math.min(frames.length - 1, index + 1)][who];
  // On a wall-to-wall stage the fighter can be put back to the other end between two frames.
  return position > index && Math.abs(to.x - from.x) < 0.5
    ? blend(from, to, position - index)
    : from;
};

const replayScene = (): ArenaScene | null => {
  const player = trainer.player.value;
  if (!player) return null;
  const { replay, position } = player;
  const { frames, recording } = replay;
  const wanted = correctFrame?.() ?? position;
  const place = Math.max(
    0,
    Math.min(frames.length - 1, player.isPlaying ? wanted : Math.floor(wanted)),
  );
  const isReference = source === "reference";
  const mine = isReference
    ? viewAt(frames, "reference", place)
    : viewAt(frames, "mine", position);
  const hasGhost = source === "both" && settings.state.guide.hasGhost;
  const hit = isReference
    ? undefined
    : replay.successes.findLast(
        (item) => item.t <= player.t && item.result.electric,
      );
  return {
    side: recording.side,
    me: mine,
    partner: null,
    ghost: hasGhost ? viewAt(frames, "reference", position) : null,
    isDemo: false,
    limits: recording.limits,
    tags: [],
    wallHitAt: -1e9,
    floorRoom: 26,
    strike: hit
      ? {
          verdict: hit.result.verdict,
          at: ((hit.t + recording.gridOffsetMs) / replay.frameMs) * FRAME_MS,
        }
      : null,
    replay: {
      time: (isReference ? place : position) * FRAME_MS,
      isStill: !player.isPlaying,
      me: isReference
        ? pastOf(frames, "reference", place)
        : pastOf(frames, "mine", position),
      ghost: pastOf(frames, "reference", position),
    },
  };
};

const liveScene = (now: number): ArenaScene => {
  const session = trainer.session.value;
  const fraction = session.fraction(now);
  const { config, scenario } = session;
  const hasPartner =
    config.stage.mode !== "wallToWall" &&
    (config.hasOpponent || scenario !== null);
  const partner = session.opponent.view(fraction);
  const isShowingCue =
    scenario !== null &&
    (scenario.phase === "windup" ||
      (scenario.phase === "answer" && scenario.kind !== "punish"));
  const tags =
    isShowingCue && settings.state.hasGuide
      ? CUES[scenario.cue].map((tag) =>
          scenario.kind === "throwBreak"
            ? tag
            : { text: `${tag.text}${answerFor(scenario.cue)}` },
        )
      : [];
  const isDemo = !session.isRunning && session.ghost !== null;
  const { hasCharacterGuide, hasGhost } = settings.state.guide;
  const isGhostShown =
    session.ghost !== null && (isDemo ? hasCharacterGuide : hasGhost);
  return {
    side: config.side,
    me: session.me.view(fraction),
    partner: hasPartner ? { view: partner, x: -partner.x } : null,
    ghost: isGhostShown ? session.ghost!.actor.view(fraction) : null,
    isDemo: isDemo && isGhostShown,
    limits: session.limits,
    tags,
    strike: trainer.strike.value,
    wallHitAt: trainer.wallHitAt.value,
    floorRoom: settings.state.hasGuide && !isSmall ? GUIDE_ROOM : 26,
    covered,
  };
};
const answerFor = (cue: ScenarioCue): string => {
  const { config } = trainer.session.value;
  const back = keyFor(config.bindings, "back", config.side);
  if (cue === "low")
    return `: ${keyFor(config.bindings, "down", config.side)} + ${keyFor(config.bindings, "fwd", config.side)}`;
  return config.technique.scenario === "whiffPunish" ? "" : `: ${back}`;
};

useFrame((now) => {
  if (!renderer || !drawTurn.isOn) return;
  const scene = trainer.player.value ? replayScene() : liveScene(now);
  if (scene) renderer.render(scene, settings.state.arena, now);
});

// The free camera. Every other one stands still, so a swipe over it still scrolls the page.
const camera = computed(() => settings.state.arena.camera);
const isFree = computed(() => camera.value.id === "free");
const TURN = 0.4;
const pointers = new Map<number, { x: number; y: number }>();
const clamp = (value: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, value));
const zoomBy = (factor: number): void =>
  void (camera.value.zoom = clamp(
    camera.value.zoom * factor,
    FREE_ZOOM[0],
    FREE_ZOOM[1],
  ));
const spread = (): number => {
  const [a, b] = [...pointers.values()];
  return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
};
const onDown = (event: PointerEvent): void => {
  if (!isFree.value) return;
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  canvas.value?.setPointerCapture(event.pointerId);
};
const onMove = (event: PointerEvent): void => {
  const last = pointers.get(event.pointerId);
  if (!last) return;
  const before = pointers.size === 2 ? spread() : 0;
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (pointers.size === 2) return zoomBy(spread() / before);
  camera.value.yaw =
    ((camera.value.yaw - (event.clientX - last.x) * TURN + 540) % 360) - 180;
  camera.value.pitch = clamp(
    camera.value.pitch + (event.clientY - last.y) * TURN,
    PITCH_LEAST,
    PITCH_MOST,
  );
};
const onUp = (event: PointerEvent): void =>
  void pointers.delete(event.pointerId);
const onWheel = (event: WheelEvent): void => {
  if (!isFree.value) return;
  event.preventDefault();
  zoomBy(event.deltaY > 0 ? 1 / 1.08 : 1.08);
};
</script>

<template>
  <canvas
    ref="canvas"
    role="img"
    aria-label="Training stage with your fighter"
    :class="{ 'is-free': isFree }"
    @pointerdown="onDown"
    @pointermove="onMove"
    @pointerup="onUp"
    @pointercancel="onUp"
    @wheel="onWheel"
  />
</template>

<style scoped>
canvas {
  width: 100%;
  height: 100%;
}
.is-free {
  touch-action: none;
  cursor: grab;
}
.is-free:active {
  cursor: grabbing;
}
</style>
