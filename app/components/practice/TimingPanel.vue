<script setup lang="ts">
import { computed } from "vue";
import { usePracticeView } from "@/composables/usePracticeView";
import { useTrainer } from "@/composables/useTrainer";
import ElectricLanes from "./ElectricLanes.vue";

const trainer = useTrainer();
const view = usePracticeView();

const result = computed(() => {
  void trainer.version.value;
  const { results } = trainer.session.value;
  return results.findLast((item) => item.segments.length > 0) ?? null;
});
const isTimed = computed(
  () => (void trainer.version.value, trainer.session.value.config.isTimed),
);
const scale = computed(() =>
  Math.max(
    12,
    ...(result.value?.segments ?? []).map((item) =>
      Math.min(
        40,
        Math.max(item.frames, item.max > 40 ? item.ideal + 4 : item.max),
      ),
    ),
  ),
);
const at = (frames: number): string =>
  `${(Math.min(scale.value, frames) / scale.value) * 100}%`;
const cancelWords = computed(() => {
  const frame = result.value?.cancelFrame;
  if (frame === undefined) return null;
  const [from, to] = trainer.session.value.config.cancelWindow;
  if (frame < from)
    return `Cancel on frame ${frame}. That is ${from - frame} before the ${from} to ${to} window, so the backdash is cut short.`;
  if (frame > to)
    return `Cancel on frame ${frame}. That is ${frame - to} after the ${from} to ${to} window, so you lose speed.`;
  return `Cancel on frame ${frame}, inside the ${from} to ${to} window.`;
});
</script>

<template>
  <section class="timing" aria-label="Timing analysis">
    <p v-if="!result" class="muted">
      Finish one rep and every part of it is measured here.
    </p>
    <template v-else>
      <p class="label">
        {{
          isTimed
            ? "Judged frame by frame."
            : "Measured, but not judged. Timing checks are off."
        }}
      </p>
      <ElectricLanes v-if="result.electric" :result="result" />
      <ul>
        <li v-for="(segment, index) in result.segments" :key="index">
          <span class="name">{{ view.labels.state(segment.mask) }}</span>
          <span class="track">
            <i
              class="band"
              :style="{
                left: at(segment.min),
                width: `calc(${at(segment.max + 1)} - ${at(segment.min)})`,
              }"
            />
            <i
              class="actual"
              :class="{ 'is-off': isTimed && segment.off !== 0 }"
              :style="{ width: at(Math.max(0.5, segment.frames)) }"
            />
          </span>
          <span class="num value"
            >{{ segment.frames }}f<small>{{
              segment.off === 0
                ? "on target"
                : `${Math.abs(segment.off)} ${segment.off < 0 ? "short" : "long"}`
            }}</small></span
          >
        </li>
      </ul>
      <p v-if="cancelWords">{{ cancelWords }}</p>
      <p v-if="result.distance !== undefined" class="muted">
        Backdash distance: {{ result.distance.toFixed(2) }} m of 0.64 m.
      </p>
      <dl v-if="result.electric">
        <div>
          <dt>Route</dt>
          <dd>{{ result.electric.route }}</dd>
        </div>
        <div>
          <dt>Motion</dt>
          <dd>
            {{ result.electric.motionFrames }} frames, best
            {{ result.electric.bestMotionFrames }}
          </dd>
        </div>
        <div>
          <dt>Startup</dt>
          <dd>
            i{{ result.electric.startup }}, best i{{
              result.electric.bestStartup
            }}
          </dd>
        </div>
      </dl>
      <p class="label"><i class="swatch" />Target range</p>
    </template>
  </section>
</template>

<style scoped lang="scss">
.timing {
  display: grid;
  gap: 9px;
  align-content: start;
}
ul {
  display: grid;
  gap: 6px;
}
li {
  display: grid;
  grid-template-columns: 74px 1fr 92px;
  gap: 8px;
  align-items: center;
}
.name {
  font: 600 15px/1.2 var(--condensed);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.track {
  position: relative;
  height: 14px;
  border-radius: 2px;
  background: var(--raised);
  overflow: hidden;
}
.band {
  position: absolute;
  inset-block: 0;
  background: color-mix(in srgb, var(--expected) 32%, transparent);
}
.actual {
  position: absolute;
  left: 0;
  top: 4px;
  height: 6px;
  border-radius: 0 3px 3px 0;
  background: var(--correct);
  &.is-off {
    background: var(--wrong);
  }
}
.value {
  font: 600 15px/1.2 var(--condensed);
  small {
    margin-left: 5px;
    color: var(--muted);
    font-size: 13px;
    font-weight: 500;
  }
}
dl div {
  display: flex;
  justify-content: space-between;
  border-bottom: 1px solid var(--line);
  padding: 3px 0;
}
dt {
  color: var(--muted);
}
.swatch {
  display: inline-block;
  width: 18px;
  height: 9px;
  margin-right: 6px;
  background: color-mix(in srgb, var(--expected) 32%, var(--raised));
}
</style>
