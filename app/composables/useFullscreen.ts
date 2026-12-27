import { ref } from "vue";

const REQUEST_SETTLES_MS = 1200;

const fillsScreen = (): boolean =>
  document.fullscreenElement !== null ||
  matchMedia("(display-mode: fullscreen)").matches;

export const isFullscreen = ref(
  typeof document !== "undefined" && fillsScreen(),
);
let requestedAt = -Infinity;

if (typeof document !== "undefined") {
  const update = (): void => {
    isFullscreen.value = fillsScreen();
  };
  document.addEventListener("fullscreenchange", update);
  matchMedia("(display-mode: fullscreen)").addEventListener("change", update);
}

/** The window can lose focus for a moment while it grows. Keys held at that time are still held. */
export const isEnteringFullscreen = (): boolean =>
  performance.now() - requestedAt < REQUEST_SETTLES_MS;

/** Resolves to false when the browser refuses. It only allows this right after a key press or a click. */
export const enterFullscreen = async (): Promise<boolean> => {
  if (fillsScreen()) return true;
  const root = document.documentElement;
  if (!root.requestFullscreen) return false;
  requestedAt = performance.now();
  try {
    await root.requestFullscreen({ navigationUI: "hide" });
    return true;
  } catch {
    requestedAt = -Infinity;
    return false;
  }
};

export const toggleFullscreen = async (): Promise<boolean> => {
  if (!document.fullscreenElement) return enterFullscreen();
  await document.exitFullscreen();
  return true;
};
