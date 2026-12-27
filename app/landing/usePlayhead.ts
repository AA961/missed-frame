import { computed, customRef, watch, type Ref } from "vue";
import { Playhead, type Range } from "./playhead";

/** A playhead whose whole frames can be shown on the page. The smooth place in between is only for pictures. */
export const usePlayhead = (
  range: () => Range,
  rate = 0.25,
  start?: number,
) => {
  const head = new Playhead(range(), rate, start);
  let tell = (): void => undefined;
  const pulse = customRef<number>((track, trigger) => {
    let count = 0;
    tell = () => {
      count++;
      trigger();
    };
    return { get: () => (track(), count), set: () => undefined };
  });
  const read = <T>(get: () => T): Ref<T> =>
    computed(() => (void pulse.value, get()));
  const change = (action: () => void): void => {
    action();
    tell();
  };

  watch(range, (next) =>
    change(() => {
      head.range = next;
      head.position = Math.max(next.from, Math.min(next.to, head.position));
      head.laps = 0;
    }),
  );

  return {
    head,
    frame: read(() => head.frame),
    isPlaying: read(() => head.isPlaying),
    isLooping: computed({
      get: () => (void pulse.value, head.isLooping),
      set: (value: boolean) => change(() => (head.isLooping = value)),
    }),
    rate: computed({
      get: () => (void pulse.value, head.rate),
      set: (value: number) => change(() => (head.rate = value)),
    }),
    /** Moves on by real time. The page is only told when a new frame begins. */
    advance: (realMs: number): void => {
      const { frame, isPlaying } = head;
      head.advance(realMs);
      if (head.frame !== frame || head.isPlaying !== isPlaying) tell();
    },
    toggle: () => change(() => head.toggle()),
    play: () => change(() => (head.isPlaying = true)),
    pause: () => change(() => (head.isPlaying = false)),
    seek: (frame: number) => change(() => head.seek(frame)),
    step: (by: 1 | -1) => change(() => head.step(by)),
    restart: () => change(() => head.restart()),
  };
};
export type PagePlayhead = ReturnType<typeof usePlayhead>;
