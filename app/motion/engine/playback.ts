import {
  computed,
  onBeforeUnmount,
  ref,
  shallowRef,
  watch,
  type Ref,
} from "vue";
import {
  cutById,
  lengthOf,
  locate,
  scoreOf,
  sceneById,
  type Cut,
} from "../data/storyboard";
import { Film } from "./film";
import type { Format } from "./scene";
import { DEFAULT_VOLUMES, playScore, type Bus, type Volumes } from "./sound";
import { OUTPUT_FPS, clamp } from "./time";

export const QUALITIES = [
  { id: "performance", name: "Performance", scale: 0.5, quality: "low" },
  { id: "balanced", name: "Balanced", scale: 2 / 3, quality: "low" },
  { id: "high", name: "High quality", scale: 1, quality: "high" },
  {
    id: "export",
    name: "Export quality (every frame, no sound)",
    scale: 1,
    quality: "high",
  },
] as const;
export type QualityId = (typeof QUALITIES)[number]["id"];
export const SPEEDS = [0.1, 0.25, 0.5, 1] as const;

/** Plays the film in the page. A picture is always chosen by its number, so a slow computer skips pictures and never falls behind the sound. */
export const usePlayback = (
  canvas: Ref<HTMLCanvasElement | null>,
  start = "master",
) => {
  const cut = shallowRef<Cut>(cutById(start));
  const format = ref<Format>("wide");
  const quality = ref<QualityId>("balanced");
  const speed = ref<number>(1);
  const frame = ref(0);
  const isPlaying = ref(false);
  const isLooping = ref(true);
  const isMuted = ref(true);
  const volumes = ref<Volumes>({ ...DEFAULT_VOLUMES });
  const isLoading = ref(true);
  /** Pictures drawn in the last second. Measured, not promised. */
  const measured = ref(0);
  const length = computed(() => lengthOf(cut.value));
  const place = computed(() => locate(cut.value, frame.value));

  let film: Film | null = null;
  let request = 0;
  let anchor = { time: 0, frame: 0 };
  let drawn: number[] = [];
  let sound: { context: AudioContext; buses: Record<Bus, GainNode> } | null =
    null;

  const draw = (): void => {
    if (!film || isLoading.value) return;
    const { scene, frame: local } = place.value;
    film.draw(scene, local);
    const now = performance.now();
    drawn = [...drawn.filter((time) => time > now - 1000), now];
    measured.value = drawn.length;
  };
  const stopSound = (): void => {
    void sound?.context.close();
    sound = null;
  };
  const startSound = (): void => {
    stopSound();
    // Slow motion would change the pitch of time, so sound belongs to normal speed.
    if (
      isMuted.value ||
      speed.value !== 1 ||
      quality.value === "export" ||
      !isPlaying.value
    )
      return;
    const context = new AudioContext();
    sound = {
      context,
      buses: playScore(
        context,
        context.destination,
        scoreOf(cut.value),
        volumes.value,
        context.currentTime + 0.06,
        frame.value,
      ),
    };
  };
  const tick = (now: number): void => {
    if (!isPlaying.value) return;
    request = requestAnimationFrame(tick);
    const next =
      quality.value === "export"
        ? frame.value + 1
        : anchor.frame +
          Math.floor(((now - anchor.time) / 1000) * OUTPUT_FPS * speed.value);
    if (next === frame.value) return;
    if (next >= length.value) {
      if (!isLooping.value) {
        pause();
        frame.value = length.value - 1;
      } else {
        frame.value = 0;
        restartClock();
      }
      return draw();
    }
    frame.value = Math.max(0, next);
    draw();
  };
  const restartClock = (): void => {
    anchor = { time: performance.now(), frame: frame.value };
    startSound();
  };
  const play = (): void => {
    if (isPlaying.value) return;
    if (frame.value >= length.value - 1) frame.value = 0;
    isPlaying.value = true;
    restartClock();
    request = requestAnimationFrame(tick);
  };
  const pause = (): void => {
    isPlaying.value = false;
    cancelAnimationFrame(request);
    stopSound();
  };
  const seek = (to: number): void => {
    frame.value = Math.round(clamp(to, 0, length.value - 1));
    if (isPlaying.value) restartClock();
    draw();
  };
  const step = (by: number): void => {
    pause();
    seek(frame.value + by);
  };
  const load = async (): Promise<void> => {
    if (!canvas.value) return;
    const wasPlaying = isPlaying.value;
    pause();
    isLoading.value = true;
    const { scale, quality: detail } = QUALITIES.find(
      (item) => item.id === quality.value,
    )!;
    if (film) film.setOptions({ format: format.value, scale, quality: detail });
    else
      film = new Film(canvas.value, {
        format: format.value,
        scale,
        quality: detail,
      });
    for (const id of new Set(cut.value.clips.map((item) => item.scene)))
      await film.prepare(sceneById(id));
    isLoading.value = false;
    draw();
    if (wasPlaying) play();
  };
  const choose = (id: string): void => {
    cut.value = cutById(id);
    frame.value = 0;
    void load();
  };
  watch([format, quality], () => void load());
  watch([speed, isMuted], () => isPlaying.value && restartClock());
  watch(
    volumes,
    (next) => {
      if (sound)
        for (const [bus, node] of Object.entries(sound.buses))
          node.gain.value = next[bus as Bus];
    },
    { deep: true },
  );
  onBeforeUnmount(() => {
    pause();
    film?.dispose();
  });
  return {
    cut,
    format,
    quality,
    speed,
    frame,
    length,
    place,
    isPlaying,
    isLooping,
    isMuted,
    volumes,
    isLoading,
    measured,
    load,
    play,
    pause,
    seek,
    step,
    choose,
  };
};
export type Playback = ReturnType<typeof usePlayback>;
