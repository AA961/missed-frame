<script setup lang="ts">
import { computed } from "vue";
import { readSignal } from "@/engine/input/gamepadReader";
import { signalParts } from "@/engine/input/padSignals";
import { useControllers } from "@/composables/useControllers";

/** What the connected controller sends right now, unfiltered, and what the app makes of it. */
const controllers = useControllers();
const { activePad, snapshot, profile, padSetup } = controllers;
const ARROWS: Record<string, string> = {
  "0,0": "Neutral",
  "1,0": "→",
  "-1,0": "←",
  "0,1": "↑",
  "0,-1": "↓",
  "1,1": "↗",
  "-1,1": "↖",
  "1,-1": "↘",
  "-1,-1": "↙",
};
const parts = computed(() =>
  padSetup.value ? signalParts(padSetup.value) : [],
);
const on = computed(() => {
  const [pad, own] = [snapshot.value, profile.value];
  return pad && own
    ? parts.value.filter(
        (part) =>
          own.signals[part.key] &&
          readSignal(pad, own.signals[part.key], own, false),
      )
    : [];
});
const arrow = computed(() => {
  const has = (action: string): number =>
    Number(on.value.some((part) => part.action === action));
  return ARROWS[`${has("right") - has("left")},${has("up") - has("down")}`];
});
const status = computed(() =>
  !activePad.value
    ? "No controller"
    : activePad.value.isReady
      ? "Connected and ready"
      : "Connected, needs the setup",
);
</script>

<template>
  <section class="monitor" aria-label="Controller signals">
    <dl>
      <div>
        <dt>Status</dt>
        <dd :class="{ 'is-good': activePad?.isReady }">{{ status }}</dd>
      </div>
      <template v-if="activePad && snapshot">
        <div>
          <dt>Controller</dt>
          <dd>{{ activePad.name }}</dd>
        </div>
        <div>
          <dt>Buttons and axes</dt>
          <dd class="num">
            {{ snapshot.buttons.length }} and {{ snapshot.axes.length }}
          </dd>
        </div>
        <div>
          <dt>Direction</dt>
          <dd class="big">{{ arrow }}</dd>
        </div>
        <div>
          <dt>The game gets</dt>
          <dd>{{ on.map((part) => part.name).join(" + ") || "Nothing" }}</dd>
        </div>
      </template>
    </dl>
    <template v-if="snapshot">
      <h4>Buttons</h4>
      <div class="buttons">
        <span
          v-for="(item, index) in snapshot.buttons"
          :key="index"
          :class="{ 'is-on': item.pressed }"
          :style="{ '--share': `${Math.round(item.value * 100)}%` }"
          class="num"
          >{{ index }}</span
        >
      </div>
      <h4>Sticks and axes</h4>
      <div v-for="(value, index) in snapshot.axes" :key="index" class="axis">
        <span class="num">{{ index }}</span><span class="track"
          ><i
            class="zone"
            :style="{
              left: `${50 - (profile?.deadZone ?? 0) * 50}%`,
              width: `${(profile?.deadZone ?? 0) * 100}%`,
            }" /><i
            class="edge"
            :style="{ left: `${50 - (profile?.threshold ?? 0) * 50}%` }" /><i
            class="edge"
            :style="{ left: `${50 + (profile?.threshold ?? 0) * 50}%` }" /><i
            class="dot"
            :style="{
              left: `${50 + Math.max(-1, Math.min(1, value)) * 50}%`,
            }" /></span
        ><span class="num value">{{
          Math.abs(value) > 1.05 ? "rest" : value.toFixed(2)
        }}</span>
      </div>
    </template>
    <p v-else class="muted">
      Press any button on your controller and its signals show up here.
    </p>
  </section>
</template>

<style scoped lang="scss">
.monitor {
  display: grid;
  gap: 10px;
  align-content: start;
  padding: 14px 16px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
  h4 {
    margin: 4px 0 0;
    font: 600 16px/1.2 var(--condensed);
  }
  p {
    margin: 0;
  }
}
dl {
  margin: 0;
  font: 500 16px/1.3 var(--condensed);
  div {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 5px 0;
    border-bottom: 1px solid var(--line);
  }
  dt {
    color: var(--muted);
  }
  dd {
    margin: 0;
    text-align: right;
  }
  .is-good {
    color: var(--correct);
  }
  .big {
    font-size: 22px;
    font-weight: 700;
  }
}
.buttons {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(38px, 1fr));
  gap: 4px;
  span {
    display: grid;
    place-items: center;
    height: 32px;
    border: 1px solid var(--line-strong);
    border-radius: 4px;
    background: linear-gradient(
      0deg,
      var(--accent) var(--share),
      transparent var(--share)
    );
    font-size: 14px;
  }
  .is-on {
    border-color: var(--accent);
    color: var(--on-accent);
    font-weight: 700;
  }
}
.axis {
  display: grid;
  grid-template-columns: 18px 1fr 44px;
  align-items: center;
  gap: 8px;
  font-size: 14px;
}
.track {
  position: relative;
  height: 12px;
  border-radius: 6px;
  background: var(--raised);
  i {
    position: absolute;
    top: 0;
    bottom: 0;
  }
  .zone {
    background: var(--line-strong);
    opacity: 0.6;
  }
  .edge {
    width: 2px;
    margin-left: -1px;
    background: var(--hold);
  }
  .dot {
    width: 12px;
    margin-left: -6px;
    border-radius: 50%;
    background: var(--text);
  }
}
.value {
  text-align: right;
}
</style>
