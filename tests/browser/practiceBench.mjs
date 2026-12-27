// Measures how smoothly practice, the replay and the Controller Lab run on this computer, with the real graphics card.
// Usage: npm run build && npm run bench:practice
//   --seconds 10        length of each scene after its warm-up
//   --long 60           length of the long scene
//   --runs 3            how often every scene is measured. The middle one by late pictures is shown, and all of them are in the file
//   --quality auto      auto, performance, medium (Balanced), high (Quality) or low (flat); several with a comma
//   --fighter zaid      zaid, sora or classic
//   --only 2,4          only these scenes, by number
//   --size 1440x900     size of the page, and --scale 1.5 for a screen with more pixels
//   --browser chrome    chrome, msedge or chromium; without it the first one that is installed
//   --headless          no window. Mostly draws without the graphics card, so it says little about it
//   --folder .output    another build, to compare two versions
//   --out report.json   also writes every number to a file
import { writeFileSync } from "node:fs";
import { cpus, totalmem } from "node:os";
import { parseArgs } from "node:util";
import { at, openBrowser, round, sort, sum, watchPage } from "./benchTools.mjs";
import { startNuxt } from "./target.mjs";

const { values: options } = parseArgs({
  options: {
    seconds: { type: "string", default: "10" },
    long: { type: "string", default: "60" },
    runs: { type: "string", default: "3" },
    quality: { type: "string", default: "auto" },
    fighter: { type: "string", default: "zaid" },
    only: { type: "string" },
    size: { type: "string", default: "1440x900" },
    scale: { type: "string", default: "1" },
    browser: { type: "string" },
    headless: { type: "boolean", default: false },
    folder: { type: "string", default: ".output" },
    out: { type: "string" },
  },
});
const SECONDS = Number(options.seconds);
const RUNS = Number(options.runs);
const [width, height] = options.size.split("x").map(Number);
const SETTINGS_KEY = "tekken-execution-lab/settings";
const WARM_UP_MS = 2500;
const HELD = ["KeyA", "KeyS", "KeyD", "KeyI", "KeyU"];

const wait = (page, ms) => page.waitForTimeout(ms);
const tap = async (page, key, ms, after) => {
  await page.keyboard.down(key);
  await wait(page, ms);
  await page.keyboard.up(key);
  await wait(page, after);
};
const until = async (seconds, step) => {
  const end = Date.now() + seconds * 1000;
  for (let round = 0; Date.now() < end; round++) await step(round);
};
const release = async (page) => {
  for (const key of HELD) await page.keyboard.up(key);
};

const openBackdash = async (page) => {
  await tap(page, "KeyA", 60, 50);
  await page.keyboard.down("KeyA");
  await wait(page, 180);
};
const backdash = async (page) => {
  await tap(page, "KeyS", 35, 30);
  await tap(page, "KeyD", 35, 130);
};
const wavedash = async (page) => {
  await tap(page, "KeyD", 35, 25);
  await page.keyboard.down("KeyS");
  await wait(page, 30);
  await tap(page, "KeyD", 60, 0);
  await page.keyboard.up("KeyS");
  await wait(page, 60);
};
const electric = async (page) => {
  await tap(page, "KeyD", 40, 30);
  await page.keyboard.down("KeyS");
  await wait(page, 25);
  await Promise.all([page.keyboard.down("KeyD"), page.keyboard.down("KeyI")]);
  await wait(page, 50);
  await release(page);
  await wait(page, 550);
};
const openReplay = async (page, view) => {
  await openBackdash(page);
  for (let round = 0; round < 6; round++) await backdash(page);
  await tap(page, "KeyU", 50, 50);
  await release(page);
  await wait(page, 300);
  await page.keyboard.press("KeyP");
  await page.waitForSelector(".replay");
  if (!(await page.locator('[aria-label="Compare"]').count())) {
    if (view !== "character") throw new Error("not in this version");
    return page.click("text=Split view");
  }
  await page.selectOption('[aria-label="Compare"]', view);
};
/** Plays the replay again whenever it has ended. */
const playReplay = (page, seconds) =>
  until(seconds, async () => {
    const button = page.locator(".replay .play");
    if ((await button.innerText()).includes("Play")) await button.click();
    await wait(page, 250);
  });

