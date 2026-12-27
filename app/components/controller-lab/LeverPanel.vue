<script setup lang="ts">
import { computed, ref } from "vue";
import { diagonalOf } from "@/engine/hands/pathTrack";
import { DEFAULT_LEVER } from "@/engine/hands/motionPlan";
import { useFrame } from "@/composables/useFrame";
import { useLab } from "@/composables/useLab";
import { useSettings } from "@/stores/settings";
import SliderField from "@/components/ui/SliderField.vue";
import ToggleSwitch from "@/components/ui/ToggleSwitch.vue";

/** The lever from above, with its gate and switches, plus the values it is drawn with. */
const lab = useLab();
const { state } = useSettings();
const lever = computed(() => lab.device.value.lever!);
const R = 78;

const at = ref<[number, number]>([0, 0]);
const trail = ref<[number, number][]>([]);
let lastT = -1;
useFrame(() => {
  const { t } = lab.player.value;
  if (t === lastT) return;
  if (t < lastT || t - lastT > 4) trail.value = [];
  lastT = t;
  const [x, y] = lab.demo.value.plan.poseAt(t).lean;
  at.value = [x * R, -y * R];
  trail.value = [...trail.value.slice(-60), at.value];
});
const gate = computed(() => {
  if (lever.value.gate === "circle")
    return `M ${R} 0 A ${R} ${R} 0 1 1 ${-R} 0 A ${R} ${R} 0 1 1 ${R} 0`;
  const d = diagonalOf(lever.value.gate) * R;
  if (lever.value.gate === "square")
    return `M ${-R} ${-R} H ${R} V ${R} H ${-R} Z`;
  return `M ${R} 0 L ${d} ${d} L 0 ${R} L ${-d} ${d} L ${-R} 0 L ${-d} ${-d} L 0 ${-R} L ${d} ${-d} Z`;
});
const edge = computed(() => state.lab.lever.threshold * R);
const isOn = computed(() => ({
  left: at.value[0] <= -edge.value + 0.01,
  right: at.value[0] >= edge.value - 0.01,
  up: at.value[1] <= -edge.value + 0.01,
  down: at.value[1] >= edge.value - 0.01,
}));
const angle = computed(() => {
  const { height, pivot, throw: reach } = lever.value;
  return (
    (Math.asin(
      Math.min(
        0.6,
        ((Math.hypot(...at.value) / R) * reach * state.lab.lever.throw) /
          (height + pivot),
      ),
    ) *
      180) /
    Math.PI
  );
});
const reset = (): void =>
  void Object.assign(state.lab.lever, {
    ...DEFAULT_LEVER,
    gate: "own",
    top: "own",
  });
const percent = (value: number): string => `${Math.round(value * 100)}%`;
</script>

<template>
  <div class="lever">
    <svg
      viewBox="-110 -110 220 220"
      role="img"
      aria-label="Lever from above, with gate and switches"
    >
      <path :d="gate" class="gate" />
      <path
        :d="`M ${-edge} -88 V 88 M ${edge} -88 V 88 M -88 ${-edge} H 88 M -88 ${edge} H 88`"
        class="threshold"
      />
      <rect
        x="-104"
        y="-22"
        width="12"
        height="44"
        rx="2"
        :class="{ 'is-on': isOn.left }"
      />
      <rect
        x="92"
        y="-22"
        width="12"
        height="44"
        rx="2"
        :class="{ 'is-on': isOn.right }"
      />
      <rect
        x="-22"
        y="-104"
        width="44"
        height="12"
        rx="2"
        :class="{ 'is-on': isOn.up }"
      />
      <rect
        x="-22"
        y="92"
        width="44"
        height="12"
        rx="2"
        :class="{ 'is-on': isOn.down }"
      />
      <polyline
        :points="trail.map((point) => point.join()).join(' ')"
        class="trail"
      />
      <circle :cx="at[0]" :cy="at[1]" r="13" class="knob" />
    </svg>
    <p class="num">
      Tilt {{ angle.toFixed(1) }}°, {{ percent(Math.hypot(...at) / R) }} of the
      way
    </p>
    <p class="muted">
      A simulation. A lever only reports its four switches, so the path between
      them is drawn in, not measured.
    </p>
    <SliderField
      v-model="state.lab.lever.threshold"
      label="Where a switch closes"
      :min="0.2"
      :max="0.85"
      :step="0.01"
      :format="percent"
    />
    <SliderField
      v-model="state.lab.lever.throw"
      label="Throw"
      :min="0.6"
      :max="1.4"
      :step="0.05"
      :format="percent"
    />
    <SliderField
      v-model="state.lab.lever.returnFrames"
      label="Time back to the middle"
      :min="0.8"
      :max="5"
      :step="0.1"
      :format="(value) => `${value.toFixed(1)} frames`"
    />
    <SliderField
      v-model="state.lab.lever.tension"
      label="Spring tension"
      :min="0"
      :max="1"
      :step="0.05"
      :format="percent"
    />
    <label class="line"
      >Gate
      <select v-model="state.lab.lever.gate" class="field">
        <option value="own">As built</option>
        <option value="square">Square</option>
        <option value="octagon">Octagon</option>
        <option value="circle">Round</option>
      </select></label
    >
    <label class="line"
      >Top
      <select v-model="state.lab.lever.top" class="field">
        <option value="own">As built</option>
        <option value="ball">Ball</option>
        <option value="bat">Bat</option>
      </select></label
    >
    <ToggleSwitch
      v-model="state.lab.lever.hasInside"
      label="Look inside the case"
    />
    <button type="button" class="btn is-small is-quiet" @click="reset">
      Back to the usual lever
    </button>
  </div>
</template>

<style scoped lang="scss">
.lever {
  display: grid;
  gap: 8px;
  p {
    margin: 0;
  }
}
svg {
  width: 100%;
  max-width: 250px;
  margin: 0 auto;
}
.gate {
  fill: var(--raised);
  stroke: var(--line-strong);
  stroke-width: 2;
}
.threshold {
  fill: none;
  stroke: var(--hold);
  stroke-dasharray: 4 4;
  opacity: 0.7;
}
rect {
  fill: var(--line-strong);
  &.is-on {
    fill: var(--correct);
  }
}
.trail {
  fill: none;
  stroke: var(--accent);
  stroke-width: 3;
  stroke-linejoin: round;
  opacity: 0.7;
}
.knob {
  fill: var(--text);
}
.line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
</style>
