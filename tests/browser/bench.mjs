// Measures how smoothly the start page runs on this computer, with the real graphics card.
// Usage: npm run build && npm run bench:landing
//   --seconds 30       length of the long scenes (the orbit and the double replay)
//   --runs 3           warm runs after the cold one
//   --quality auto     auto, quality or performance; several with a comma
//   --size 1440x900    size of the page, and --scale 2 for a screen with twice the pixels
//   --browser chrome   chrome, msedge or chromium; without it the first one that is installed
//   --headless         no window. Mostly draws without the graphics card, so it says little about it
//   --load             only the opening, which also works for a page without 3D (APP_URL=http://...)
//   --out report.json  also writes every number to a file
import { writeFileSync } from "node:fs";
import { cpus, totalmem } from "node:os";
import { parseArgs } from "node:util";
import { openBrowser, round, sum, watchPage } from "./benchTools.mjs";
import { startNuxt } from "./target.mjs";

const { values: options } = parseArgs({
  options: {
    seconds: { type: "string", default: "30" },
    runs: { type: "string", default: "3" },
    quality: { type: "string", default: "auto" },
    size: { type: "string", default: "1440x900" },
    scale: { type: "string", default: "1" },
    browser: { type: "string" },
    headless: { type: "boolean", default: false },
    load: { type: "boolean", default: false },
    out: { type: "string" },
  },
});
const SECONDS = Number(options.seconds);
const RUNS = Number(options.runs);
const [WIDTH, HEIGHT] = options.size.split("x").map(Number);
const PAGE_KEY = "tekken-execution-lab/start-page";

const browser = await openBrowser(options);
const server = process.env.APP_URL
  ? { origin: new URL(process.env.APP_URL).origin, close: () => undefined }
  : await startNuxt();
const { origin } = server;
const rows = [];
let renderer = "";
let hasWarned = false;

const wait = (page, ms) => page.waitForTimeout(ms);
const measure = async (page, name, run) => {
  await page.evaluate(() => window.bench.start());
  await run();
  const row = sum(await page.evaluate(() => window.bench.stop()));
  return { name, ...row };
};
const show = async (page, selector) => {
  await page
    .locator(selector)
    .first()
    .evaluate((element) =>
      element.scrollIntoView({ block: "center", behavior: "instant" }),
    );
  await page.waitForSelector(`${selector}[data-live], ${selector}`, {
    timeout: 30_000,
  });
  await wait(page, 900);
};

const newContext = async (quality) => {
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: Number(options.scale),
    reducedMotion: "no-preference",
  });
  await context.addInitScript(
    ([key, value]) => {
      localStorage.getItem(key) ?? localStorage.setItem(key, value);
    },
    [PAGE_KEY, JSON.stringify({ quality })],
  );
  await context.addInitScript(watchPage);
  return context;
};

const opening = async (context, name) => {
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);
  const problems = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on(
    "console",
    (message) => message.type() === "error" && problems.push(message.text()),
  );
  const network = await context.newCDPSession(page);
  await network.send("Network.enable");
  let [bytes, scripts] = [0, 0];
  const kinds = new Map();
  network.on("Network.responseReceived", ({ requestId, type }) =>
    kinds.set(requestId, type),
  );
  network.on("Network.loadingFinished", ({ requestId, encodedDataLength }) => {
    bytes += encodedDataLength;
    if (kinds.get(requestId) === "Script") scripts += encodedDataLength;
  });
  await page.goto(`${origin}/`);
  await page.waitForFunction(
    () => document.querySelector("#__nuxt")?.__vue_app__ !== undefined,
  );
  await wait(page, 1500);
  const times = await page.evaluate(() => ({
    firstPaint:
      performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0,
    largest: window.bench.largest ?? 0,
    shift: window.bench.shift,
    ready:
      performance.getEntriesByType("navigation")[0].domContentLoadedEventEnd,
    tasks: window.bench.tasks.length,
    blocked: window.bench.tasks.reduce(
      (all, task) => all + Math.max(0, task.ms - 50),
      0,
    ),
  }));
  renderer ||= await page.evaluate(() => window.bench.renderer);
  const row = {
    name,
    firstPaint: Math.round(times.firstPaint),
    largest: Math.round(times.largest),
    domReady: Math.round(times.ready),
    shift: round(times.shift, 3),
    longTasks: times.tasks,
    blocked: Math.round(times.blocked),
    scriptKb: round(scripts / 1000),
    allKb: round(bytes / 1000),
  };
  return { page, problems, row };
};

