<script setup lang="ts">
import { computed } from "vue";
import type { Mover } from "@/types/device";
import type { Route, Technique } from "@/types/technique";
import type { Labels } from "@/composables/useLabels";
import { hasBothDirections } from "@/engine/execution/execution";

/** The one difference people mix up: backdash keeps down and forward apart, wavedash overlaps them. */
const { labels, technique, route, mover } = defineProps<{
  labels: Labels;
  technique: Technique;
  route: Route;
  mover: Mover | null;
}>();
/** It compares two fingers, so it says nothing to one thumb, or where forward is not used. */
const active = computed<"apart" | "overlap" | null>(() => {
  if (mover) return null;
  if (technique.category === "mishima") return "overlap";
  return technique.category === "backdash" && hasBothDirections(route)
    ? "apart"
    : null;
});
</script>

<template>
  <div v-if="active" class="fingers">
    <figure :class="{ 'is-active': active === 'apart' }">
      <figcaption>
        <b>Backdash</b> {{ labels.key("down") }} is up before
        {{ labels.key("fwd") }} goes down.
      </figcaption>
      <div class="track">
        <span>{{ labels.key("down") }}</span><i style="left: 8%; width: 30%" />
      </div>
      <div class="track">
        <span>{{ labels.key("fwd") }}</span><i style="left: 52%; width: 30%" />
      </div>
    </figure>
    <figure :class="{ 'is-active': active === 'overlap' }">
      <figcaption>
        <b>Wavedash</b> {{ labels.key("fwd") }} joins while
        {{ labels.key("down") }} is still held.
      </figcaption>
      <div class="track">
        <span>{{ labels.key("down") }}</span><i style="left: 8%; width: 74%" />
      </div>
      <div class="track">
        <span>{{ labels.key("fwd") }}</span><i
          class="both"
          style="left: 40%; width: 42%"
        />
      </div>
    </figure>
  </div>
</template>

<style scoped lang="scss">
.fingers {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 12px 24px;
}
figure {
  display: grid;
  gap: 4px;
  opacity: 0.55;
  &.is-active {
    opacity: 1;
  }
}
figcaption {
  font-size: 14px;
  line-height: 1.4;
  b {
    margin-right: 3px;
  }
}
.track {
  position: relative;
  height: 20px;
  margin-left: 26px;
  border-radius: 3px;
  background: var(--raised);
  span {
    position: absolute;
    left: -26px;
    width: 20px;
    text-align: center;
    font: 700 16px/20px var(--condensed);
  }
  i {
    position: absolute;
    top: 4px;
    height: 12px;
    border-radius: 3px;
    background: var(--hold);
  }
  .both {
    background: var(--expected);
  }
}
</style>
