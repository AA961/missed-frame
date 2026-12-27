import { frameStats } from "./frameStats";

interface TimerExtension {
  TIME_ELAPSED_EXT: number;
  GPU_DISJOINT_EXT: number;
}

/** Pictures that may wait for an answer at once. */
const MOST_WAITING = 6;

/**
 * Asks the graphics card how long its last pictures took. The answers come a few pictures later and are never waited for.
 * Many browsers do not offer this. Then the value stays empty.
 */
export class GpuTimer {
  /** Only runs while someone looks at the numbers. */
  static isOn = false;
  private readonly extension: TimerExtension | null;
  private readonly waiting: WebGLQuery[] = [];
  private readonly free: WebGLQuery[] = [];
  private isMeasuring = false;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.extension = gl.getExtension(
      "EXT_disjoint_timer_query_webgl2",
    ) as TimerExtension | null;
  }

  begin(): void {
    const { gl, extension } = this;
    if (!GpuTimer.isOn || !extension) return void (frameStats.gpu = null);
    this.collect(extension);
    if (this.waiting.length >= MOST_WAITING) return;
    const query = this.free.pop() ?? gl.createQuery();
    if (!query) return;
    gl.beginQuery(extension.TIME_ELAPSED_EXT, query);
    this.waiting.push(query);
    this.isMeasuring = true;
  }

  end(): void {
    if (!this.isMeasuring || !this.extension) return;
    this.isMeasuring = false;
    this.gl.endQuery(this.extension.TIME_ELAPSED_EXT);
  }

  private collect(extension: TimerExtension): void {
    const { gl } = this;
    const isBroken = gl.getParameter(extension.GPU_DISJOINT_EXT) as boolean;
    while (
      this.waiting.length &&
      gl.getQueryParameter(this.waiting[0], gl.QUERY_RESULT_AVAILABLE)
    ) {
      const query = this.waiting.shift()!;
      if (!isBroken)
        frameStats.gpu =
          (gl.getQueryParameter(query, gl.QUERY_RESULT) as number) / 1e6;
      this.free.push(query);
    }
  }
}