const alone = { lab: { hasPracticeHands: false } };
const withHands = {
  lab: { hasPracticeHands: true, hasControllerList: false },
  display: { view: "both" },
};
/** `settings` before the page opens, `prepare` before the clock starts, `run` while it runs. */
const SCENES = [
  {
    name: "1 Fighter standing",
    settings: { ...alone, mode: "free" },
    run: (page, seconds) => wait(page, seconds * 1000),
  },
  {
    name: "2 Korean backdash",
    settings: alone,
    prepare: openBackdash,
    run: (page, seconds) => until(seconds, () => backdash(page)),
  },
  {
    name: "3 Wavedash",
    settings: { ...alone, techniqueId: "wavedash" },
    run: (page, seconds) => until(seconds, () => wavedash(page)),
  },
  {
    name: "4 Electrics with effects",
    settings: {
      ...alone,
      techniqueId: "ewgf",
      arena: { fighter: { effects: "enhanced" } },
    },
    run: (page, seconds) => until(seconds, () => electric(page)),
  },
  {
    name: "5 Fighter and two hands",
    settings: withHands,
    prepare: openBackdash,
    run: (page, seconds) => until(seconds, () => backdash(page)),
  },
  {
    name: "6 Fighter, leverless, hands",
    settings: {
      ...withHands,
      lab: { ...withHands.lab, shownDeviceId: "leverless-standard" },
    },
    prepare: openBackdash,
    run: (page, seconds) => until(seconds, () => backdash(page)),
  },
  {
    name: "7 Replay, two fighters",
    settings: alone,
    prepare: (page) => openReplay(page, "character"),
    run: playReplay,
  },
  {
    name: "8 Replay, two fighters, four hands",
    settings: withHands,
    prepare: (page) => openReplay(page, "both"),
    run: playReplay,
  },
  {
    name: "9 Fast scrubbing",
    settings: alone,
    prepare: (page) => openReplay(page, "character"),
    run: (page, seconds) =>
      until(seconds, async (round) => {
        await page.locator('[aria-label="Replay position"]').evaluate(
          (slider, share) => {
            slider.value = String(Number(slider.max) * share);
            slider.dispatchEvent(new Event("input", { bubbles: true }));
          },
          (Math.sin(round / 5) + 1) / 2,
        );
        await wait(page, 20);
      }),
  },
  {
    name: "10 Changing fighter and controller",
    settings: {
      ...withHands,
      lab: { ...withHands.lab, hasControllerList: true },
    },
    prepare: async (page) => {
      if (await page.locator(".panels >> text=Fighter").count())
        await page.click(".panels >> text=Fighter");
    },
    run: (page, seconds) =>
      until(seconds, async (round) => {
        const cards = page.locator(".cards button");
        const count = await cards.count();
        if (count) await cards.nth(round % count).click();
        const devices = page.locator(".list .all .item");
        await devices.nth((round * 3) % (await devices.count())).click();
        await wait(page, 350);
      }),
  },
  {
    name: "11 Long practice",
    settings: withHands,
    isLong: true,
    prepare: openBackdash,
    run: (page, seconds) => until(seconds, () => backdash(page)),
  },
  {
    name: "12 Practice, Lab and Replays in turn",
    settings: withHands,
    run: (page, seconds) =>
      until(seconds, async (round) => {
        await page.click(
          `header nav >> text=${["Controller Lab", "Replays", "Practice"][round % 3]}`,
        );
        await wait(page, 700);
      }),
  },
];

const merge = (base, more) => {
  const next = { ...base };
  for (const [key, value] of Object.entries(more ?? {}))
    next[key] =
      value && typeof value === "object" && !Array.isArray(value)
        ? merge(next[key] ?? {}, value)
        : value;
  return next;
};
const heapOf = (page) =>
  page.evaluate(() => {
    window.gc?.();
    return performance.memory?.usedJSHeapSize ?? 0;
  });

const browser = await openBrowser(options);
const server = await startNuxt(options.folder);
let renderer = "";

