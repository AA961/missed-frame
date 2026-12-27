// The start page: what it says without JavaScript, its controls, the own attempt, and what happens when the hands cannot be 3D.
// Usage: npm run build && node tests/browser/landing.mjs [part ...]
// Parts: words lazy strip turn mistake lab still leave fallback widths
import { launch, startNuxt } from "./target.mjs";

const SETTINGS_KEY = "tekken-execution-lab/settings";
const PAGE_KEY = "tekken-execution-lab/start-page";
const QUICK = { quality: "performance" };
const NOISE = /GPU stall|GL Driver Message|software WebGL/;

let failures = 0;
const check = (name, isOk, detail = "") => {
  if (!isOk) failures++;
  console.log(
    `${isOk ? "ok  " : "FAIL"} ${name}${isOk || detail === "" ? "" : `: ${detail}`}`,
  );
};
const wait = (page, ms) => page.waitForTimeout(ms);
const soon = async (isTrue, ms = 8000) => {
  for (const end = Date.now() + ms; Date.now() < end;) {
    if (await isTrue()) return true;
    await new Promise((done) => setTimeout(done, 100));
  }
  return false;
};
const flat = async (page, selector) =>
  (await page.locator(selector).first().innerText()).replaceAll(/\s+/g, " ");
const count = (page, selector) => page.locator(selector).count();
const show = (page, selector) =>
  page.locator(selector).first().scrollIntoViewIfNeeded();

const browser = await launch();
const server = process.env.APP_URL
  ? { origin: new URL(process.env.APP_URL).origin, close: () => undefined }
  : await startNuxt();
const { origin } = server;