const scenes = async (page) => {
  const found = [];
  await wait(page, 500);
  found.push(
    await measure(page, `Big picture, ${SECONDS} s`, () =>
      wait(page, SECONDS * 1000),
    ),
  );
  found.push(
    await measure(page, "Changing techniques", async () => {
      for (let index = 0; index < 8; index++) {
        await page
          .locator("main > .bar .names a")
          .nth(index % 4)
          .evaluate((link) => link.click());
        await page
          .locator("main > .bar .round")
          .evaluate((button) => button.click());
        await wait(page, Math.min(900, SECONDS * 100));
      }
    }),
  );
  await show(page, "#replay canvas");
  await page.locator('#replay [aria-label="Play"]').click();
  found.push(
    await measure(page, `Two replays, ${SECONDS} s`, () =>
      wait(page, SECONDS * 1000),
    ),
  );
  await page.locator('#replay [aria-label="Pause"]').click();
  found.push(
    await measure(page, "Dragging the line", () =>
      page.locator("#replay .scrub input").evaluate(
        (input, pictures) =>
          new Promise((done) => {
            let count = 0;
            const move = () => {
              input.value = String(Math.round(12 + 12 * Math.sin(count / 9)));
              input.dispatchEvent(new Event("input", { bubbles: true }));
              if (++count < pictures) setTimeout(move, 16);
              else done();
            };
            move();
          }),
        Math.min(300, SECONDS * 30),
      ),
    ),
  );
  await show(page, "#controllers canvas");
  await page.waitForSelector(
    '#controllers [aria-label="Pause the hands"], #controllers [aria-label="Play the hands"]',
  );
  found.push(
    await measure(page, "Hands on the controller", () =>
      wait(page, Math.min(10, SECONDS) * 1000),
    ),
  );
  await page.evaluate(() => window.gc?.());
  const before = await page.evaluate(
    () => performance.memory?.usedJSHeapSize ?? 0,
  );
  const visits = 5;
  // No element may be handed out here: the browser would keep the whole page for it, and the memory would seem to grow.
  found.push(
    await measure(
      page,
      `Leaving and coming back, ${visits} times`,
      async () => {
        for (let visit = 0; visit < visits; visit++) {
          await page.evaluate(() =>
            document.querySelector('footer a[href="/mechanics"]').click(),
          );
          await page.waitForFunction(
            () =>
              location.pathname === "/mechanics" &&
              !document.querySelector(".hero"),
          );
          await page.goBack();
          await page.waitForFunction(
            () => document.querySelector(".hero .hall") !== null,
          );
          await wait(page, 300);
        }
      },
    ),
  );
  await page.evaluate(() => window.gc?.());
  const row = found.at(-1);
  row.heapGrowthMb = round(
    ((await page.evaluate(() => performance.memory?.usedJSHeapSize ?? 0)) -
      before) /
      1e6,
  );
  return found;
};

const print = (title, list, columns) => {
  console.log(`\n${title}`);
  const lines = [
    columns.map(([head]) => head),
    ...list.map((row) =>
      columns.map(([, key]) =>
        row[key] === null || row[key] === undefined ? "-" : String(row[key]),
      ),
    ),
  ];
  const widths = columns.map((_, index) =>
    Math.max(...lines.map((line) => line[index].length)),
  );
  for (const line of lines)
    console.log(
      line
        .map((cell, index) =>
          index ? cell.padStart(widths[index]) : cell.padEnd(widths[index]),
        )
        .join("  "),
    );
};
const OPENING = [
  ["Opening", "name"],
  ["first paint ms", "firstPaint"],
  ["largest paint ms", "largest"],
  ["layout shift", "shift"],
  ["long tasks", "longTasks"],
  ["blocked ms", "blocked"],
  ["scripts KB", "scriptKb"],
  ["all KB", "allKb"],
];
const SCENES = [
  ["Scene", "name"],
  ["per second", "perSecond"],
  ["median ms", "median"],
  ["p95", "p95"],
  ["p99", "p99"],
  ["% > 20 ms", "over20"],
  ["% > 33.3 ms", "over33"],
  ["script ms", "workMedian"],
  ["script p95", "workP95"],
  ["card ms", "gpuMedian"],
  ["card p95", "gpuP95"],
  ["draw calls", "calls"],
  ["triangles", "triangles"],
  ["long tasks", "longTasks"],
  ["longest", "longest"],
  ["heap MB", "heapMb"],
  ["buffer", "buffer"],
];

try {
  for (const quality of options.quality.split(",")) {
    const context = await newContext(quality);
    const loads = [];
    const problems = [];
    for (let run = 0; run <= RUNS; run++) {
      const name = run ? `warm ${run}` : "cold";
      const { page, problems: own, row } = await opening(context, name);
      loads.push(row);
      if (renderer && !hasWarned) {
        hasWarned = true;
        console.log(`Graphics: ${renderer}`);
        if (/swiftshader|llvmpipe|basic render|software/i.test(renderer))
          console.log(
            "This is drawing in software, without a graphics card. The times say nothing about a real one.",
          );
      }
      if (!options.load && run) {
        const found = await scenes(page);
        rows.push(...found.map((item) => ({ quality, run, ...item })));
        print(`${quality}, ${name}`, found, SCENES);
        console.log(
          `Memory after leaving and coming back: ${found.at(-1).heapGrowthMb} MB more than before`,
        );
      }
      problems.push(...own);
      await page.close();
    }
    print(`${quality}: opening the page`, loads, OPENING);
    rows.push(
      ...loads.map((row, run) => ({ quality, run, opening: true, ...row })),
    );
    if (problems.length)
      console.log(
        `\nProblems on the page: ${[...new Set(problems)].join(" | ")}`,
      );
    await context.close();
  }
} finally {
  if (options.out) {
    writeFileSync(
      options.out,
      JSON.stringify(
        {
          when: new Date().toISOString(),
          renderer,
          browser: browser.version(),
          processor: cpus()[0]?.model,
          cores: cpus().length,
          memoryGb: round(totalmem() / 1e9),
          size: options.size,
          scale: options.scale,
          seconds: SECONDS,
          rows,
        },
        null,
        2,
      ),
    );
    console.log(`\nAll numbers: ${options.out}`);
  }
  await browser.close();
  server.close();
}
