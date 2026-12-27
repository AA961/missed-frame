/** What one picture cost, filled in by whoever did the work. Read by the performance display and the benchmark only. */
export const frameStats = {
  /** Milliseconds of the last picture. */
  simulation: 0,
  animation: 0,
  submit: 0,
  copy: 0,
  hands: 0,
  gpu: null as number | null,
  calls: 0,
  triangles: 0,
  handCalls: 0,
  handTriangles: 0,
  fighters: 0,
  handModels: 0,
  /** Drawn pixels of the 3D picture, and of the whole stage. */
  width: 0,
  height: 0,
  stageWidth: 0,
  stageHeight: 0,
  scale: 1,
  ratio: 1,
  autoStep: 0,
  shadowMap: 0,
  /** What the graphics card keeps ready. */
  bufferPixels: 0,
  textures: 0,
  geometries: 0,
};

/** Call before a picture, so the views only have to add what they did. */
export const startFrameStats = (): void => {
  Object.assign(frameStats, {
    animation: 0,
    submit: 0,
    copy: 0,
    hands: 0,
    calls: 0,
    triangles: 0,
    handCalls: 0,
    handTriangles: 0,
    fighters: 0,
    handModels: 0,
  });
};

const LENGTH = 600;
export interface FrameTimes {
  fps: number;
  median: number;
  p95: number;
  p99: number;
  /** Share of pictures that came within 18 ms, and later than 33.3 ms. */
  onTime: number;
  late: number;
  /** Pictures that took more than 50 ms. */
  long: number;
  count: number;
}

/** The last ten seconds of picture times. It writes into one fixed list, so measuring makes no garbage. */
export class FrameMeter {
  private readonly gaps = new Float32Array(LENGTH);
  private readonly sorted = new Float32Array(LENGTH);
  private next = 0;
  private count = 0;
  private last = 0;

  /** Call once for each picture with its time stamp. */
  tick(now: number): void {
    const gap = now - this.last;
    this.last = now;
    if (gap <= 0 || gap > 1000) return;
    this.gaps[this.next] = gap;
    this.next = (this.next + 1) % LENGTH;
    this.count = Math.min(LENGTH, this.count + 1);
  }

  reset(): void {
    this.next = 0;
    this.count = 0;
  }

  /** Frames a second over the last half second. */
  get now(): number {
    let sum = 0;
    let used = 0;
    while (used < this.count && sum < 500)
      sum += this.gaps[(this.next - ++used + LENGTH) % LENGTH];
    return sum ? (used * 1000) / sum : 0;
  }

  read(): FrameTimes {
    const { count, sorted } = this;
    if (!count)
      return {
        fps: 0,
        median: 0,
        p95: 0,
        p99: 0,
        onTime: 0,
        late: 0,
        long: 0,
        count: 0,
      };
    sorted.fill(Infinity);
    sorted.set(this.gaps.subarray(0, count));
    sorted.sort();
    const at = (share: number): number =>
      sorted[Math.min(count - 1, Math.floor(count * share))];
    let sum = 0;
    let onTime = 0;
    let late = 0;
    let long = 0;
    for (let index = 0; index < count; index++) {
      const gap = sorted[index];
      sum += gap;
      if (gap <= 18) onTime++;
      if (gap > 33.3) late++;
      if (gap > 50) long++;
    }
    return {
      fps: (count * 1000) / sum,
      median: at(0.5),
      p95: at(0.95),
      p99: at(0.99),
      onTime: onTime / count,
      late: late / count,
      long,
      count,
    };
  }
}
export const frameMeter = new FrameMeter();