const visit = async ({ saved = QUICK, settings, script, ...options } = {}) => {
  const context = await browser.newContext({
    viewport: { width: 1366, height: 860 },
    reducedMotion: "reduce",
    ...options,
  });
  await context.addInitScript(
    (entries) => {
      for (const [key, value] of entries)
        if (value)
          localStorage.getItem(key) ??
            localStorage.setItem(key, JSON.stringify(value));
    },
    [
      [PAGE_KEY, saved],
      [SETTINGS_KEY, settings],
    ],
  );
  if (script) await context.addInitScript(script);
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.problems = [];
  page.on(
    "console",
    (message) =>
      ["error", "warning"].includes(message.type()) &&
      !NOISE.test(message.text()) &&
      page.problems.push(message.text()),
  );
  page.on("pageerror", (error) => page.problems.push(error.message));
  await page.goto(`${origin}/`);
  if (options.javaScriptEnabled !== false)
    await page.waitForFunction(
      () => document.querySelector("#__nuxt")?.__vue_app__ !== undefined,
    );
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
/** The picture as text, to see that it changed or stayed. */
const picture = (page, selector) =>
  page
    .locator(selector)
    .first()
    .evaluate((canvas) => {
      const small = document.createElement("canvas");
      small.width = 48;
      small.height = 32;
      small.getContext("2d").drawImage(canvas, 0, 0, 48, 32);
      return small.toDataURL();
    });

/** The drawing of the two fighters as text. */
const drawing = (page) =>
  page.locator(".hero .hall").evaluate((item) => item.innerHTML);

/** An electric with every press at an exact time. `late` is how long after down-forward the punch comes. */
const electric = (page, { late = 0, keys = ["KeyD", "KeyS", "KeyI"] } = {}) =>
  page.evaluate(
    async ([[fwd, down, punch], delay]) => {
      const send = (type, ...codes) =>
        codes.forEach((code) =>
          document.body.dispatchEvent(
            new KeyboardEvent(type, {
              code,
              key: code,
              bubbles: true,
              cancelable: true,
            }),
          ),
        );
      const pause = (ms) => new Promise((done) => setTimeout(done, ms));
      send("keydown", fwd);
      await pause(60);
      send("keyup", fwd);
      await pause(60);
      send("keydown", down);
      await pause(60);
      if (delay) {
        send("keydown", fwd);
        await pause(delay);
        send("keydown", punch);
      } else send("keydown", fwd, punch);
      await pause(80);
      send("keyup", fwd, down, punch);
    },
    [keys, late],
  );
/** How often the page asks for a picture within a second. */
const pictures = (page) =>
  page.evaluate(async () => {
    window.asked = 0;
    await new Promise((done) => setTimeout(done, 1000));
    return window.asked;
  });
const COUNT_PICTURES = () => {
  const ask = window.requestAnimationFrame;
  window.asked = 0;
  window.requestAnimationFrame = (callback) => {
    window.asked++;
    return ask.call(window, callback);
  };
};

const parts = {
  async words() {
    const plain = await visit({ javaScriptEnabled: false });
    check(
      "one heading",
      (await count(plain, "h1")) === 1 &&
        (await flat(plain, "h1")).toLowerCase() === "see the frame you missed.",
      await flat(plain, "h1"),
    );
    const words = (await flat(plain, "main")).toLowerCase();
    for (const part of [
      "korean backdash",
      "wavedash",
      "electric wind god fist",
      "33.3 ms late",
      "watch your fingers",
      "first clean, then fast",
      "offline after setup",
      "before you start",
    ])
      check(`says “${part}” without JavaScript`, words.includes(part));
    const html = await (await fetch(`${origin}/`)).text();
    check(
      "every answer of the FAQ is in the HTML",
      /60 Hz simulation/.test(html) &&
        /P2 side/.test(html) &&
        /Bandai Namco/.test(html),
    );
    const data = [
      ...html.matchAll(
        /<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs,
      ),
    ].map((match) => JSON.parse(match[1]));
    check("structured data can be read", data.length > 0);
    check(
      "and claims no ratings",
      !/aggregateRating|review/i.test(JSON.stringify(data)),
    );
    const links = await plain
      .locator('main a[href^="/"]')
      .evaluateAll((items) => [
        ...new Set(items.map((item) => item.getAttribute("href"))),
      ]);
    check(
      "links to the guides are real links",
      links.filter((link) => link.startsWith("/techniques/")).length >= 4,
      links.join(" "),
    );
    const dead = [];
    for (const link of links)
      if (!(await fetch(origin + link)).ok) dead.push(link);
    check("and none of them is dead", dead.length === 0, dead.join(" "));
    check(
      "every picture has words",
      (await plain.locator("img:not([alt])").count()) === 0,
    );
    check(
      "the disclaimer is there",
      (await flat(plain, "footer")).includes("No affiliation"),
    );
    await plain.click('.hero >> text="Start practising"');
    await plain.waitForURL(/practice/);
    check(
      "the way to practice works without JavaScript",
      plain.url().includes("/practice"),
      plain.url(),
    );
    await plain.context().close();
  },

  async lazy() {
    const html = await (await fetch(`${origin}/`)).text();
    const early = [
      ...new Set(
        [...html.matchAll(/(?:href|src)="(\/[^"]+\.js)"/g)].map(
          (match) => match[1],
        ),
      ),
    ];
    const codes = await Promise.all(
      early.map(async (path) => [
        path,
        await (await fetch(origin + path)).text(),
      ]),
    );
    const heavy = codes
      .filter(([, code]) => /WebGLRenderer/.test(code))
      .map(([path]) => path);
    check(
      "the first scripts have no 3D engine",
      codes.length > 0 && heavy.length === 0,
      heavy.join(),
    );
    const plain = await visit({ javaScriptEnabled: false });
    check(
      "both fighters are in the page before any script runs",
      (await plain.locator(".hero .hall g[stroke-linecap]").count()) === 2 &&
        /Zaid and Sora/.test(
          await plain.locator(".hero .hall").getAttribute("aria-label"),
        ),
    );
    await plain.context().close();
    const page = await visit();
    await page.click('.hero >> text="Start practising"');
    await page.waitForSelector(".practice");
    check(
      "practice opens with the technique",
      page.url().includes("technique=korean-backdash") &&
        (await page.locator('[aria-label="Technique"]').inputValue()) === "kbd",
      page.url(),
    );
    await page.context().close();
  },

  async strip() {
    const settings = {
      version: 2,
      techniqueId: "kbd",
      side: "p1",
      speed: 0.8,
      theme: "crimson",
    };
    const page = await visit({ settings });
    const link = () =>
      page.locator(".hero .actions a").first().getAttribute("href");
    const label = () => page.locator(".hero .hall").getAttribute("aria-label");
    check(
      "starts on the Korean backdash",
      (await link()).startsWith("/practice?technique=korean-backdash"),
      await link(),
    );
    await page.click("main > .bar .names >> text=/^Wavedash$/i");
    check(
      "another technique goes to the link",
      (await link()).includes("technique=wavedash"),
      await link(),
    );
    check(
      "and is marked",
      (
        await page
          .locator('main > .bar .names a[aria-pressed="true"]')
          .innerText()
      ).toLowerCase() === "wavedash",
    );
    const names = async () =>
      (
        await page.locator("main > .bar .caps .cap .sr-only").allTextContents()
      ).join();
    const turns = async () =>
      (
        await page
          .locator("main > .bar .caps svg")
          .evaluateAll((items) => items.map((item) => item.style.transform))
      ).join();
    const [moves, before] = [await names(), await turns()];
    await page.locator("main > .bar .sides label").nth(1).click();
    check("P2 turns the arrows", (await turns()) !== before, before);
    check("and keeps the names of the moves", (await names()) === moves);
    check(
      "and goes to the link",
      (await link()).includes("side=p2"),
      await link(),
    );
    const still = await drawing(page);
    await page.click("main > .bar .round");
    await wait(page, 1600);
    check(
      "play shows the technique",
      (await drawing(page)) !== still && (await label()).includes("Wavedash"),
      await label(),
    );
    check(
      "the caps carry the notation of the game",
      (await page.locator("main > .bar .caps small").allInnerTexts()).join() ===
        "f,N,d,d/f,f,N",
      (await page.locator("main > .bar .caps small").allInnerTexts()).join(),
    );
    await page.click("main > .bar .round");
    const paused = await drawing(page);
    await wait(page, 300);
    check("and pauses on a frame", (await drawing(page)) === paused);
    await page.click(".hero .names >> text=Sora");
    check(
      "the other fighter comes",
      await soon(async () => (await label()).startsWith("Sora")),
    );
    check(
      "a fighter is only a look: inputs and link stay",
      (await names()) === moves &&
        (await link()).includes("technique=wavedash"),
    );
    const kept = await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key)),
      SETTINGS_KEY,
    );
    check(
      "nothing here changes the settings of the trainer",
      JSON.stringify(kept) === JSON.stringify(settings),
      JSON.stringify(kept),
    );
    await page.click('[aria-label="Picture quality"]');
    await page.click('text="30 pictures a second"');
    await page.click('#picture-menu >> text="Quality"');
    await page.reload();
    const look = await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key)),
      PAGE_KEY,
    );
    check(
      "the look of the page is kept",
      look.quality === "quality" &&
        look.isLowPower === true &&
        look.cast === "sora",
      JSON.stringify(look),
    );
    await page.click('.hero >> text="Start practising"');
    await page.waitForSelector(".practice");
    await wait(page, 300);
    await closeWith(page, "strip");
  },

  async turn() {
    const page = await visit();
    await show(page, ".turn");
    await electric(page);
    check(
      "keys do nothing before the click",
      (await flat(page, ".turn")).includes("Use the sample keys below"),
    );
    await page.click('text="Enable keyboard"');
    await electric(page);
    check(
      "an electric is recognised",
      await soon(async () => (await count(page, ".verdict.is-ok")) === 1),
      await flat(page, ".turn"),
    );
    await electric(page, { late: 50 });
    check(
      "a late punch is named",
      (await soon(async () => /late/i.test(await flat(page, ".verdict")))) &&
        (await count(page, ".verdict.is-ok")) === 0,
      await flat(page, ".verdict"),
    );
    const before = await flat(page, ".turn .num");
    await page.evaluate(() =>
      document
        .querySelector(".turn")
        .append(
          Object.assign(document.createElement("input"), { id: "field" }),
        ),
    );
    await page.focus("#field");
    await page.keyboard.type("dsdi");
    check(
      "typing in a field is typing",
      (await page.inputValue("#field")) === "dsdi" &&
        (await flat(page, ".turn .num")) === before,
    );
    await page.keyboard.press("Escape");
    check(
      "Escape stops it",
      await soon(async () => (await count(page, 'text="Go again"')) === 1),
    );
    await page.evaluate(() => document.activeElement?.blur());
    await electric(page);
    await wait(page, 200);
    check(
      "and then the keys are free again",
      (await count(page, ".turn.is-on")) === 0,
    );
    await page.click('text="Go again"');
    await page.evaluate(() => {
      document.body.dispatchEvent(
        new KeyboardEvent("keydown", { code: "KeyS", bubbles: true }),
      );
      window.dispatchEvent(new Event("blur"));
    });
    check(
      "losing the window stops it and lets go of every key",
      (await soon(async () => (await count(page, ".turn.is-on")) === 0)) &&
        (await count(page, ".turn .cap.is-active")) === 0 &&
        (await flat(page, ".turn")).includes("lost the keyboard"),
    );
    const left = await page.evaluate(async () => ({
      keys: Object.keys(localStorage),
      bases: (await indexedDB.databases()).map((item) => item.name),
    }));
    check(
      "nothing is written to the history",
      left.bases.length === 0 &&
        left.keys.every((key) => key === "tekken-execution-lab/start-page"),
      JSON.stringify(left),
    );
    await closeWith(page, "turn");

    const own = await visit({
      settings: { version: 2, profileId: "arrows", side: "p2" },
    });
    await show(own, ".turn");
    // Without a graphics card the hands below take a moment to start, and keys pressed meanwhile come late.
    await wait(own, 2500);
    const caps = await flat(own, ".turn .caps");
    check(
      "the saved keys are shown",
      caps.includes("S") && !caps.includes("I"),
      caps,
    );
    check(
      "also in the note under the frames",
      /keyboard it is S/.test(await flat(own, "#how-it-works .legend")),
      await flat(own, "#how-it-works .legend"),
    );
    await own.click('text="Enable keyboard"');
    await electric(own, { keys: ["ArrowLeft", "ArrowDown", "KeyS"] });
    check(
      "and they work, on the saved side",
      await soon(async () => (await count(own, ".verdict.is-ok")) === 1),
      await flat(own, ".turn"),
    );
    await closeWith(own, "own keys");

    const phone = await visit({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    await show(phone, ".turn");
    await phone.tap('text="Show me the steps"');
    check(
      "a phone gets the steps instead",
      await soon(async () => (await count(phone, ".turn .cap.is-active")) > 0),
    );
    await closeWith(phone, "phone");
  },

  async mistake() {
    const page = await visit();
    await page.click('.hero >> text="Replay the mistake"');
    check(
      "“Replay the mistake” goes to the frame of the late punch",
      (await soon(
        async () =>
          (await page.locator("#how-it-works .panel").boundingBox()).y < 700,
      )) &&
        (await page.locator("#how-it-works th.is-now").innerText()) === "14",
      await flat(page, "#how-it-works thead"),
    );
    await page.click('#how-it-works [aria-label="Frame back"]');
    check(
      "and the frames can be stepped",
      (await page.locator("#how-it-works th.is-now").innerText()) === "13",
    );
    await closeWith(page, "mistake");
  },

  async lab() {
    const page = await visit();
    await page.click("main > .bar .names >> text=/^Electric/i");
    await show(page, "#controllers canvas");
    await wait(page, 1500);
    const seen = new Set();
    for (const name of ["Keyboard", "Gamepad", "Stick", "Leverless"]) {
      await page.click(`#controllers .tabs >> text="${name}"`);
      await wait(page, 900);
      seen.add(await picture(page, "#controllers canvas"));
      const words = await flat(page, "#controllers .steps");
      check(
        `${name}: the steps name the finger`,
        /\((left|right) (index|middle|ring|thumb|little|pinky)/i.test(words),
        words,
      );
    }
    check(
      "four controllers, four pictures",
      seen.size === 4,
      String(seen.size),
    );
    await page.locator("#controllers .steps button").last().click();
    check(
      "a step can be picked",
      (await count(page, "#controllers .steps [aria-current]")) === 1 &&
        /strike 2/i.test(await flat(page, "#controllers .legend")),
      await flat(page, "#controllers .legend"),
    );
    check(
      "it is called a guide",
      (await flat(page, "#controllers .note")).includes("do not track yours"),
    );
    await page.selectOption("#controllers .views select", "player");
    await wait(page, 600);
    check(
      "another camera",
      !seen.has(await picture(page, "#controllers canvas")),
    );
    await closeWith(page, "lab");
  },

  async still() {
    const page = await visit({ script: COUNT_PICTURES });
    await wait(page, 1500);
    const idle = await pictures(page);
    check(
      "with less motion nothing runs while nobody touches the page",
      idle <= 2,
      `${idle} pictures`,
    );
    await page.click('.hero [aria-label="Pause all movement on this page"]');
    await show(page, "#controllers canvas");
    await wait(page, 1500);
    const busy = await pictures(page);
    check("the button lets the hands move", busy > 5, `${busy} pictures`);
    await page.click('.hero [aria-label="Pause all movement on this page"]');
    await wait(page, 700);
    const again = await pictures(page);
    check("and stops it", again <= 2, `${again} pictures`);
    await closeWith(page, "still");
  },

  async leave() {
    const page = await visit({
      reducedMotion: "no-preference",
      script: () => {
        const held = new Set();
        window.contexts = () =>
          [...held].filter((context) => !context.isContextLost()).length;
        const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
          const context = get.call(this, kind, ...rest);
          if (/webgl/.test(kind) && context) held.add(context);
          return context;
        };
        const names = (window.keys = new Set());
        const ids = new Map();
        const idOf = (value) =>
          ids.get(value) ?? (ids.set(value, ids.size), ids.size - 1);
        for (const target of [window, document]) {
          const { addEventListener: add, removeEventListener: remove } = target;
          target.addEventListener = function (type, ...rest) {
            if (/^(key|blur|visibility)/.test(type))
              names.add(`${idOf(this)} ${type} ${idOf(rest[0])}`);
            return add.call(this, type, ...rest);
          };
          target.removeEventListener = function (type, ...rest) {
            names.delete(`${idOf(this)} ${type} ${idOf(rest[0])}`);
            return remove.call(this, type, ...rest);
          };
        }
        const ask = window.requestAnimationFrame;
        window.asked = 0;
        window.requestAnimationFrame = (callback) => {
          window.asked++;
          return ask.call(window, callback);
        };
      },
    });
    const round = async () => {
      await show(page, ".turn");
      await page.click('text="Enable keyboard"');
      const contexts = await page.evaluate(() => window.contexts());
      await page.evaluate(() =>
        document.querySelector('footer a[href="/mechanics"]').click(),
      );
      await page.waitForFunction(
        () =>
          !document.querySelector(".hero") &&
          location.pathname === "/mechanics",
      );
      await wait(page, 500);
      const asked = await pictures(page);
      const found = await page.evaluate(() => ({
        keys: window.keys.size,
        left: window.contexts(),
      }));
      await page.goBack();
      await page.waitForSelector(".hero");
      return { asked, contexts, ...found };
    };
    const first = await round();
    let last = first;
    for (let time = 0; time < 3; time++) last = await round();
    const detail = JSON.stringify([first, last]);
    check(
      "a page that was left draws nothing",
      first.asked <= 2 && last.asked <= 2,
      detail,
    );
    check("and leaves no listener for keys", last.keys === first.keys, detail);
    check(
      "one 3D context at most serves the page, and it is given back",
      last.contexts <= 1 && last.left === 0,
      detail,
    );
    await page.click('.hero >> text="Start practising"');
    await page.waitForSelector(".practice");
    await page.keyboard.press("KeyD");
    await wait(page, 200);
    check(
      "the trainer works after that",
      (await flat(page, ".bar .start")).includes("Stop"),
    );
    await closeWith(page, "leave");
  },

  async fallback() {
    const page = await visit({
      script: () => {
        const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
          return /webgl/.test(kind) ? null : get.call(this, kind, ...rest);
        };
      },
    });
    await wait(page, 1500);
    await show(page, "#controllers canvas");
    await wait(page, 700);
    const colours = await page
      .locator("#controllers canvas")
      .evaluate((canvas) => {
        const { data } = canvas
          .getContext("2d")
          .getImageData(0, 0, canvas.width, canvas.height);
        const seen = new Set();
        for (let index = 0; index < data.length; index += 16)
          seen.add(
            `${data[index] >> 4},${data[index + 1] >> 4},${data[index + 2] >> 4}`,
          );
        return seen.size;
      });
    const isFlat = await page
      .locator("#controllers canvas")
      .evaluate((canvas) => canvas.dataset.flat !== undefined);
    check(
      "the see-through hands are there without WebGL",
      !isFlat && colours > 60,
      `${colours} colours`,
    );
    page.problems = page.problems.filter((item) => !/WebGL/.test(item));
    await closeWith(page, "fallback");
  },

  async widths() {
    const page = await visit();
    for (const width of [320, 390, 412, 768, 1024, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await wait(page, 250);
      const found = await page.evaluate(() => {
        const isShown = (item) =>
          item.checkVisibility() &&
          !item.closest(".sr-only, .art, .backdrop, .bar .names, #menu");
        const nameOf = (item) =>
          `${item.tagName}.${item.className} ${item.textContent.trim().slice(0, 20)}`;
        const wide = [
          ...document.querySelectorAll("main *, header *, footer *"),
        ].filter((item) => {
          const box = item.getBoundingClientRect();
          return (
            isShown(item) &&
            box.width > 1 &&
            (box.right > innerWidth + 1 || box.left < -1)
          );
        });
        const small = [
          ...document.querySelectorAll(
            "main button, main a, main select, header a, header button",
          ),
        ].filter((item) => {
          const box = item.getBoundingClientRect();
          return (
            isShown(item) &&
            box.height > 0 &&
            box.height < 24 &&
            getComputedStyle(item).display !== "inline"
          );
        });
        const controls = [
          ...document.querySelectorAll(
            "main button, main a, main select, main label",
          ),
        ]
          .filter(
            (item) =>
              isShown(item) &&
              getComputedStyle(item).display !== "inline" &&
              item.getBoundingClientRect().width > 1,
          )
          .map((item) => ({ item, box: item.getBoundingClientRect() }));
        const crossed = [];
        for (const [index, { item, box }] of controls.entries()) {
          for (const { item: other, box: next } of controls.slice(index + 1)) {
            const across =
              Math.min(box.right, next.right) - Math.max(box.left, next.left);
            const down =
              Math.min(box.bottom, next.bottom) - Math.max(box.top, next.top);
            if (
              across > 1 &&
              down > 1 &&
              !item.contains(other) &&
              !other.contains(item)
            )
              crossed.push(
                `${item.ariaLabel ?? nameOf(item)} / ${other.ariaLabel ?? nameOf(other)}`,
              );
          }
        }
        return {
          crossed: crossed.slice(0, 4),
          scroll: document.documentElement.scrollWidth,
          wide: wide.slice(0, 4).map(nameOf),
          small: small.slice(0, 4).map(nameOf),
        };
      });
      check(
        `${width} px: nothing is cut off`,
        found.scroll <= width && found.wide.length === 0,
        JSON.stringify(found),
      );
      check(
        `${width} px: no control lies on another`,
        found.crossed.length === 0,
        JSON.stringify(found.crossed),
      );
      check(
        `${width} px: every control is at least 24 px tall`,
        found.small.length === 0,
        JSON.stringify(found.small),
      );
    }
    await closeWith(page, "widths");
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
console.log(
  failures ? `${failures} failed` : "All checks of the start page passed",
);
process.exit(failures ? 1 : 0);
