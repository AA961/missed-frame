import { ref } from "vue";

const LEVELS = ["high", "medium", "low"] as const;
/** Level that "Automatic" uses right now. It only ever goes down during a visit, and every level is 3D: the flat drawing is never chosen for the player. */
export const autoLevel = ref<(typeof LEVELS)[number]>("high");
export const renderFps = ref(0);

const SLOW_MS = 27;
/** With fewer pictures a second on purpose, a picture is only slow when it comes this much later than asked for. */
const LATE = 1.6;
const WINDOW = 45;
/** A page that is still loading is slow for a moment as well, so one slow stretch is not enough. */
const SLOW_STRETCHES = 2;
let samples: number[] = [];
let slowStretches = 0;

/**
 * Call for every picture that was really drawn right after another one, with the time between the two.
 * A picture after a rest must stay out: hands that wait for the next key press are not slow.
 */
export const noteRender = (
  gap: number,
  isAuto: boolean,
  wantedMs = 0,
): void => {
  if (gap <= 0) return;
  samples.push(gap);
  if (samples.length < WINDOW) return;
  const sorted = [...samples].sort((a, b) => a - b);
  const typical = sorted[Math.floor(sorted.length / 2)];
  samples = [];
  renderFps.value = Math.round(1000 / typical);
  slowStretches =
    isAuto && typical > Math.max(SLOW_MS, wantedMs * LATE)
      ? slowStretches + 1
      : 0;
  if (slowStretches < SLOW_STRETCHES) return;
  slowStretches = 0;
  const index = LEVELS.indexOf(autoLevel.value);
  if (index < LEVELS.length - 1) autoLevel.value = LEVELS[index + 1];
};
export const resetPerformance = (): void => {
  samples = [];
  slowStretches = 0;
  autoLevel.value = "high";
};
