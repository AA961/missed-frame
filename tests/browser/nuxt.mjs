// What the move to Nuxt could have broken: addresses, one trainer, old data, offline use, reading without JavaScript.
// Usage: npm run build && npm run build:single && node tests/browser/nuxt.mjs [part ...]
// Parts: pages routes links listeners legacy exchange webgl offline update workflow
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import {
  LEGACY_ATTEMPTS,
  LEGACY_PRACTICE,
  LEGACY_SETTINGS,
  countRecords,
  writeLegacyDatabase,
} from "../fixtures/legacy.mjs";
import { launch, root, startNuxt } from "./target.mjs";

const RECORDINGS = JSON.parse(
  readFileSync(resolve(root, "tests/fixtures/legacy-recordings.json"), "utf8"),
);
const SETTINGS_KEY = "tekken-execution-lab/settings";
const QUICK = {
  version: 8,
  layout: "advanced",
  hasInputHistory: true,
  hasAutoFullscreen: false,
  display: { view: "both" },
  arena: { quality: "low" },
  lab: { graphics: { quality: "flat" } },
};
const NOISE = /GPU stall|GL Driver Message|software WebGL/;

let failures = 0;
const check = (name, isOk, detail = "") => {
  if (!isOk) failures++;
  console.log(
    `${isOk ? "ok  " : "FAIL"} ${name}${isOk || detail === "" ? "" : `: ${detail}`}`,
  );
};
const wait = (page, ms) => page.waitForTimeout(ms);
const expectSoon = async (isTrue, ms = 6000) => {
  for (const end = Date.now() + ms; Date.now() < end && !(await isTrue());)
    await new Promise((done) => setTimeout(done, 150));
};
const pathOf = (page) => new URL(page.url()).pathname;
const text = (page, selector) => page.locator(selector).first().innerText();
const menu = (page, name) => page.click(`header.nav nav >> text="${name}"`);
const stored = (page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)), SETTINGS_KEY);

const browser = await launch();
const server = process.env.APP_URL
  ? { origin: new URL(process.env.APP_URL).origin, close: () => undefined }
  : await startNuxt();
const { origin } = server;

const visit = async ({ settings = QUICK, script, ...options } = {}) => {
  const context = await browser.newContext({
    viewport: { width: 1366, height: 768 },
    ...options,
  });
  if (settings)
    await context.addInitScript(
      ([key, value]) => {
        try {
          if (!sessionStorage.getItem("was-set")) {
            sessionStorage.setItem("was-set", "1");
            localStorage.setItem(key, JSON.stringify(value));
          }
        } catch {
          /* a page without storage */
        }
      },
      [SETTINGS_KEY, settings],
    );
  if (script) await context.addInitScript(script);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.problems = [];
  page.on(
    "console",
    (message) =>
      ["error", "warning"].includes(message.type()) &&
      !NOISE.test(message.text()) &&
      page.problems.push(message.text()),
  );
  page.on("pageerror", (error) => page.problems.push(error.message));
  return page;
};
const closeWith = async (page, name) => {
  check(
    `${name}: no console errors`,
    page.problems.length === 0,
    page.problems.slice(0, 3).join(" | "),
  );
  await page.context().close();
};
const backdash = async (page, reps) => {
  const { keyboard } = page;
  await keyboard.down("KeyA");
  await wait(page, 45);
  await keyboard.up("KeyA");
  await wait(page, 45);
  await keyboard.down("KeyA");
  await wait(page, 170);
  for (let rep = 0; rep < reps; rep++) {
    await keyboard.down("KeyS");
    await wait(page, 45);
    await keyboard.up("KeyS");
    await wait(page, 25);
    await keyboard.down("KeyD");
    await wait(page, 45);
    await keyboard.up("KeyD");
    await wait(page, 130);
  }
  await keyboard.up("KeyA");
  await wait(page, 120);
};

const TRAINING = {
  "/practice": ".practice",
  "/controller-lab": ".lab",
  "/techniques": ".library",
  "/challenges": 'h1:has-text("Challenges and sessions")',
  "/replays": 'h1:has-text("Replays")',
  "/analytics": 'h1:has-text("Analytics")',
  "/settings": 'h1:has-text("Settings")',
  "/mechanics": 'h1:has-text("Mechanics and limits")',
};

