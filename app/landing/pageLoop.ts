/** One animated picture on the page. */
export interface Scene {
  /** True while something on it moves by itself. */
  isPlaying: () => boolean;
  /** Draws the picture for this moment. */
  draw: (now: number, elapsed: number) => void;
  /** 0 to 1: how much of it can be seen. */
  visible: number;
  /** When the visitor last used it. */
  touchedAt: number;
  isDirty: boolean;
}

/** The one picture that may move: the last one used among those well in view, otherwise the one that is seen best. */
export const pickLeader = (scenes: Iterable<Scene>): Scene | null => {
  let best: Scene | null = null;
  for (const scene of scenes) {
    if (scene.visible <= 0 || !scene.isPlaying()) continue;
    if (!best) {
      best = scene;
      continue;
    }
    const isUsed = scene.visible > 0.25 && scene.touchedAt > best.touchedAt;
    const isWorse = best.visible > 0.25 && best.touchedAt > scene.touchedAt;
    if (isUsed || (!isWorse && scene.visible > best.visible)) best = scene;
  }
  return best;
};

export interface LoopClock {
  request: (callback: (now: number) => void) => number;
  cancel: (id: number) => void;
}
const browserClock: LoopClock = {
  request: (callback) => requestAnimationFrame(callback),
  cancel: (id) => cancelAnimationFrame(id),
};

/**
 * The only animation loop of the page. It sleeps when nothing moves, when the page is hidden and when no picture is in view.
 * A picture that stands still is drawn once after a change.
 */
export class PageLoop {
  private readonly scenes = new Set<Scene>();
  private readonly listeners = new Set<(now: number) => void>();
  private id = 0;
  private last = 0;
  private isHidden = false;
  /** Called after each round that drew something, with the time between rounds and the time spent. */
  onPicture: ((interval: number, work: number, now: number) => void) | null =
    null;

  constructor(
    private readonly clock: LoopClock = browserClock,
    private readonly time: () => number = () => performance.now(),
  ) {}

  add(scene: Scene): () => void {
    this.scenes.add(scene);
    this.wake();
    return () => {
      this.scenes.delete(scene);
      if (!this.scenes.size && !this.listeners.size) this.sleep();
    };
  }

  /** Runs in every round, before anything is drawn. Keeps the loop awake until it is taken away again. */
  listen(listener: (now: number) => void): () => void {
    this.listeners.add(listener);
    this.wake();
    return () => this.listeners.delete(listener);
  }

  /** Something changed. Starts the loop again if it sleeps. */
  wake(): void {
    if (this.id || this.isHidden) return;
    this.id = this.clock.request(this.round);
  }

  setHidden(isHidden: boolean): void {
    this.isHidden = isHidden;
    if (isHidden) this.sleep();
    else {
      for (const scene of this.scenes) scene.isDirty = true;
      this.wake();
    }
  }

  get isAwake(): boolean {
    return this.id !== 0;
  }

  private readonly round = (now: number): void => {
    this.id = 0;
    // After a pause the pictures go on from where they stopped and do not catch up.
    const interval = this.last ? now - this.last : 0;
    const elapsed = Math.min(100, interval);
    for (const listener of this.listeners) listener(now);
    const leader = pickLeader(this.scenes);
    const from = this.time();
    let isDrawn = false;
    for (const scene of this.scenes) {
      if (scene.visible <= 0) continue;
      if (scene !== leader && !scene.isDirty) continue;
      scene.isDirty = false;
      scene.draw(now, scene === leader ? elapsed : 0);
      isDrawn = true;
    }
    if (leader && isDrawn) this.onPicture?.(interval, this.time() - from, now);
    this.last = leader ? now : 0;
    if (
      leader ||
      this.listeners.size ||
      [...this.scenes].some((scene) => scene.isDirty && scene.visible > 0)
    )
      this.id = this.clock.request(this.round);
  };

  private sleep(): void {
    if (this.id) this.clock.cancel(this.id);
    this.id = 0;
    this.last = 0;
  }
}
