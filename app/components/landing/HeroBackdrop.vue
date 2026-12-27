<script setup lang="ts">
import { computed } from "vue";

/** The dojo at dusk from the practice stage, as a drawing. The fighters stand on its floor. */
const { travelled = 0 } = defineProps<{
  /** How far the camera has moved to the right, in units of this drawing. The hall repeats itself, so it can go on for ever. */
  travelled?: number;
}>();
const HALL = 720;
const BOARD = 180;
const repeated = (way: number, length: number): number =>
  -(((way % length) + length) % length);
/** The hall stands behind the fighters, so it passes a little slower than the floor. */
const hall = computed(() => repeated(travelled * 0.8, HALL));
const HALLS = [0, HALL, HALL * 2];
const boards = computed(() => {
  const from = repeated(travelled, BOARD);
  return Array.from({ length: 13 }, (_, index) => {
    const x = from + (index - 2) * BOARD;
    return `M${(627 + (x - 627) * 0.8).toFixed(1)} 482L${(627 + (x - 627) * 1.36).toFixed(1)} 627`;
  }).join("");
});
</script>

<template>
  <svg
    class="backdrop"
    viewBox="0 0 1254 627"
    preserveAspectRatio="xMaxYMid slice"
  >
    <defs>
      <linearGradient id="dusk-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#d94a4c" />
        <stop offset="0.6" stop-color="#f2704a" />
        <stop offset="1" stop-color="#ffb877" />
      </linearGradient>
      <linearGradient id="dusk-floor" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#7a2c30" />
        <stop offset="1" stop-color="#b0603f" />
      </linearGradient>
    </defs>
    <path d="M0 0h1254v480H0z" fill="url(#dusk-sky)" />
    <circle cx="700" cy="300" r="150" fill="#fff0cc" />
    <path
      d="M0 420c140-60 260-50 400-16s250 30 390-10 320-40 464 6v90H0z"
      fill="#e0704f"
    />
    <path
      d="M0 456c160-36 300-24 470 0s300 20 450-6 230-20 334 6v40H0z"
      fill="#a52f3a"
    />
    <g fill="#a8394a">
      <path
        d="M536 262h48l-24-52zM520 318h80l-18-38h-44zM506 378h108l-22-42h-64zM528 378h64v66h-64zM540 318h40v24h-40zM548 262h24v24h-24z"
      />
    </g>
    <path d="M0 480h1254v147H0z" fill="url(#dusk-floor)" />
    <path d="M0 520h1254M0 574h1254" stroke="#5e1d2a" stroke-width="2" />
    <path :d="boards" stroke="#5e1d2a" stroke-width="2" />
    <g
      v-for="at in HALLS"
      :key="at"
      :transform="`translate(${(hall + at - 230).toFixed(1)} 0)`"
    >
      <g transform="translate(580 190) scale(1.05)">
        <path
          d="M-9 330C-2 220 8 170-4 60h22c6 100 0 160 12 270z"
          fill="#56182a"
        />
        <circle r="112" cx="-66" cy="14" fill="#d95669" />
        <circle r="104" cx="70" fill="#ee8790" />
        <circle r="76" cx="-30" cy="-46" fill="#ee8790" />
        <circle r="66" cx="96" cy="-34" fill="#ffb1ae" />
        <circle r="52" cx="-86" cy="-20" fill="#ffb1ae" />
      </g>
      <path
        d="M0 36h38v452H0zM60 399h11v84H60zM180 399h11v84h-11zM300 399h11v84h-11zM420 399h11v84h-11zM540 399h11v84h-11zM660 399h11v84h-11zM330 36h3v62h-3zM314 96h36v9h-36zM314 178h36v9h-36z"
        fill="#4a1022"
      />
      <ellipse cx="332" cy="141" rx="32" ry="40" fill="#fff0cc" />
    </g>
    <path d="M0 0h1254v36H0zM0 384h1254v15H0zM0 480h1254v3H0z" fill="#4a1022" />
    <slot />
  </svg>
</template>

<style scoped>
.backdrop {
  display: block;
  width: 100%;
  height: 100%;
}
</style>
