<script setup lang="ts">
import { computed } from "vue";
import type { Side } from "@/types/input";
import { capsOf } from "@/landing/demo";
import { STRIP_IDS, useLanding } from "@/landing/landing";
import { techniqueById } from "@/techniques/library";
import { slugOf } from "@/techniques/slugs";
import CapRow from "./CapRow.vue";

/** Picks the technique for the big fighter, the key caps and the link to practice together. */
const {
  side,
  techniqueId,
  technique,
  demo,
  preview,
  isPreviewing,
  startPreview,
  endPreview,
  isStill,
} = useLanding();
const choices = STRIP_IDS.flatMap((id) => techniqueById(id) ?? []);
const SIDES: readonly Side[] = ["p1", "p2"];
const caps = computed(() => capsOf(demo.value.route, side.value));
const step = computed(() =>
  isPreviewing.value ? demo.value.frames[preview.frame.value].step : -1,
);
const isMoving = computed(() => isPreviewing.value && preview.isPlaying.value);

const pick = (id: string): void => {
  techniqueId.value = id;
  if (!isStill.value) startPreview();
  else endPreview();
};
const toggle = (): void => {
  if (!isPreviewing.value) startPreview();
  else preview.toggle();
};
</script>

<template>
  <section class="bar wrap" aria-label="Pick a technique">
    <ul class="names">
      <li v-for="item in choices" :key="item.id">
        <a
          :href="`/techniques/${slugOf(item)}`"
          role="button"
          :aria-pressed="item.id === techniqueId"
          @click.exact.prevent="pick(item.id)"
          @keydown.space.prevent="pick(item.id)"
          >{{ item.name }}</a
        >
      </li>
    </ul>
    <fieldset class="sides">
      <legend class="sr-only">Side of the screen</legend>
      <label v-for="item in SIDES" :key="item"
        ><input
          v-model="side"
          type="radio"
          name="side"
          :value="item"
          class="sr-only"
        /><span>{{ item.toUpperCase() }}</span></label
      >
    </fieldset>
    <CapRow
      class="caps"
      :caps="caps"
      :step="step"
      :aria-label="`${technique.name}, inputs on the ${side === 'p1' ? 'left' : 'right'} side`"
    />
    <button
      type="button"
      class="round"
      :aria-label="
        isMoving ? `Pause the ${technique.name}` : `Play the ${technique.name}`
      "
      @click="toggle"
    >
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
        <path
          :d="isMoving ? 'M2 1h3v10H2zM7 1h3v10H7z' : 'M2.500 1v10L11 6z'"
          fill="currentColor"
        />
      </svg>
    </button>
  </section>
</template>

<style scoped lang="scss">
.bar {
  display: flex;
  align-items: center;
  gap: 22px;
  min-height: 108px;
  border-bottom: 1px solid var(--line-strong);
  background: var(--surface);
  --cap: 49px;
}
.names {
  display: flex;
  gap: 28px;
  margin-right: auto;
  a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    color: var(--muted);
    font: 500 17px/1.2 var(--body);
    text-decoration: none;
    white-space: nowrap;
    text-transform: capitalize;
    &:hover {
      color: var(--ivory);
    }
    &[aria-pressed="true"] {
      color: var(--mint);
      font-weight: 600;
    }
  }
}
.sides {
  display: flex;
  gap: 22px;
  margin: 0;
  padding: 0;
  border: 0;
  label {
    cursor: pointer;
  }
  span {
    display: grid;
    place-items: center;
    min-height: 32px;
    color: var(--muted);
    font: 600 15px/1 var(--condensed);
  }
  :checked + span {
    color: var(--mint);
    text-decoration: underline;
    text-underline-offset: 6px;
    text-decoration-thickness: 2px;
  }
  :focus-visible + span {
    outline: 2px solid var(--mint);
    outline-offset: 4px;
  }
}
@media (max-width: 1280px) {
  .bar {
    --cap: 42px;
  }
  .names {
    gap: 20px;
  }
}
@media (max-width: 1120px) {
  .bar {
    display: grid;
    grid-template-columns: auto 1fr auto;
    gap: 8px 24px;
    padding-block: 14px 22px;
  }
  .names {
    grid-column: 1 / -1;
    overflow-x: auto;
    scrollbar-width: none;
  }
}
@media (max-width: 760px) {
  .bar {
    --cap: 36px;
    --cap-gap: 6px;
    gap: 6px 14px;
  }
  .names {
    gap: 14px;
    margin-right: calc(var(--side) * -1);
    a {
      font-size: 15px;
    }
    li:last-child {
      padding-right: var(--side);
    }
  }
  .sides {
    gap: 14px;
  }
  .caps {
    justify-content: center;
  }
  .round {
    width: 28px;
    height: 28px;
  }
}
@media (max-width: 400px) {
  .bar {
    --cap: 32px;
    --cap-gap: 5px;
  }
}
@media (max-width: 350px) {
  .bar {
    --cap: 26px;
    --cap-gap: 4px;
    gap: 6px 10px;
  }
  .sides {
    gap: 10px;
  }
}
</style>
