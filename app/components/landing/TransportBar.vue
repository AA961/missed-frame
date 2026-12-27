<script setup lang="ts">
import { computed } from "vue";
import { RATES } from "@/landing/playhead";
import type { PagePlayhead } from "@/landing/usePlayhead";

/** Buttons and a line to move through frames. Everything goes through one playhead, so all pictures on it agree. */
const {
  player,
  from,
  to,
  name,
  marks = [],
  isStepped = true,
} = defineProps<{
  player: PagePlayhead;
  /** First and last frame on the line. */
  from: number;
  to: number;
  name: string;
  /** Frames worth a mark on the line. */
  marks?: readonly { frame: number; tone: "right" | "wrong"; name: string }[];
  /** Buttons for single frames. */
  isStepped?: boolean;
}>();
const emit = defineEmits<{ use: [] }>();
const { frame, isPlaying, isLooping, rate } = player;
const place = (at: number): number =>
  ((at - from) / Math.max(1, to - from)) * 100;
const shown = computed(() => Math.max(from, Math.min(to, frame.value)));
const use = (action: () => void): void => {
  action();
  emit("use");
};
</script>

<template>
  <div class="transport" role="group" :aria-label="name">
    <div class="buttons">
      <button
        type="button"
        aria-label="Play from the start"
        title="Play from the start"
        @click="use(player.restart)"
      >
        <svg viewBox="0 0 16 16">
          <path
            class="line"
            d="M3.400 4.500A6 6 0 1 1 2 8.800M3 1.300v3.600h3.700"
          />
        </svg>
      </button>
      <template v-if="isStepped"
        ><button
          type="button"
          aria-label="Frame back"
          title="Frame back"
          @click="use(() => player.step(-1))"
        >
          <svg viewBox="0 0 16 16">
            <path d="M2 2h1.800v12H2zM14 2v12L5 8z" />
          </svg></button
      ></template>
      <button
        type="button"
        class="play"
        :aria-label="isPlaying ? 'Pause' : 'Play'"
        :title="isPlaying ? 'Pause' : 'Play'"
        @click="use(player.toggle)"
      >
        <svg viewBox="0 0 16 16">
          <path
            :d="
              isPlaying
                ? 'M3 2h3.500v12H3zM9.500 2H13v12H9.500z'
                : 'M3 1.500v13L14 8z'
            "
          />
        </svg>
      </button>
      <template v-if="isStepped"
        ><button
          type="button"
          aria-label="Frame forward"
          title="Frame forward"
          @click="use(() => player.step(1))"
        >
          <svg viewBox="0 0 16 16">
            <path d="M12.200 2H14v12h-1.800zM2 2v12l9-6z" />
          </svg></button
      ></template>
    </div>
    <div
      class="scrub"
      :style="{ '--place': `${place(shown)}%`, '--ticks': to - from }"
    >
      <span
        v-for="mark in marks"
        :key="mark.name"
        class="mark"
        :class="mark.tone"
        :style="{ left: `${place(mark.frame)}%` }"
      />
      <input
        type="range"
        :min="from"
        :max="to"
        step="1"
        :value="shown"
        aria-label="Frame"
        :aria-valuetext="`Frame ${shown}${marks
          .filter((mark) => mark.frame === shown)
          .map((mark) => `, ${mark.name}`)
          .join('')}`"
        @input="
          use(() =>
            player.seek(Number(($event.target as HTMLInputElement).value)),
          )
        "
      />
    </div>
    <slot />
    <label class="rate"
      ><span class="sr-only">Speed</span
      ><select v-model.number="rate">
        <option v-for="item in RATES" :key="item" :value="item">
          {{ item }}×
        </option>
      </select></label
    >
    <button
      type="button"
      class="loop"
      :aria-pressed="isLooping"
      aria-label="Loop"
      :title="isLooping ? 'Loop is on' : 'Loop is off'"
      @click="use(() => (isLooping = !isLooping))"
    >
      <svg viewBox="0 0 18 16">
        <path
          class="line"
          d="M4 9V7a3 3 0 0 1 3-3h7M11.500 1.200 14.300 4l-2.800 2.800M14 7v2a3 3 0 0 1-3 3H4M6.500 14.800 3.700 12l2.800-2.800"
        />
      </svg>
    </button>
  </div>
</template>

<style scoped lang="scss">
.transport {
  display: flex;
  align-items: center;
  gap: 18px;
}
.buttons {
  display: flex;
  gap: 4px;
  margin-left: -9px;
}
button {
  display: grid;
  place-items: center;
  width: 32px;
  height: 36px;
  color: var(--ivory);
  svg {
    width: 15px;
    height: 15px;
    path {
      fill: currentColor;
      &.line {
        fill: none;
        stroke: currentColor;
        stroke-width: 1.6;
      }
    }
  }
  &:hover {
    color: var(--mint);
  }
}
.play {
  color: var(--mint);
}
.loop {
  svg {
    width: 18px;
  }
  color: var(--muted);
  &[aria-pressed="true"] {
    color: var(--mint);
  }
}
.scrub {
  position: relative;
  flex: 1;
  min-width: 90px;
  height: 36px;
  /** The line, its frames as ticks, the part that has passed and the place itself. */
  &::before,
  &::after {
    content: "";
    position: absolute;
    pointer-events: none;
  }
  &::before {
    inset: 14px 0 13px;
    background:
      linear-gradient(var(--mint), var(--mint)) 0 50% / var(--place) 2px
        no-repeat,
      linear-gradient(var(--line-strong), var(--line-strong)) 0 50% / 100% 2px
        no-repeat,
      repeating-linear-gradient(
        90deg,
        var(--line-strong) 0 1px,
        transparent 1px calc((100% - 1px) / var(--ticks))
      );
  }
  &::after {
    left: var(--place);
    top: 5px;
    width: 3px;
    height: 26px;
    margin-left: -1.5px;
    background: var(--mint);
  }
  input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
    cursor: ew-resize;
    touch-action: pan-y;
  }
  &:has(:focus-visible) {
    outline: 2px solid var(--mint);
    outline-offset: 3px;
  }
}
.mark {
  position: absolute;
  top: 8px;
  width: 2px;
  height: 20px;
  margin-left: -1px;
  pointer-events: none;
  background: var(--mint);
  &.wrong {
    background: var(--coral);
  }
}
.rate select {
  appearance: none;
  padding: 6px 18px 6px 4px;
  border: 0;
  background: transparent
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='6'%3E%3Cpath d='m1 1 3 3.500L7 1' fill='none' stroke='%23e3bcb5' stroke-width='1.500'/%3E%3C/svg%3E")
    right 4px center no-repeat;
  color: var(--ivory);
  font: 600 16px/1.2 var(--body);
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  option {
    background: var(--surface);
  }
}
@media (max-width: 760px) {
  .transport {
    gap: 10px;
  }
  button {
    width: 30px;
  }
  .rate select {
    font-size: 15px;
  }
}
@media (max-width: 370px) {
  .transport {
    flex-wrap: wrap;
  }
  .scrub {
    order: -1;
    flex-basis: 100%;
  }
  .rate {
    margin-left: auto;
  }
}
</style>
