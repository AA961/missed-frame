<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import { frameMeter, frameStats } from "@/render/frameStats";
import { AUTO_STEPS, QUALITY_NAMES } from "@/render/graphics";
import { useSettings } from "@/stores/settings";

/** The numbers behind the picture. Hidden until someone asks for them under Graphics. */
const { state } = useSettings();
const EVERY_MS = 500;
const SLOW_MS = 20;
interface Row {
  name: string;
  value: string;
  note?: string;
  isHigh?: boolean;
}
const rows = ref<Row[]>([]);
const top = ref({ fps: "–", time: "–" });
const verdict = ref("");
const ms = (value: number): string => `${value.toFixed(1)} ms`;
const count = (value: number): string => Math.round(value).toLocaleString("en");
/** Colour and depth with four samples each, the finished picture, and the shadow map. */
const bufferMb = (): number =>
  (frameStats.bufferPixels * (4 * 4 + 4 * 4 + 4) +
    frameStats.shadowMap ** 2 * 4) /
  1e6;
// The parts of one picture are different every time, so they are smoothed.
const smooth = { simulation: 0, animation: 0, hands: 0, submit: 0, copy: 0 };

const read = (): void => {
  const times = frameMeter.read();
  top.value = {
    fps: frameMeter.now ? String(Math.round(frameMeter.now)) : "–",
    time: times.count ? ms(times.median) : "–",
  };
  if (state.arena.graphics.stats !== "full") return;
  for (const key of Object.keys(smooth) as (keyof typeof smooth)[])
    smooth[key] += (frameStats[key] - smooth[key]) * 0.5;
  const { quality } = state.arena;
  rows.value = [
    { name: "Average, last 10 s", value: `${times.fps.toFixed(1)} FPS` },
    {
      name: "Median / 95% / 99%",
      value: `${times.median.toFixed(1)} / ${times.p95.toFixed(1)} / ${ms(times.p99)}`,
      isHigh: times.p95 > SLOW_MS,
    },
    {
      name: "Late pictures",
      value: `${(times.late * 100).toFixed(1)}%`,
      note: `over 33 ms, ${times.long} over 50 ms`,
      isHigh: times.late > 0.01,
    },
    { name: "Practice logic", value: ms(smooth.simulation) },
    { name: "Fighter movement", value: ms(smooth.animation) },
    { name: "Hands", value: ms(smooth.hands) },
    {
      name: "Sending to graphics card",
      value: ms(smooth.submit + smooth.copy),
    },
    {
      name: "Graphics card",
      value: frameStats.gpu === null ? "not offered here" : ms(frameStats.gpu),
    },
    {
      name: "Draw calls",
      value: count(frameStats.calls + frameStats.handCalls),
    },
    {
      name: "Triangles",
      value: count(frameStats.triangles + frameStats.handTriangles),
    },
    {
      name: "Fighters / hands drawn",
      value: `${frameStats.fighters} / ${frameStats.handModels}`,
    },
    {
      name: "Preset",
      value: QUALITY_NAMES[quality],
      note:
        quality === "auto"
          ? `step ${frameStats.autoStep} of ${AUTO_STEPS.length}`
          : undefined,
    },
    {
      name: "Picture",
      value: `${frameStats.stageWidth} × ${frameStats.stageHeight}`,
      note: `scale ${Math.round(frameStats.scale * 100)}%, pixel ratio ${frameStats.ratio.toFixed(2)}`,
    },
    {
      name: "Picture memory",
      value: `about ${Math.round(bufferMb())} MB`,
      note: `estimated. ${frameStats.textures} textures, ${frameStats.geometries} shapes`,
    },
  ];
  verdict.value = tell(times.p95);
};
/** Which part to blame. Only what was measured is named. */
const tell = (p95: number): string => {
  if (!p95 || p95 <= SLOW_MS) return "Pictures arrive evenly.";
  const parts = [
    ["the practice logic", smooth.simulation],
    ["the fighter movement", smooth.animation],
    ["the hands", smooth.hands],
    ["sending to the graphics card", smooth.submit + smooth.copy],
    ["the graphics card", frameStats.gpu ?? 0],
  ] as const;
  const most = parts.reduce((best, item) => (item[1] > best[1] ? item : best));
  if (most[1] > 6) return `Most time goes into ${most[0]}.`;
  return "The measured parts are quick. The graphics card, the browser or another program holds it up.";
};
let timer: ReturnType<typeof setInterval>;
onMounted(() => {
  read();
  timer = setInterval(read, EVERY_MS);
});
onBeforeUnmount(() => clearInterval(timer));
</script>

<template>
  <aside
    class="stats"
    aria-label="Speed"
    :class="{ 'is-full': state.arena.graphics.stats === 'full' }"
  >
    <p class="top">
      <b>{{ top.fps }}</b> FPS<template
        v-if="state.arena.graphics.stats !== 'fps'"
      >
        <b>{{ top.time }}</b></template
      >
    </p>
    <template v-if="state.arena.graphics.stats === 'full'">
      <dl>
        <div
          v-for="row in rows"
          :key="row.name"
          :class="{ 'is-high': row.isHigh }"
        >
          <dt>{{ row.name }}</dt>
          <dd>
            {{ row.value }}<small v-if="row.note">{{ row.note }}</small>
          </dd>
        </div>
      </dl>
      <p>{{ verdict }}</p>
      <button
        type="button"
        class="btn is-small"
        @click="state.arena.graphics.stats = 'off'"
      >
        Close
      </button>
    </template>
  </aside>
</template>

<style scoped lang="scss">
.stats {
  position: fixed;
  left: 10px;
  bottom: 10px;
  z-index: 9;
  padding: 3px 10px;
  border-radius: var(--radius);
  background: rgb(8 11 15 / 95%);
  color: #e7edf3;
  font: 500 14px/1.35 var(--condensed);
  font-variant-numeric: tabular-nums;
  pointer-events: none;
  &.is-full {
    width: 292px;
    padding: 8px 12px 10px;
  }
  p {
    margin: 0;
  }
  .btn {
    pointer-events: auto;
    margin-top: 6px;
  }
}
.top {
  b {
    font-size: 18px;
  }
  b + b,
  b:not(:first-child) {
    margin-left: 10px;
  }
}
dl {
  margin: 4px 0;
}
dl div {
  display: flex;
  justify-content: space-between;
  gap: 10px;
}
dt {
  color: #9fb0c0;
}
dd {
  margin: 0;
  text-align: right;
}
small {
  display: block;
  color: #9fb0c0;
  font-size: 12px;
}
.is-high dd {
  color: #ffb340;
}
</style>
