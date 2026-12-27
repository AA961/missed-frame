// What both benchmarks share: starting a real browser, watching a page from the outside and adding up what was seen.
import { chromium } from "playwright";

const flagsFor = (isHeadless) => [
  "--disable-backgrounding-occluded-windows",
  "--disable-renderer-backgrounding",
  "--enable-precise-memory-info",
  "--js-flags=--expose-gc",
  ...(isHeadless
    ? [
        "--use-gl=angle",
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
        "--ignore-gpu-blocklist",
      ]
    : []),
];

/** `name` is chrome, msedge or chromium. Without it the first one that is installed is used. */
export const openBrowser = async ({ browser: name, headless }) => {
  const tried = [];
  const choices = process.env.CHROMIUM_PATH
    ? [{ executablePath: process.env.CHROMIUM_PATH }]
    : name
      ? [name === "chromium" ? {} : { channel: name }]
      : [{ channel: "chrome" }, { channel: "msedge" }, {}];
  for (const choice of choices) {
    try {
      return await chromium.launch({
        ...choice,
        headless,
        args: flagsFor(headless),
      });
    } catch (error) {
      tried.push(String(error).split("\n")[0]);
    }
  }
  throw new Error(`No browser could be started:\n${tried.join("\n")}`);
};

/** Runs before the page and only watches: every picture, what was drawn for it and how long it took. The page itself knows nothing of it. */
export const watchPage = () => {
  const own = {
    pictures: [],
    tasks: [],
    live: new Set(),
    asked: [],
    gpu: [],
    buffer: [0, 0],
    renderer: "",
  };
  let current = null;
  const at = (now) => {
    if (current?.now === now) return current;
    if (current?.calls) own.pictures.push(current);
    return (current = { now, work: 0, copy: 0, calls: 0, triangles: 0 });
  };
  const request = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (callback) =>
    request((now) => {
      const picture = at(now);
      const from = performance.now();
      callback(now);
      picture.work += performance.now() - from;
    });
  const timers = new WeakMap();
  /** The card's own clock, where the browser gives it out. */
  const timerOf = (gl) => {
    if (!timers.has(gl))
      timers.set(gl, {
        ext: gl.getExtension("EXT_disjoint_timer_query_webgl2"),
        open: null,
      });
    return timers.get(gl);
  };
  const collect = (gl, ext) => {
    own.asked = own.asked.filter((query) => {
      if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) return true;
      if (!gl.getParameter(ext.GPU_DISJOINT_EXT))
        own.gpu.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
      gl.deleteQuery(query);
      return false;
    });
  };
  const types = window.WebGL2RenderingContext?.prototype;
  for (const [name, countAt, timesAt] of types
    ? [
        ["drawElements", 1],
        ["drawArrays", 2],
        ["drawElementsInstanced", 1, 4],
        ["drawArraysInstanced", 2, 3],
      ]
    : []) {
    const draw = types[name];
    types[name] = function (...rest) {
      const timer = timerOf(this);
      if (timer.ext && !timer.open) {
        collect(this, timer.ext);
        timer.open = this.createQuery();
        this.beginQuery(timer.ext.TIME_ELAPSED_EXT, timer.open);
      }
      if (current) {
        current.calls++;
        if (rest[0] === this.TRIANGLES)
          current.triangles +=
            (rest[countAt] / 3) * (timesAt === undefined ? 1 : rest[timesAt]);
      }
      own.buffer = [this.drawingBufferWidth, this.drawingBufferHeight];
      return draw.apply(this, rest);
    };
  }
  const context = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
    const found = context.call(this, kind, ...rest);
    if (/webgl/.test(kind) && found) {
      own.live.add(found);
      this.drawer = found;
      own.renderer ||= found.getParameter(
        found.getExtension("WEBGL_debug_renderer_info")
          ?.UNMASKED_RENDERER_WEBGL ?? found.RENDERER,
      );
    }
    return found;
  };
  const copy = CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage = function (source, ...rest) {
    const gl = source.drawer;
    const timer = gl && timers.get(gl);
    if (timer?.open) {
      gl.endQuery(timer.ext.TIME_ELAPSED_EXT);
      own.asked.push(timer.open);
      timer.open = null;
    }
    const from = performance.now();
    copy.call(this, source, ...rest);
    if (gl && current) current.copy += performance.now() - from;
  };
  new PerformanceObserver((list) =>
    own.tasks.push(
      ...list
        .getEntries()
        .map((entry) => ({ at: entry.startTime, ms: entry.duration })),
    ),
  ).observe({ type: "longtask", buffered: true });
  own.shift = 0;
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      if (!entry.hadRecentInput) own.shift += entry.value;
    }
  }).observe({ type: "layout-shift", buffered: true });
  new PerformanceObserver((list) => {
    own.largest = list.getEntries().at(-1).startTime;
  }).observe({ type: "largest-contentful-paint", buffered: true });
  own.from = 0;
  own.start = () => {
    own.pictures = [];
    own.gpu = [];
    own.from = performance.now();
  };
  own.stop = () => ({
    pictures: own.pictures,
    gpu: own.gpu,
    buffer: own.buffer,
    tasks: own.tasks.filter((task) => task.at >= own.from),
    heap: performance.memory?.usedJSHeapSize ?? 0,
    seconds: (performance.now() - own.from) / 1000,
    contexts: [...own.live].filter((gl) => !gl.isContextLost()).length,
  });
  window.bench = own;
};

export const at = (sorted, share) =>
  sorted.length
    ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))]
    : 0;
export const sort = (list) => list.toSorted((a, b) => a - b);
export const share = (list, test) =>
  list.length ? (100 * list.filter(test).length) / list.length : 0;
export const round = (value, places = 1) => Number(value.toFixed(places));

export const sum = ({
  pictures,
  gpu,
  buffer,
  tasks,
  heap,
  seconds,
  contexts,
}) => {
  const intervals = sort(
    pictures
      .slice(1)
      .map((picture, index) => picture.now - pictures[index].now),
  );
  const work = sort(pictures.map((picture) => picture.work));
  const card = sort(gpu);
  return {
    pictures: pictures.length,
    perSecond: round(pictures.length / seconds),
    under18: round(
      share(intervals, (ms) => ms <= 18),
      1,
    ),
    median: round(at(intervals, 0.5), 2),
    p95: round(at(intervals, 0.95), 2),
    p99: round(at(intervals, 0.99), 2),
    over20: round(
      share(intervals, (ms) => ms > 20),
      2,
    ),
    over33: round(
      share(intervals, (ms) => ms > 33.4),
      2,
    ),
    workMedian: round(at(work, 0.5), 2),
    workP95: round(at(work, 0.95), 2),
    copyMedian: round(
      at(sort(pictures.map((picture) => picture.copy)), 0.5),
      2,
    ),
    gpuMedian: card.length ? round(at(card, 0.5), 2) : null,
    gpuP95: card.length ? round(at(card, 0.95), 2) : null,
    calls: Math.max(0, ...pictures.map((picture) => picture.calls)),
    triangles: Math.round(
      Math.max(0, ...pictures.map((picture) => picture.triangles)),
    ),
    longTasks: tasks.length,
    longest: Math.round(Math.max(0, ...tasks.map((task) => task.ms))),
    heapMb: round(heap / 1e6),
    buffer: buffer.join(" x "),
    contexts,
  };
};
