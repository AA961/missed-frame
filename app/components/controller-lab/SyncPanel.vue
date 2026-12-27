<script setup lang="ts">
import { computed } from "vue";

export interface SyncInfo {
  /** What the movement hand holds right now. */
  arrow: string;
  isDown: boolean;
  isForward: boolean;
  moveText: string;
  punchText: string;
  punchButton: string;
  isPunch: boolean;
  /** Frames between down-forward and the punch, or null before the punch. */
  delta: number | null;
  frame: number;
  result: string;
}
/** Both hands of an electric and the gap between them. */
const { info } = defineProps<{ info: SyncInfo }>();
const isDiagonal = computed(() => info.isDown && info.isForward);
const tone = computed(() =>
  info.delta === null ? "" : info.delta === 0 ? "is-same" : "is-off",
);
const gap = computed(() => (info.delta === null ? "–" : Math.abs(info.delta)));
const word = computed(() =>
  info.delta === null
    ? "Waiting for the punch"
    : info.delta === 0
      ? "Same frame"
      : `${Math.abs(info.delta) === 1 ? "frame" : "frames"} ${info.delta > 0 ? "late" : "early"}`,
);
/** Where the punch sits between early and late, in percent. */
const place = computed(
  () => 50 + Math.max(-5, Math.min(5, info.delta ?? 0)) * 9,
);
</script>

<template>
  <div class="sync">
    <div class="hand">
      <span class="arrow" :class="{ 'is-on': isDiagonal }">{{
        info.arrow
      }}</span>
      <span class="text"
        ><b>Movement hand</b><span>{{ info.moveText }}</span></span
      >
      <span class="lamps"
        ><span :class="{ 'is-on': info.isDown }">Down</span
        ><span :class="{ 'is-on': info.isForward }">Forward</span
        ><span :class="{ 'is-on': isDiagonal }">Down-forward</span></span
      >
    </div>
    <div class="gap" :class="tone" role="status">
      <strong class="num">{{ gap }}</strong>
      <span class="word">{{ word }}</span>
      <span class="scale" aria-hidden="true"
        ><i v-if="info.delta !== null" :style="{ left: `${place}%` }"
      /></span>
      <span class="result">{{ info.result }}</span>
    </div>
    <div class="hand is-right">
      <span class="lamps"
        ><span :class="{ 'is-on': info.isPunch }">Right Punch</span></span
      >
      <span class="text"
        ><b>Attack hand</b><span>{{ info.punchText }}</span></span
      >
      <span class="arrow" :class="{ 'is-on': info.isPunch }">{{
        info.punchButton
      }}</span>
    </div>
  </div>
</template>

<style scoped lang="scss">
.sync {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 210px minmax(0, 1fr);
  align-items: center;
  gap: 14px;
  padding: 6px 14px;
  background: var(--surface);
  border-top: 1px solid var(--line);
}
.hand {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  &.is-right {
    justify-content: flex-end;
    text-align: right;
  }
}
.arrow {
  flex: none;
  display: grid;
  place-items: center;
  min-width: 48px;
  height: 48px;
  padding: 0 6px;
  border: 2px solid var(--line-strong);
  border-radius: var(--radius);
  font: 700 26px/1 var(--condensed);
  &.is-on {
    background: var(--perfect);
    border-color: var(--perfect);
    color: #11161a;
  }
}
.text {
  display: grid;
  min-width: 0;
  font: 500 15px/1.35 var(--condensed);
  color: var(--muted);
  b {
    color: var(--text);
    font-size: 16px;
  }
}
.lamps {
  display: flex;
  gap: 5px;
  font: 600 14px/1 var(--condensed);
  span {
    padding: 5px 8px;
    border-radius: 3px;
    background: var(--raised);
    color: var(--muted);
    white-space: nowrap;
  }
  .is-on {
    background: var(--accent);
    color: var(--on-accent);
  }
}
.gap {
  display: grid;
  grid-template-columns: auto 1fr;
  column-gap: 10px;
  align-items: center;
  justify-content: center;
}
.gap strong {
  grid-row: 1 / 3;
  min-width: 40px;
  text-align: center;
  font: 700 42px/1 var(--condensed);
}
.word {
  font: 600 17px/1.1 var(--condensed);
}
.result {
  grid-column: 1 / 3;
  font: 600 15px/1.2 var(--condensed);
  color: var(--muted);
}
.scale {
  position: relative;
  height: 8px;
  border-radius: 4px;
  background: linear-gradient(
    90deg,
    var(--line) 0 44%,
    var(--perfect) 44% 56%,
    var(--line) 56%
  );
  i {
    position: absolute;
    top: -3px;
    width: 4px;
    height: 14px;
    margin-left: -2px;
    border-radius: 2px;
    background: var(--text);
  }
}
.is-same strong,
.is-same .result {
  color: var(--perfect);
}
.is-off strong,
.is-off .result {
  color: var(--wrong);
}
@media (max-width: 1100px) {
  .lamps {
    display: none;
  }
}
@media (max-width: 720px) {
  .sync {
    grid-template-columns: 1fr 120px 1fr;
  }
  .text {
    display: none;
  }
  .result {
    display: none;
  }
}
</style>
