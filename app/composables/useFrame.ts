import { onBeforeUnmount, onMounted } from "vue";

type FrameCallback = (now: number) => void;
const callbacks = new Set<FrameCallback>();

/** Runs after the trainer has moved, once per animation frame, while the component is on screen. */
export const useFrame = (callback: FrameCallback): void => {
  onMounted(() => callbacks.add(callback));
  onBeforeUnmount(() => callbacks.delete(callback));
};

/**
 * A controller has no events, it has to be asked. Drawing keeps the page busy for a while,
 * so it is asked between two drawings as well. Otherwise a short lift of the thumb could go unseen.
 */
let ask: (() => void) | null = null;
export const askBetweenDrawings = (next: (() => void) | null): void => {
  ask = next;
};

/** With 30 pictures a second every second turn only reads and does not draw. The inputs are still read every time. */
export const drawTurn = { isOn: true };

export const runFrame = (now: number): void => {
  for (const callback of callbacks) {
    ask?.();
    callback(now);
  }
  ask?.();
};