const parts = {
  async pages() {
    const plain = await visit({ javaScriptEnabled: false, settings: null });
    for (const [path, words] of [
      ["/", "Start practising"],
      ["/techniques", "Korean backdash"],
      ["/techniques/korean-backdash", "Common mistakes"],
      ["/characters/kazuya", "Ways to the electric"],
      ["/mechanics", "Values in use"],
    ]) {
      await plain.goto(origin + path);
      check(
        `${path} reads without JavaScript`,
        (await text(plain, "main")).includes(words),
      );
    }
    await plain.context().close();

    const page = await visit();
    for (const path of [
      "/",
      "/techniques/korean-backdash",
      "/characters",
      "/characters/reina",
      "/mechanics",
      "/techniques",
    ]) {
      await page.goto(origin + path);
      await wait(page, 500);
    }
    await closeWith(page, "taking over the pages from the server");

    const reader = await visit();
    const loaded = [];
    reader.on("response", async (response) => {
      if (response.url().endsWith(".js"))
        loaded.push(await response.text().catch(() => ""));
    });
    // Starts at a character, because the start page has live 3D of its own. tests/browser/landing.mjs checks what that page loads.
    await reader.goto(`${origin}/characters/kazuya`);
    await reader.click('main a[href="/techniques/korean-backdash"]');
    await reader.waitForSelector(".guide");
    await wait(reader, 900);
    check(
      "reading a guide never loads the 3D engine or the trainer",
      loaded.length > 0 &&
        !loaded.some((code) => /WebGLRenderer|getGamepads/.test(code)),
      `${loaded.length} scripts`,
    );
    await reader.keyboard.press("KeyF");
    await reader.keyboard.press("Escape");
    await wait(reader, 200);
    check(
      "keys do nothing on a public page",
      pathOf(reader) === "/techniques/korean-backdash" &&
        (await reader.evaluate(() => document.fullscreenElement === null)),
    );
    await closeWith(reader, "reading");
  },

  async routes() {
    const page = await visit();
    for (const [path, selector] of Object.entries(TRAINING)) {
      await page.goto(origin + path);
      const didOpen = await page.waitForSelector(selector).then(
        () => true,
        () => false,
      );
      await page.reload();
      const didReopen = await page.waitForSelector(selector).then(
        () => true,
        () => false,
      );
      check(
        `${path} opens directly and after a reload`,
        didOpen && didReopen && pathOf(page) === path,
      );
    }
    await page.goto(`${origin}/practice`);
    await page.waitForSelector(".practice");
    await menu(page, "Settings");
    await page.waitForSelector(TRAINING["/settings"]);
    await menu(page, "Analytics");
    await page.waitForSelector(TRAINING["/analytics"]);
    await page.goBack();
    await page.waitForSelector(TRAINING["/settings"]);
    await page.goBack();
    await page.waitForSelector(".practice");
    await page.goForward();
    await page.waitForSelector(TRAINING["/settings"]);
    check(
      "Back and Forward walk through the pages",
      pathOf(page) === "/settings",
    );

    // A running practice ends on other pages, but not in the lab.
    await menu(page, "Practice");
    await page.waitForSelector(".practice");
    const before = await page.evaluate(() => history.length);
    await backdash(page, 3);
    const isRunning = async () =>
      (await text(page, ".bar .start")).includes("Stop");
    check("practice runs", await isRunning());
    check(
      "playing adds nothing to the history of the browser",
      (await page.evaluate(() => history.length)) === before,
    );
    await menu(page, "Controller Lab");
    await page.waitForSelector(".lab");
    await wait(page, 200);
    await menu(page, "Practice");
    await page.waitForSelector(".practice");
    await wait(page, 100);
    check("a visit to the lab keeps it running", await isRunning());
    check(
      "and keeps the score",
      (await text(page, ".score dd")) === "3",
      await text(page, ".score"),
    );
    await menu(page, "Settings");
    await page.waitForSelector(TRAINING["/settings"]);
    await menu(page, "Practice");
    await page.waitForSelector(".practice");
    check("any other page stops it", !(await isRunning()));
    await page.click(".brand");
    await page.waitForSelector(".start h1");
    await page.click('text="Start practising"');
    await page.waitForSelector(".practice");
    await wait(page, 150);
    await backdash(page, 2);
    check(
      "the trainer still works after the start page",
      Number(await text(page, ".score dd")) >= 2,
      await text(page, ".score"),
    );
    await page.keyboard.press("Space");

    // From a replay
    await menu(page, "Replays");
    await page.waitForSelector("main li .btn[aria-pressed]");
    await page.locator("main li button").first().click();
    await page.waitForSelector(".replay");
    check(
      "a recording opens on the practice page",
      pathOf(page) === "/practice",
    );
    await page.keyboard.press("Escape");
    await wait(page, 100);
    check(
      "and closes there",
      (await page.locator(".replay").count()) === 0 &&
        pathOf(page) === "/practice",
    );
    await menu(page, "Challenges");
    await page.locator('.list >> text="Start"').first().click();
    await page.waitForSelector(".practice");
    check(
      "a challenge opens on the practice page",
      pathOf(page) === "/practice",
    );
    await page.keyboard.press("Comma");
    await page.waitForSelector(TRAINING["/settings"]);
    await page.keyboard.press("Escape");
    await page.waitForSelector(".practice");
    check("the shortcuts for Settings and back still work", true);
    await closeWith(page, "routes");

    const lost = await visit();
    for (const path of ["/techniques/no-such-move", "/nothing-here"]) {
      await lost.goto(origin + path);
      check(
        `${path} says that there is nothing`,
        (await text(lost, "h1")).includes("nothing at this address"),
      );
    }
    await lost.click('text="Go to practice"');
    await lost.waitForSelector(".practice");
    check("and leads back to practice", pathOf(lost) === "/practice");
    await lost.context().close();
  },

  async links() {
    const mine = {
      ...QUICK,
      techniqueId: "backdash",
      side: "p1",
      speed: 0.8,
      character: "jin",
    };
    const page = await visit({ settings: mine });
    const now = () =>
      page.evaluate(() => ({
        technique: document.querySelector('[aria-label="Technique"]').value,
        character: document.querySelector('[aria-label="Character"]')?.value,
        speed: document.querySelector('[aria-label="Speed"]')?.value,
      }));
    await page.goto(
      `${origin}/practice?technique=ewgf&character=kazuya&side=p2&mode=rhythm&speed=50`,
    );
    await page.waitForSelector(".practice");
    await wait(page, 500);
    check(
      "a link sets the trainer up",
      JSON.stringify(await now()).includes('"ewgf"') &&
        (await text(page, ".bar .side")).includes("P2") &&
        Number((await now()).speed) === 0.5,
      JSON.stringify(await now()),
    );
    let saved = await stored(page);
    check(
      "and leaves the saved choices alone",
      saved.techniqueId === "backdash" &&
        saved.side === "p1" &&
        saved.speed === 0.8 &&
        saved.character === "jin",
      JSON.stringify([
        saved.techniqueId,
        saved.side,
        saved.speed,
        saved.character,
      ]),
    );
    await page.selectOption('[aria-label="Technique"]', "wavedash");
    await wait(page, 500);
    saved = await stored(page);
    check(
      "a choice made afterwards is saved",
      saved.techniqueId === "wavedash" && saved.side === "p1",
      JSON.stringify([saved.techniqueId, saved.side]),
    );
    check(
      "and leaves the address",
      !page.url().includes("technique=") && page.url().includes("side=p2"),
      page.url(),
    );
    await page.reload();
    await page.waitForSelector(".practice");
    await wait(page, 300);
    check("so a reload keeps it", (await now()).technique === "wavedash");

    await page.goto(
      `${origin}/practice?technique=%3Cscript%3E&side=p9&speed=900&mode=custom`,
    );
    await page.waitForSelector(".practice");
    await wait(page, 200);
    check(
      "nonsense in a link is ignored",
      (await now()).technique === "wavedash",
    );
    await page.goto(`${origin}/controller-lab?technique=kbd&device=leverless`);
    await page.waitForSelector(".lab");
    await wait(page, 300);
    check(
      "the lab takes a technique and a controller",
      (await now()).technique === "kbd" &&
        (await page.inputValue(".device")) === "leverless-standard",
    );

    await page.goto(`${origin}/techniques/electric-wind-god-fist`);
    await page.click('text="Start practice"');
    await page.waitForSelector(".practice");
    await wait(page, 200);
    check(
      "a guide starts its own exercise",
      (await now()).technique === "ewgf",
    );
    await page.keyboard.press("KeyD");
    await wait(page, 150);
    check(
      "and is ready for the first key",
      (await page.locator(".history li:not(.is-empty)").count()) >= 1,
    );
    await page.goBack();
    await page.waitForSelector(".guide");
    check(
      "Back returns to the guide",
      pathOf(page) === "/techniques/electric-wind-god-fist",
    );
    await closeWith(page, "links");
  },

  async listeners() {
    // Counts what is really registered, from before the first script of the app.
    const page = await visit({
      script: () => {
        // Taking off a listener that was never put on changes nothing, so each one is kept by itself.
        const listeners = { keydown: new Set(), keyup: new Set() };
        const ids = new Map();
        const idOf = (value) =>
          ids.get(value) ?? (ids.set(value, ids.size), ids.size - 1);
        const nameOf = (target, handler, options) =>
          `${idOf(target)} ${idOf(handler)} ${typeof options === "object" ? !!options?.capture : !!options}`;
        const live = (window.live = {
          get keydown() {
            return listeners.keydown.size;
          },
          get keyup() {
            return listeners.keyup.size;
          },
          intervals: new Set(),
          frames: 0,
          perFrame: 0,
          contexts: 0,
        });
        for (const target of [window, document]) {
          const { addEventListener: add, removeEventListener: remove } = target;
          target.addEventListener = function (type, ...rest) {
            listeners[type]?.add(nameOf(this, ...rest));
            return add.call(this, type, ...rest);
          };
          target.removeEventListener = function (type, ...rest) {
            listeners[type]?.delete(nameOf(this, ...rest));
            return remove.call(this, type, ...rest);
          };
        }
        const {
          setInterval: start,
          clearInterval: stop,
          requestAnimationFrame: ask,
        } = window;
        window.setInterval = (...args) => {
          const id = start(...args);
          if (args[1] === 4) live.intervals.add(id);
          return id;
        };
        window.clearInterval = (id) => {
          live.intervals.delete(id);
          stop(id);
        };
        window.requestAnimationFrame = (callback) => {
          live.frames++;
          return ask.call(window, callback);
        };
        const Audio = window.AudioContext;
        window.AudioContext = class extends Audio {
          constructor(...args) {
            super(...args);
            live.contexts++;
          }
        };
      },
    });
    await page.goto(`${origin}/practice`);
    await page.waitForSelector(".practice");
    await page.evaluate(() => {
      const pad = {
        index: 0,
        id: "Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)",
        mapping: "standard",
        connected: true,
        timestamp: 1,
        axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 17 }, () => ({
          pressed: false,
          touched: false,
          value: 0,
        })),
      };
      window.pads = [pad];
      navigator.getGamepads = () => window.pads;
      const event = new Event("gamepadconnected");
      event.gamepad = pad;
      window.dispatchEvent(event);
    });
    await page.keyboard.press("KeyA");
    await wait(page, 200);
    const count = () =>
      page.evaluate(async () => {
        const { live } = window;
        live.frames = 0;
        const start = performance.now();
        let shown = 0;
        await new Promise((done) => {
          const step = () => {
            shown++;
            if (performance.now() - start > 500) done();
            else requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        });
        return {
          keydown: live.keydown,
          keyup: live.keyup,
          polls: live.intervals.size,
          loops: Math.round(live.frames / shown) - 1,
          sounds: live.contexts,
        };
      });
    const before = JSON.stringify(await count());
    for (let round = 0; round < 20; round++) {
      await page.keyboard.press("KeyD");
      await menu(page, "Controller Lab");
      await page.waitForSelector(".lab");
      await menu(page, "Practice");
      await page.waitForSelector(".practice");
      await menu(page, "Settings");
      await page.waitForSelector(TRAINING["/settings"]);
      await menu(page, "Practice");
      await page.waitForSelector(".practice");
    }
    await wait(page, 200);
    const after = JSON.stringify(await count());
    check(
      "20 rounds through the pages leave the same listeners, polling, clock and sound",
      before === after,
      `${before} then ${after}`,
    );
    check("there is one clock", JSON.parse(after).loops === 1, after);
    check(
      "there is one poll for the controller",
      JSON.parse(after).polls === 1,
      after,
    );
    if ((await text(page, ".bar .start")).includes("Stop"))
      await page.click(".bar .start");
    await wait(page, 100);
    await page.evaluate(() => {
      window.seen = document.querySelectorAll(
        ".history li:not(.is-empty)",
      ).length;
    });
    await page.selectOption('[aria-label="Technique"]', "forwardDash");
    await wait(page, 200);
    await page.keyboard.down("KeyA");
    await wait(page, 120);
    await page.keyboard.up("KeyA");
    await wait(page, 150);
    const entries = await page.$$eval(".history li:not(.is-empty)", (list) =>
      list.map((item) => item.classList.contains("is-up")),
    );
    check(
      "one key press is one press and one release",
      entries.filter((isUp) => !isUp).length === 1 &&
        entries.filter(Boolean).length === 1,
      JSON.stringify(entries),
    );

    // Nothing stays held over a page change or when the window is left.
    await page.keyboard.down("KeyD");
    await wait(page, 60);
    await menu(page, "Settings");
    await page.waitForSelector(TRAINING["/settings"]);
    await page.keyboard.up("KeyD");
    await menu(page, "Practice");
    await page.waitForSelector(".practice");
    await wait(page, 100);
    check(
      "no key is stuck after leaving with it held",
      (await page.locator(".live .key.is-down").count()) === 0,
    );
    await page.keyboard.down("KeyD");
    await wait(page, 60);
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await wait(page, 80);
    check(
      "leaving the window lets go of everything",
      (await page.locator(".live .key.is-down").count()) === 0,
    );
    await page.keyboard.up("KeyD");
    await menu(page, "Techniques");
    await page.waitForSelector(".library");
    await page.fill('[type="search"]', "fad");
    check(
      "typing in a field is not playing",
      (await page.inputValue('[type="search"]')) === "fad" &&
        pathOf(page) === "/techniques",
    );
    await closeWith(page, "listeners");
  },

  async legacy() {
    const page = await visit({ settings: LEGACY_SETTINGS });
    // The start page does not open the database, so the old one can be put in place first.
    await page.goto(`${origin}/`);
    await page.evaluate(writeLegacyDatabase, {
      attempts: LEGACY_ATTEMPTS,
      practice: LEGACY_PRACTICE,
      recordings: RECORDINGS,
    });
    check(
      "the saved theme is there before the trainer",
      (await page.evaluate(() => document.documentElement.dataset.look)) ===
        "crimson",
    );
    await page.goto(`${origin}/analytics`);
    await page.waitForSelector(".tiles");
    check(
      "old attempts are counted",
      (await page.locator("main").innerText()) !== "",
    );
    await page.selectOption('[aria-label="Period"]', "0");
    await wait(page, 150);
    check(
      "all 120 of them",
      /90\s*of 120 attempts/.test(
        (await text(page, ".tiles")).replaceAll("\n", " "),
      ),
      await text(page, ".tiles"),
    );
    await menu(page, "Replays");
    await page.waitForSelector("main li .btn[aria-pressed]");
    check(
      "old recordings are listed",
      (await page.locator("main li").count()) === RECORDINGS.length,
    );
    await page.locator("main li button").first().click();
    await page.waitForSelector(".replay");
    await wait(page, 300);
    check(
      "and play",
      (await page.locator(".side .align .body button").count()) > 5,
    );
    await page.keyboard.press("Escape");
    await wait(page, 100);
    await menu(page, "Replays");
    await page.waitForSelector("main li .btn[aria-pressed]");
    const star = () => page.locator("main li .btn[aria-pressed]").first();
    const wasKept = (await star().getAttribute("aria-pressed")) === "true";
    await star().click();
    await wait(page, 300);
    await page.reload();
    await page.waitForSelector("main li .btn[aria-pressed]");
    await wait(page, 200);
    check(
      "marking a replay to keep lasts",
      ((await star().getAttribute("aria-pressed")) === "true") !== wasKept,
    );
    await menu(page, "Challenges");
    await page.waitForSelector(TRAINING["/challenges"]);
    check(
      "own plans are there",
      (await text(page, "main")).includes("My warm-up"),
    );
    await menu(page, "Settings");
    await page.waitForSelector(TRAINING["/settings"]);
    await page.click(".tabs >> text=Stage");
    await wait(page, 400);
    await menu(page, "Practice");
    await page.waitForSelector(".practice");
    await page.keyboard.press("KeyT");
    await wait(page, 500);
    const saved = await stored(page);
    check(
      "settings were moved to version 8 with everything else kept",
      saved.version === 8 &&
        saved.character === "jin" &&
        saved.side === "p2" &&
        saved.theme === "dojo" &&
        saved.bests["streak/kbd/p1/full"] === 23 &&
        saved.customPlans.length === 1 &&
        saved.customDrills.length === 1 &&
        saved.lab.hand.style === "dark",
      JSON.stringify(saved).slice(0, 200),
    );
    await page.reload();
    await page.waitForSelector(".practice");
    await wait(page, 300);
    const counts = await page.evaluate(countRecords);
    check(
      "nothing in the database was lost, doubled or upgraded",
      counts.version === 1 &&
        counts.attempts === 120 &&
        counts.recordings === RECORDINGS.length &&
        counts.practice === 10,
      JSON.stringify(counts),
    );
    await closeWith(page, "legacy");

    const broken = await visit({ settings: null });
    await broken.goto(`${origin}/`);
    await broken.evaluate(
      (key) => localStorage.setItem(key, '{"theme":"gold", broken'),
      SETTINGS_KEY,
    );
    await broken.goto(`${origin}/practice`);
    await broken.waitForSelector(".practice");
    check(
      "damaged settings do not stop the trainer and are put aside",
      (
        await broken.evaluate(
          (key) => localStorage.getItem(`${key}/unreadable`),
          SETTINGS_KEY,
        )
      ).includes("broken"),
    );
    await closeWith(broken, "damaged settings");

    const closed = await visit({
      settings: null,
      script: () => {
        Object.defineProperty(window, "indexedDB", {
          value: {
            open: () => {
              throw new Error("blocked");
            },
          },
        });
        Object.defineProperty(window, "localStorage", {
          get: () => {
            throw new Error("blocked");
          },
        });
      },
    });
    await closed.goto(`${origin}/practice`);
    await closed.waitForSelector(".practice");
    await backdash(closed, 3);
    await closed.keyboard.press("Space");
    await menu(closed, "Analytics");
    await closed.waitForSelector(".tiles");
    check(
      "without any storage it works from memory",
      (await text(closed, ".tiles")).includes("of 3 attempts"),
      await text(closed, ".tiles"),
    );
    await closeWith(closed, "no storage");
  },

  async exchange() {
    const from = await visit();
    await from.goto(
      pathToFileURL(resolve(root, "dist-single/index.html")).href,
    );
    await from.waitForSelector(".practice");
    await backdash(from, 5);
    await from.keyboard.press("Space");
    await wait(from, 1400);
    await menu(from, "Settings");
    await from.click(".tabs >> text=Data");
    const download = from.waitForEvent("download");
    await from.click("text=Export everything");
    const file = await (await download).path();
    const to = await visit();
    for (let round = 0; round < 2; round++) {
      await to.goto(`${origin}/settings`);
      await to.click(".tabs >> text=Data");
      const chooser = to.waitForEvent("filechooser");
      await to.click("text=Import a backup");
      await (await chooser).setFiles(file);
      await to.click("dialog >> text=Use its settings");
      await wait(to, 400);
      check(
        round
          ? "a second import adds nothing twice"
          : "a backup of the single file opens in the Nuxt app",
        (await text(to, "main")).includes(
          round ? "Imported 0 new attempts" : "Imported 5 new attempts",
        ),
        (await text(to, "main")).slice(-200),
      );
    }
    await menu(to, "Replays");
    await to.waitForSelector("main li .btn[aria-pressed]");
    check(
      "its recordings come along",
      (await to.locator("main li").count()) >= 1,
    );
    await closeWith(to, "exchange");
    await from.context().close();
  },

  async webgl() {
    const page = await visit({
      settings: {
        ...QUICK,
        arena: { quality: "medium", fighter: { avatar: "classic" } },
        lab: { graphics: { quality: "low" } },
      },
      script: () => {
        window.gl = [];
        const { getContext } = HTMLCanvasElement.prototype;
        HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
          const context = getContext.call(this, type, ...rest);
          if (/webgl/.test(type) && context && !window.gl.includes(context))
            window.gl.push(context);
          return context;
        };
      },
    });
    const alive = () =>
      page.evaluate(
        () => window.gl.filter((item) => !item.isContextLost()).length,
      );
    const colours = (selector) =>
      page.evaluate((selector) => {
        const small = Object.assign(document.createElement("canvas"), {
          width: 160,
          height: 90,
        });
        const pen = small.getContext("2d");
        pen.drawImage(document.querySelector(selector), 0, 0, 160, 90);
        const { data } = pen.getImageData(0, 0, 160, 90);
        return new Set(
          Array.from(
            { length: data.length / 4 },
            (_, index) =>
              (data[index * 4] >> 3) * 1024 +
              (data[index * 4 + 1] >> 3) * 32 +
              (data[index * 4 + 2] >> 3),
          ),
        ).size;
      }, selector);
    await page.goto(`${origin}/practice`);
    await page.waitForSelector(".hands canvas");
    await wait(page, 1800);
    check(
      "the fighter model is drawn",
      (await colours(".stage canvas")) > 60,
      String(await colours(".stage canvas")),
    );
    check(
      "the hands are drawn",
      (await colours(".hands canvas")) > 40,
      String(await colours(".hands canvas")),
    );
    check(
      "they share one WebGL context",
      (await alive()) === 1,
      String(await alive()),
    );
    for (let round = 0; round < 6; round++) {
      await menu(page, "Controller Lab");
      await page.waitForSelector(".lab canvas");
      await wait(page, 250);
      await menu(page, "Settings");
      await page.waitForSelector(TRAINING["/settings"]);
      await menu(page, "Practice");
      await page.waitForSelector(".hands canvas");
      await wait(page, 250);
    }
    await wait(page, 700);
    check(
      "there is still one after 6 rounds, and it draws",
      (await alive()) === 1 && (await colours(".stage canvas")) > 60,
      `${await alive()} contexts`,
    );
    await page.click(".brand");
    await page.waitForSelector(".start h1");
    await wait(page, 200);
    check(
      "the start page needs none for its fighters",
      (await alive()) === 0,
      String(await alive()),
    );
    await page.locator("#controllers canvas").scrollIntoViewIfNeeded();
    await wait(page, 1500);
    check(
      "and one for the hands",
      (await alive()) === 1,
      String(await alive()),
    );
    await page.click('footer a[href="/mechanics"]');
    await page.waitForFunction(
      () =>
        location.pathname === "/mechanics" && !document.querySelector(".start"),
    );
    await wait(page, 200);
    check(
      "a page without 3D holds none",
      (await alive()) === 0,
      String(await alive()),
    );
    await closeWith(page, "webgl");

    const bare = await visit({
      settings: {
        ...QUICK,
        arena: { quality: "high" },
        lab: { graphics: { quality: "auto" } },
      },
      script: () => {
        const { getContext } = HTMLCanvasElement.prototype;
        HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
          return /webgl/.test(type)
            ? null
            : getContext.call(this, type, ...rest);
        };
      },
    });
    await bare.goto(`${origin}/practice`);
    await bare.waitForSelector(".hands canvas");
    await wait(bare, 2500);
    const soft = await bare.evaluate(() => {
      const canvas = document.querySelector(".hands canvas");
      const pen = Object.assign(document.createElement("canvas"), {
        width: 80,
        height: 45,
      }).getContext("2d");
      pen.drawImage(canvas, 0, 0, 80, 45);
      const { data } = pen.getImageData(0, 0, 80, 45);
      const seen = new Set(
        Array.from(
          { length: data.length / 4 },
          (_, index) =>
            (data[index * 4] >> 3) * 1024 +
            (data[index * 4 + 1] >> 3) * 32 +
            (data[index * 4 + 2] >> 3),
        ),
      );
      return { colours: seen.size, isFlat: canvas.dataset.flat !== undefined };
    });
    check(
      "without WebGL the hands are the same see-through ones",
      !soft.isFlat && soft.colours > 60,
      `${soft.colours} colours`,
    );
    await bare.context().close();
  },

  async offline() {
    const own = await startNuxt();
    const page = await visit({
      settings: {
        ...QUICK,
        arena: { quality: "medium" },
        lab: { graphics: { quality: "low" } },
      },
    });
    await page.goto(`${own.origin}/practice`);
    await page.waitForSelector(".practice");
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(
      () => navigator.serviceWorker.controller !== null,
    );
    await backdash(page, 4);
    await page.keyboard.press("Space");
    await wait(page, 1500);
    // The server is gone, the browser's own cache is emptied, and nothing may come from anywhere else.
    own.close();
    const client = await page.context().newCDPSession(page);
    await client.send("Network.clearBrowserCache");
    await page.context().setOffline(true);
    page.problems.length = 0;
    const again = await page.context().newPage();
    again.setDefaultTimeout(8000);
    again.problems = page.problems;
    again.on("pageerror", (error) => page.problems.push(error.message));
    await page.close();
    await again.goto(`${own.origin}/practice?technique=kbd`);
    check(
      "the trainer opens without any server",
      await again.waitForSelector(".practice").then(
        () => true,
        () => false,
      ),
    );
    await backdash(again, 3);
    check(
      "practice counts",
      (await text(again, ".score dd")) === "3",
      await text(again, ".score"),
    );
    await again.keyboard.press("Space");
    const isDrawn = async (selector) => {
      await again.waitForSelector(selector);
      await wait(again, 1500);
      return again.evaluate((selector) => {
        const pen = Object.assign(document.createElement("canvas"), {
          width: 80,
          height: 45,
        }).getContext("2d");
        pen.drawImage(document.querySelector(selector), 0, 0, 80, 45);
        return new Set(pen.getImageData(0, 0, 80, 45).data).size > 40;
      }, selector);
    };
    check(
      "the 3D fighter comes from the stored copy",
      await isDrawn(".stage canvas"),
    );
    await menu(again, "Controller Lab");
    check("so do the 3D hands", await isDrawn(".lab canvas"));
    for (const [name, path] of [
      ["Techniques", "/techniques"],
      ["Challenges", "/challenges"],
      ["Analytics", "/analytics"],
      ["Settings", "/settings"],
      ["Replays", "/replays"],
    ]) {
      await menu(again, name);
      check(
        `${name} opens offline`,
        await again.waitForSelector(TRAINING[path]).then(
          () => true,
          () => false,
        ),
      );
    }
    await again.waitForSelector("main li .btn[aria-pressed]");
    await again.locator("main li button").first().click();
    check(
      "the recording made before plays offline",
      await again.waitForSelector(".replay").then(
        () => true,
        () => false,
      ),
    );
    for (const path of [
      "/controller-lab",
      "/techniques",
      "/techniques/korean-backdash",
      "/",
    ]) {
      await again.goto(own.origin + path);
      check(
        `${path} opens by its address offline`,
        (await again.locator("main").first().innerText()).length > 100,
      );
    }
    check(
      "no script failed",
      page.problems.length === 0,
      page.problems.slice(0, 3).join(" | "),
    );
    const back = await startNuxt(".output", own.port);
    await again.context().setOffline(false);
    await again.goto(`${own.origin}/analytics`);
    await again.waitForSelector(".tiles");
    check(
      "with the network back everything is still there",
      (await text(again, ".tiles")).includes("of 7 attempts"),
      await text(again, ".tiles"),
    );
    back.close();
    await again.context().close();
  },

  async update() {
    if (!existsSync(resolve(root, ".output")))
      throw new Error('Run "npm run build" first');
    const folder = mkdtempSync(join(tmpdir(), "execution-lab-"));
    cpSync(resolve(root, ".output"), folder, { recursive: true });
    const first = await startNuxt(folder);
    const page = await visit();
    await page.goto(`${first.origin}/practice`);
    await page.waitForSelector(".practice");
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(
      () => navigator.serviceWorker.controller !== null,
    );
    await page.evaluate(() => caches.open("someone-else"));
    const names = () => page.evaluate(() => caches.keys());
    const [old] = (await names()).filter((name) =>
      name.startsWith("execution-lab-"),
    );
    // The same port with a newer build.
    first.close();
    const worker = join(folder, "public/sw.js");
    const newer = "execution-lab-newer-build0";
    writeFileSync(worker, readFileSync(worker, "utf8").replace(old, newer));
    // The server knows its files by the marks written at build time, so a new file needs a new mark too.
    const bundle = join(folder, "server/chunks/nitro/nitro.mjs");
    const code = readFileSync(bundle, "utf8");
    const marked = code.replace(
      /("\/sw\.js": \{\s+"type": "[^"]+",\s+"etag": "\\"[^"\\]+)/,
      "$1-newer",
    );
    if (marked === code || old.length !== newer.length)
      throw new Error("The copy was not turned into a newer build");
    writeFileSync(bundle, marked);
    const second = await startNuxt(folder, first.port);
    await backdash(page, 2);
    await page.evaluate(async () => {
      await (await navigator.serviceWorker.getRegistration()).update();
    });
    let isWaiting = false;
    for (let turn = 0; turn < 80 && !isWaiting; turn++) {
      await wait(page, 100);
      isWaiting = await page.evaluate(
        async () => !!(await navigator.serviceWorker.getRegistration()).waiting,
      );
    }
    check("the new version is stored", isWaiting);
    check(
      "a new version waits while someone practises",
      (await page.locator(".update").count()) === 0 &&
        (await names()).includes(old),
    );
    await page.keyboard.press("Space");
    await page.waitForSelector(".update");
    check("it is offered after practice", true);
    await Promise.all([
      page.waitForEvent("load"),
      page.click('.update >> text="Update now"'),
    ]);
    await page.waitForSelector(".practice");
    await wait(page, 300);
    const left = await names();
    check(
      "the old copy is removed, and nothing that belongs to others",
      !left.includes(old) &&
        left.includes(newer) &&
        left.includes("someone-else"),
      left.join(", "),
    );
    second.close();
    await page.context().close();
    rmSync(folder, { recursive: true, force: true });
  },

  /** One whole visit: from the start page to a guide, practice, a mistake, its replay, the lab, a challenge, the numbers, and then without a network. */
  async workflow() {
    const page = await visit({
      settings: {
        ...QUICK,
        arena: { quality: "medium" },
        lab: { graphics: { quality: "medium" } },
      },
    });
    const colours = () =>
      page.evaluate(() => {
        const small = document.createElement("canvas");
        small.width = 160;
        small.height = 90;
        const ctx = small.getContext("2d");
        ctx.drawImage(
          document.querySelector(".lab .stage canvas"),
          0,
          0,
          160,
          90,
        );
        const { data } = ctx.getImageData(0, 0, 160, 90);
        return new Set(
          Array.from(
            { length: data.length / 4 },
            (_, index) =>
              (data[index * 4] >> 3) * 1024 +
              (data[index * 4 + 1] >> 3) * 32 +
              (data[index * 4 + 2] >> 3),
          ),
        ).size;
      });
    const picture = () =>
      page.evaluate(() =>
        document.querySelector(".lab .stage canvas").toDataURL(),
      );
    await page.goto(`${origin}/`);
    await page.click('footer a[href="/techniques/korean-backdash"]');
    await page.waitForSelector(".guide");
    await page.click('text="Start practice"');
    await page.waitForSelector(".practice");
    await page.selectOption('[aria-label="Character"]', "jin");
    check(
      "workflow: a guide leads to its exercise, for another character",
      (await page.inputValue('[aria-label="Technique"]')) === "kbd" &&
        (await page.inputValue('[aria-label="Character"]')) === "jin",
    );
    await menu(page, "Settings");
    await page.click('[aria-label^="Change Right Punch"]');
    await page.keyboard.press("KeyL");
    await wait(page, 80);
    await menu(page, "Practice");
    await page.waitForSelector(".practice");
    await wait(page, 100);
    await page.selectOption('[aria-label="Technique"]', "syncDrill");
    await wait(page, 80);
    check(
      "workflow: a new key shows up on the practice page",
      (await text(page, ".live")).includes("L"),
    );
    await page.selectOption('[aria-label="Technique"]', "kbd");
    await wait(page, 80);
    await page.click(".bar .side");
    await wait(page, 60);
    check("workflow: side P2", (await text(page, ".bar .side")).includes("P2"));
    // On the right side back is D and forward is A.
    const press = async (code, isDown, ms) => {
      await page.keyboard[isDown ? "down" : "up"](code);
      await wait(page, ms);
    };
    const open = async () => {
      await press("KeyD", true, 45);
      await press("KeyD", false, 45);
      await press("KeyD", true, 170);
    };
    const round = async () => {
      await press("KeyS", true, 45);
      await press("KeyS", false, 25);
      await press("KeyA", true, 45);
      await press("KeyA", false, 130);
    };
    check(
      "workflow: timing checks are off",
      (await text(page, ".bar .timing")).includes("off"),
    );
    await open();
    await round();
    await round();
    await round();
    await press("KeyD", false, 700);
    check(
      "workflow: three cancels count on P2",
      Number(await text(page, ".score dd")) === 3,
      await text(page, ".score"),
    );
    await page.keyboard.press("KeyT");
    await wait(page, 60);
    check(
      "workflow: timing checks are on",
      !(await text(page, ".bar .timing")).includes("off"),
    );
    await open();
    await press("KeyS", true, 60);
    await press("KeyA", true, 60);
    await press("KeyS", false, 45);
    await press("KeyA", false, 60);
    await press("KeyD", false, 700);
    await page.keyboard.press("KeyP");
    await page.waitForSelector(".replay");
    await page.keyboard.press("Space");
    await page.click('button[title="Next mistake"]');
    await wait(page, 80);
    check(
      "workflow: the replay explains the mistake",
      (await text(page, ".coach")).includes("before releasing S"),
      await text(page, ".coach"),
    );
    await page.selectOption(".replay select", "0.25");
    await page.keyboard.press("Home");
    const position = async () =>
      Number(await page.inputValue(".replay .scrub input"));
    await page.keyboard.press("Space");
    const [from, start] = await Promise.all([
      position(),
      page.evaluate(() => performance.now()),
    ]);
    await wait(page, 700);
    const [to, end] = await Promise.all([
      position(),
      page.evaluate(() => performance.now()),
    ]);
    check(
      "workflow: a quarter of the speed is a quarter",
      Math.abs((to - from) / (end - start) - 0.25) < 0.06,
      `${((to - from) / (end - start)).toFixed(3)}`,
    );
    check(
      "workflow: my input stands next to the correct one",
      (await page.locator(".compare section").count()) === 2 &&
        (await page
          .locator(".align .is-extra, .align .is-order, .align .is-timing")
          .count()) >= 1,
    );
    await page.keyboard.press("Escape");

    await menu(page, "Controller Lab");
    await page.waitForSelector(".lab");
    await expectSoon(
      async () =>
        (await page.locator(".lab .stage canvas[data-flat]").count()) === 0 &&
        (await colours()) > 60,
    );
    check(
      "workflow: the hands are drawn in 3D",
      (await page.locator(".lab .stage canvas[data-flat]").count()) === 0 &&
        (await colours()) > 60,
      `${await colours()} colours`,
    );
    const moving = await picture();
    await wait(page, 500);
    check("workflow: and they move", (await picture()) !== moving);
    await page.click('.playback [aria-label="Pause"]');
    await wait(page, 500);
    const still = await picture();
    const box = await page.locator(".lab .stage canvas").first().boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 160, box.y + box.height / 2, {
      steps: 4,
    });
    await page.mouse.up();
    await wait(page, 700);
    const turned = await picture();
    check("workflow: dragging turns the camera", turned !== still);
    await page.selectOption(".device", "ps-dual");
    await wait(page, 700);
    check(
      "workflow: another controller has its own picture",
      (await picture()) !== turned && (await colours()) > 60,
    );
    await menu(page, "Settings");
    await page.click(".tabs >> text=Stage");
    await wait(page, 100);
    await menu(page, "Practice");
    await page.waitForSelector(".practice");

    await page.selectOption('[aria-label="Mode"]', "challenge");
    if (!(await text(page, ".bar .timing")).includes("off"))
      await page.keyboard.press("KeyT");
    await open();
    for (let index = 0; index < 5; index++) await round();
    await press("KeyD", false, 500);
    check(
      "workflow: a challenge can be won",
      (await text(page, ".status")).includes("Done"),
      await text(page, ".status"),
    );
    if ((await text(page, ".bar .start")).includes("Stop"))
      await page.click(".bar .start");
    await wait(page, 1200);
    await menu(page, "Analytics");
    await page.waitForSelector(".tiles");
    await wait(page, 200);
    const tiles = await text(page, ".tiles");
    const attempts = Number(tiles.match(/of (\d+) attempts/)?.[1]);
    check(
      "workflow: the numbers have every attempt",
      attempts >= 9,
      tiles.replaceAll("\n", " "),
    );
    await page.reload();
    await page.waitForSelector(".tiles");
    await wait(page, 400);
    check(
      "workflow: and keep them after a reload",
      (await text(page, ".tiles")) === tiles,
      await text(page, ".tiles"),
    );
    await page.waitForFunction(
      () => navigator.serviceWorker.controller !== null,
    );
    await page.context().setOffline(true);
    await page.reload();
    await page.waitForSelector(".tiles");
    await wait(page, 400);
    check(
      "workflow: the same without a network",
      (await text(page, ".tiles")) === tiles,
    );
    await page.goto(`${origin}/practice`);
    await page.waitForSelector(".practice .key");
    await wait(page, 200);
    const saved = await stored(page);
    check(
      "workflow: character, side and key are kept",
      saved.character === "jin" &&
        saved.side === "p2" &&
        JSON.stringify(saved.profiles).includes("KeyL"),
      JSON.stringify([saved.character, saved.side]),
    );
    await closeWith(page, "workflow");
  },
};

const wanted = process.argv.slice(2);
for (const [name, run] of Object.entries(parts)) {
  if (wanted.length && !wanted.includes(name)) continue;
  try {
    await run();
  } catch (error) {
    check(
      `${name} ran to the end`,
      false,
      String(error.stack)
        .split("\n")
        .filter((line) => !line.includes("node_modules"))
        .slice(0, 5)
        .join(" "),
    );
  }
}
await browser.close();
server.close();
console.log(failures ? `${failures} failed` : "All browser checks passed");
process.exit(failures ? 1 : 0);
