<script setup lang="ts">
import { useElementSize } from "@vueuse/core";
import { computed, ref, useTemplateRef } from "vue";

export interface ColumnPoint {
  label: string;
  value: number;
  /** Full words for the tooltip. */
  title: string;
  isMarked?: boolean;
}
const {
  points,
  format = String,
  height = 190,
  isLine = false,
  max,
} = defineProps<{
  points: ColumnPoint[];
  format?: (value: number) => string;
  height?: number;
  isLine?: boolean;
  max?: number;
}>();

const box = useTemplateRef<HTMLElement>("box");
const { width } = useElementSize(box);
const active = ref<number | null>(null);

const LEFT = 44;
const BOTTOM = 26;
const TOP = 12;
const niceTop = (value: number): number => {
  if (value <= 0) return 1;
  const size = 10 ** Math.floor(Math.log10(value));
  return (
    ([1, 2, 3, 4, 5, 6, 8, 10].find((step) => step * size >= value) ?? 10) *
    size
  );
};
const top = computed(
  () =>
    max ??
    Math.max(1, niceTop(Math.max(...points.map((point) => point.value)))),
);
const ticks = computed(() =>
  Number.isInteger(top.value) && top.value % 2 === 1 && !max
    ? [0, top.value]
    : [0, top.value / 2, top.value],
);
const plot = computed(() => ({
  width: Math.max(10, width.value - LEFT - 8),
  height: height - BOTTOM - TOP,
}));
const slot = computed(() => plot.value.width / Math.max(1, points.length));
const xOf = (index: number): number => LEFT + slot.value * (index + 0.5);
const yOf = (value: number): number =>
  TOP + plot.value.height * (1 - Math.min(1, value / top.value));
const barWidth = computed(() => Math.min(24, Math.max(3, slot.value - 2)));
const labelEvery = computed(() => Math.max(1, Math.ceil(52 / slot.value)));
/** Days without practice leave a gap in the line instead of dropping it to zero. */
const segments = computed(() => {
  const list: string[] = [];
  let current = "";
  points.forEach((point, index) => {
    if (Number.isNaN(point.value)) {
      if (current) list.push(current);
      current = "";
    } else
      current += `${current ? "L" : "M"}${xOf(index).toFixed(1)} ${yOf(point.value).toFixed(1)}`;
  });
  if (current) list.push(current);
  return list;
});
const column = (index: number): string => {
  const x = xOf(index) - barWidth.value / 2;
  const base = TOP + plot.value.height;
  const y = yOf(points[index].value);
  const radius = Math.min(4, base - y, barWidth.value / 2);
  return `M${x} ${base}V${y + radius}q0 ${-radius} ${radius} ${-radius}h${barWidth.value - radius * 2}q${radius} 0 ${radius} ${radius}V${base}z`;
};
const tip = computed(() => {
  if (active.value === null) return null;
  const point = points[active.value];
  if (!point) return null;
  return {
    left: Math.min(width.value - 70, Math.max(70, xOf(active.value))),
    top: Number.isNaN(point.value) ? TOP : yOf(point.value),
    text: point.title,
    value: Number.isNaN(point.value) ? "No attempts" : format(point.value),
  };
});
</script>

<template>
  <div
    ref="box"
    class="chart"
    :style="{ height: `${height}px` }"
    @pointerleave="active = null"
  >
    <svg v-if="width" :width="width" :height="height" role="group">
      <g v-for="tick in ticks" :key="tick">
        <line
          :x1="LEFT"
          :x2="width - 8"
          :y1="yOf(tick)"
          :y2="yOf(tick)"
          class="grid"
        />
        <text :x="LEFT - 8" :y="yOf(tick) + 5" text-anchor="end">
          {{ format(tick) }}
        </text>
      </g>
      <template v-if="isLine">
        <path
          v-for="(path, index) in segments"
          :key="index"
          :d="path"
          class="line"
        />
        <template v-for="(point, index) in points" :key="`d${index}`">
          <circle
            v-if="!Number.isNaN(point.value)"
            :cx="xOf(index)"
            :cy="yOf(point.value)"
            r="4"
            class="dot"
          />
        </template>
        <line
          v-if="active !== null"
          :x1="xOf(active)"
          :x2="xOf(active)"
          :y1="TOP"
          :y2="TOP + plot.height"
          class="cross"
        />
      </template>
      <template v-else>
        <template v-for="(point, index) in points" :key="`c${index}`">
          <path
            v-if="point.value > 0"
            :d="column(index)"
            class="column"
            :class="{
              'is-marked': point.isMarked,
              'is-active': active === index,
            }"
          />
        </template>
      </template>
      <template v-for="(point, index) in points" :key="`l${index}`">
        <text
          v-if="index % labelEvery === 0"
          :x="xOf(index)"
          :y="height - 8"
          text-anchor="middle"
        >
          {{ point.label }}
        </text>
      </template>
      <rect
        v-for="(point, index) in points"
        :key="`h${index}`"
        :x="LEFT + slot * index"
        :y="0"
        :width="slot"
        :height="height - BOTTOM"
        fill="transparent"
        tabindex="0"
        role="img"
        :aria-label="`${point.title}: ${Number.isNaN(point.value) ? 'no attempts' : format(point.value)}`"
        @pointerenter="active = index"
        @focus="active = index"
        @blur="active = null"
      />
    </svg>
    <div
      v-if="tip"
      class="tip"
      :style="{ left: `${tip.left}px`, top: `${tip.top}px` }"
    >
      <b>{{ tip.value }}</b><span>{{ tip.text }}</span>
    </div>
  </div>
</template>

<style scoped lang="scss">
.chart {
  position: relative;
  min-width: 0;
}
svg {
  display: block;
  overflow: visible;
}
text {
  fill: var(--muted);
  font: 500 13px var(--condensed);
  font-variant-numeric: tabular-nums;
}
.grid {
  stroke: var(--line);
}
.cross {
  stroke: var(--line-strong);
}
.line {
  fill: none;
  stroke: var(--series-1);
  stroke-width: 2;
  stroke-linejoin: round;
  stroke-linecap: round;
}
.dot {
  fill: var(--series-1);
  stroke: var(--bg);
  stroke-width: 2;
}
.column {
  fill: var(--series-1);
  &.is-marked {
    fill: var(--correct);
  }
  &.is-active {
    filter: brightness(1.2);
  }
}
rect:focus-visible {
  outline: 1px solid var(--accent);
}
.tip {
  position: absolute;
  translate: -50% calc(-100% - 8px);
  display: grid;
  padding: 5px 10px;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius);
  background: var(--raised);
  pointer-events: none;
  white-space: nowrap;
  font: 500 14px/1.3 var(--condensed);
  b {
    font-size: 16px;
  }
  span {
    color: var(--muted);
  }
}
</style>