/** Every measurement starts with a new page, so no scene pays for the one before it. */
const measure = async (scene, quality) => {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: Number(options.scale),
    reducedMotion: "no-preference",
  });
  const settings = merge(
    {
      version: 8,
      techniqueId: "kbd",
      hasAutoFullscreen: false,
      shouldPauseOnMistake: false,
      replayRate: 0.5,
      arena: { quality, fighter: { avatar: options.fighter } },
      lab: {
        graphics: {
          quality: { low: "flat", performance: "low" }[quality] ?? quality,
        },
      },
    },
    scene.settings,
  );
  await context.addInitScript(
    ([key, value]) => {
      localStorage.getItem(key) ?? localStorage.setItem(key, value);
    },
    [SETTINGS_KEY, JSON.stringify(settings)],
  );
  await context.addInitScript(watchPage);
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  const problems = [];
  page.on("pageerror", (error) => problems.push(error.message));
  try {
    await page.goto(`${server.origin}/practice`);
    await page.waitForSelector(".stage canvas");
    await wait(page, WARM_UP_MS);
    await scene.prepare?.(page);
    await wait(page, 800);
    renderer ||= await page.evaluate(() => window.bench.renderer);
    const before = await heapOf(page);
    await page.evaluate(() => window.bench.start());
    await scene.run(page, scene.isLong ? Number(options.long) : SECONDS);
    const row = sum(await page.evaluate(() => window.bench.stop()));
    await release(page);
    return {
      ...row,
      heapGrowthMb: round(((await heapOf(page)) - before) / 1e6),
      problems,
    };
  } finally {
    await context.close();
  }
};

/** How fast this screen asks for pictures when there is nothing to draw. */
const refreshRate = async () => {
  const page = await browser.newPage();
  const gaps = await page.evaluate(
    () =>
      new Promise((done) => {
        const times = [];
        const step = (now) =>
          times.push(now) < 90
            ? requestAnimationFrame(step)
            : done(times.slice(1).map((time, index) => time - times[index]));
        requestAnimationFrame(step);
      }),
  );
  await page.close();
  return Math.round(1000 / at(sort(gaps), 0.5));
};

const COLUMNS = [
  ["Scene", "name"],
  ["FPS", "perSecond"],
  ["% ≤ 18 ms", "under18"],
  ["median", "median"],
  ["p95", "p95"],
  ["p99", "p99"],
  ["% > 33 ms", "over33"],
  ["script ms", "workMedian"],
  ["card ms", "gpuMedian"],
  ["calls", "calls"],
  ["triangles", "triangles"],
  ["long tasks", "longTasks"],
  ["heap MB", "heapMb"],
  ["growth MB", "heapGrowthMb"],
  ["3D contexts", "contexts"],
  ["", "verdict"],
];
const print = (list) => {
  const lines = [
    COLUMNS.map(([head]) => head),
    ...list.map((row) => COLUMNS.map(([, key]) => String(row[key] ?? "-"))),
  ];
  const widths = COLUMNS.map((_, index) =>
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

const wanted = options.only?.split(",").map(Number);
const refresh = await refreshRate();
const rows = [];
try {
  for (const quality of options.quality.split(",")) {
    const shown = [];
    for (const [index, scene] of SCENES.entries()) {
      if (wanted && !wanted.includes(index + 1)) continue;
      const runs = [];
      let problem = "";
      for (let run = 0; run < (scene.isLong ? 1 : RUNS); run++) {
        try {
          runs.push(await measure(scene, quality));
        } catch (error) {
          problem = String(error.message).split("\n")[0];
        }
      }
      const middle = runs.toSorted((a, b) => a.over33 - b.over33)[
        Math.floor(runs.length / 2)
      ];
      const verdict = !middle
        ? problem
        : middle.problems.length
          ? middle.problems[0]
          : middle.under18 >= 95 && middle.over33 < 1
            ? "smooth"
            : "below the goal";
      shown.push({ name: scene.name, ...middle, verdict });
      rows.push({ quality, name: scene.name, verdict, runs });
      process.stderr.write(".");
    }
    console.log(
      `\n\nPreset ${quality}, ${options.fighter}, ${options.size} at ${options.scale}, screen ${refresh} Hz, ${browser.browserType().name()} ${browser.version()}\n${cpus()[0]?.model}, ${renderer}\n`,
    );
    print(shown);
  }
  if (/swiftshader|llvmpipe|basic render|software/i.test(renderer))
    console.log(
      "\nThis is drawing in software, without a graphics card. The times say nothing about a real one.",
    );
  else
    console.log(
      "\nThe goal: at least 95% of the pictures within 18 ms and fewer than 1% later than 33.3 ms.",
    );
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
          refresh,
          size: options.size,
          scale: options.scale,
          fighter: options.fighter,
          seconds: SECONDS,
          rows,
        },
        null,
        1,
      ),
    );
    console.log(`\nAll numbers: ${options.out}`);
  }
  await browser.close();
  server.close();
}
