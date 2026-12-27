// Drives the built app with real key presses.
// Usage: npm run build:single && npm run test:browser:single [part ...]
//        npm run build && npm run test:browser:nuxt [part ...]
// APP_URL tests an address that is already running, such as `nuxt dev`. Give the address of the Practice page.
// Parts: practice replay bindings electric modes library data screen desktop tablet offline speed lab labhands labkeep labpad labown labsizes labspeed start controllers thumb fighter arena views presets simple words swap hands3d
import { launch, openTarget } from "./target.mjs";

const isNuxt = process.argv.includes("--nuxt");
const target = await openTarget(isNuxt ? "nuxt" : "single");
const { address } = target;

let failures = 0;
const check = (name, isOk, detail = "") => {
  if (!isOk) failures++;
  console.log(
    `${isOk ? "ok  " : "FAIL"} ${name}${isOk || detail === "" ? "" : `: ${detail}`}`,
  );
};
const browser = await launch();
const DRIVER_NOTES = /GPU stall|GL Driver Message|software WebGL/;
/** Every control on the page and the input history, with the quick drawing, because these tests run without a graphics card. The part `simple` looks at the normal start. */
const QUICK = {
  version: 8,
  layout: "advanced",
  hasInputHistory: true,
  display: { view: "both" },
  arena: { quality: "low" },
  lab: { graphics: { quality: "flat" } },
};
/** `start` are the stored settings. `null` is someone who opens the app for the first time. */
const open = async (size = { width: 1366, height: 768 }, start = QUICK) => {
  const context = await browser.newContext({
    viewport: size,
    acceptDownloads: true,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.problems = [];
  page.on(
    "console",
    (message) =>
      ["error", "warning"].includes(message.type()) &&
      !DRIVER_NOTES.test(message.text()) &&
      page.problems.push(message.text()),
  );
  page.on("pageerror", (error) => page.problems.push(error.message));
  if (start) {
    // From a quiet page beside the app, so that nothing but the app touches the storage after this. A script at every start sometimes lost it on a reload.
    await page.goto(
      isNuxt
        ? new URL("/icons/192.png", address).href
        : new URL("../package.json", address).href,
    );
    await page.evaluate(
      (start) =>
        localStorage.setItem(
          "tekken-execution-lab/settings",
          JSON.stringify(start),
        ),
      start,
    );
  }
  await page.goto(address);
  await page.waitForSelector(".practice");
  return page;
};
/** Opens the Controller Lab with the given settings. "flat" is the quick drawing without 3D. */
const openLab = async ({ quality = "flat", mode = "watch" } = {}, size) => {
  const page = await open(size, {
    version: 8,
    layout: "advanced",
    techniqueId: "kbd",
    isTimed: false,
    hasAutoFullscreen: false,
    display: { view: "both" },
    arena: { quality: "low" },
    lab: { mode, graphics: { quality } },
  });
  await page.click("nav >> text=Controller Lab");
  await page.waitForSelector(".lab canvas");
  await page.waitForTimeout(quality === "flat" ? 250 : 1500);
  return page;
};
/** Reloads and goes back to Practice. The served app stays on the page it was on, the single file always starts there. */
const reopen = async (page) => {
  const path = new URL(page.url()).pathname;
  await page.reload();
  if (isNuxt && path !== "/practice") {
    await page.waitForSelector("header.nav select");
    check(
      "a reload stays on the same page",
      new URL(page.url()).pathname === path,
      page.url(),
    );
    await page.click(".app > header nav >> text=Practice");
  }
  await page.waitForSelector(".practice");
};
const canvasData = (page, how) =>
  page.evaluate((how) => {
    const canvas = document.querySelector(".stage canvas, .lab canvas");
    const small = document.createElement("canvas");
    Object.assign(small, { width: 160, height: 90 });
    small.getContext("2d").drawImage(canvas, 0, 0, 160, 90);
    if (how === "picture") return small.toDataURL();
    const { data } = small.getContext("2d").getImageData(0, 0, 160, 90);
    return new Set(
      Array.from(
        { length: data.length / 4 },
        (_, index) =>
          (data[index * 4] >> 3) * 1024 +
          (data[index * 4 + 1] >> 3) * 32 +
          (data[index * 4 + 2] >> 3),
      ),
    ).size;
  }, how);
/** How many different colours the picture has. An empty one has very few. */
const colours = (page) => canvasData(page, "colours");
const picture = (page) => canvasData(page, "picture");
/** A controller that only exists in this test. */
const plug = (page, { id, mapping, axes, buttons }) =>
  page.evaluate(
    ({ id, mapping, axes, buttons }) => {
      const pad = {
        index: 0,
        id,
        mapping,
        connected: true,
        timestamp: performance.now(),
        axes,
        buttons: Array.from({ length: buttons }, () => ({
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
    },
    { id, mapping, axes, buttons },
  );
const setPad = (page, index, value) =>
  page.evaluate(
    ([index, value]) => {
      window.pads[0].buttons[index] = {
        pressed: value > 0.5,
        touched: value > 0,
        value,
      };
      window.pads[0].timestamp = performance.now();
    },
    [index, value],
  );
const wait = (page, ms) => page.waitForTimeout(ms);
const down = async (page, code, ms = 45) => {
  await page.keyboard.down(code);
  await wait(page, ms);
};
const up = async (page, code, ms = 45) => {
  await page.keyboard.up(code);
  await wait(page, ms);
};
const backdash = async (
  page,
  reps,
  { back = "KeyA", forward = "KeyD", crouch = "KeyS" } = {},
) => {
  await down(page, back);
  await up(page, back);
  await down(page, back, 170);
  for (let rep = 0; rep < reps; rep++) {
    await down(page, crouch);
    await up(page, crouch, 25);
    await down(page, forward);
    await up(page, forward, 130);
  }
};
/** The method that lets go of back in every round. */
const releaseBackdash = async (page, reps) => {
  await down(page, "KeyA");
  await up(page, "KeyA");
  await down(page, "KeyA", 170);
  for (let rep = 0; rep < reps; rep++) {
    await down(page, "KeyS");
    await up(page, "KeyS", 45);
    await up(page, "KeyA", 45);
    await down(page, "KeyA", 170);
  }
};
const text = (page, selector) => page.locator(selector).first().innerText();
const streak = async (page) => Number(await text(page, ".score dd"));
const closeWith = async (page, name) => {
  check(
    `${name}: no console errors`,
    page.problems.length === 0,
    page.problems.slice(0, 3).join(" | "),
  );
  await page.context().close();
};

const checkSizes = async (sizes) => {
  for (const [width, height] of sizes) {
    const page = await open({ width, height });
    const isDesktop = width >= 1280;
    const wide = async (name) => {
      const over = await page.evaluate(() =>
        Math.max(
          document.documentElement.scrollWidth - innerWidth,
          ...[...document.querySelectorAll(".view")].map(
            (item) => item.scrollWidth - item.clientWidth,
          ),
        ),
      );
      check(
        `${width}x${height} ${name}: nothing sticks out sideways`,
        over <= 1,
        `${over}px`,
      );
    };
    // Phones choose the layout in Settings, so only the default one is looked at here.
    const canPickLayout = await page.isVisible('[aria-label="Layout"]');
    if (!canPickLayout) await wide("advanced");
    for (const layout of canPickLayout ? ["advanced", "focus"] : []) {
      await page.selectOption('[aria-label="Layout"]', layout);
      await wait(page, 120);
      await wide(layout);
      if (isDesktop) {
        const hidden = await page.evaluate(() => {
          const parts = [
            ".stage",
            ".lane",
            ".deck",
            ...(document.querySelector(".is-focus") ? [] : [".bar", ".coach"]),
          ];
          const view = document.querySelector(".view");
          return [
            ...parts.filter((part) => {
              const box = document.querySelector(part)?.getBoundingClientRect();
              return (
                !box ||
                box.bottom > innerHeight + 1 ||
                (box.height < 60 && part !== ".bar")
              );
            }),
            ...(view.scrollHeight > view.clientHeight + 1 ? ["scrolls"] : []),
          ];
        });
        check(
          `${width}x${height} ${layout}: everything needed is on screen`,
          hidden.length === 0,
          hidden.join(", "),
        );
        const clipped = await page.evaluate(
          () =>
            [...document.querySelectorAll(".deck .key, .bar .btn")].filter(
              (item) =>
                item.getBoundingClientRect().bottom > innerHeight ||
                item.scrollWidth > item.clientWidth + 2,
            ).length,
        );
        check(
          `${width}x${height} ${layout}: no key is cut off`,
          clipped === 0,
          `${clipped}`,
        );
      }
    }
    if (canPickLayout) await page.click("text=Leave focus");
    for (const name of [
      "Techniques",
      "Challenges",
      "Replays",
      "Analytics",
      "Settings",
    ]) {
      await page.click(`nav >> text=${name}`);
      await wait(page, 80);
      await wide(name);
    }
    await closeWith(page, `${width}x${height}`);
  }
};

const parts = {
  async practice() {
    const page = await open();
    await backdash(page, 5);
    check(
      "five backdash cancels on P1 count",
      (await streak(page)) === 5,
      await text(page, ".score"),
    );
    check(
      "the keys panel shows back held",
      (await page.locator(".live .key.is-down").count()) === 1,
    );
    await up(page, "KeyA", 120);
    check(
      "letting go at rest ends the chain without a mistake",
      (await text(page, ".coach h3")).includes("Chain ended"),
      await text(page, ".coach h3"),
    );
    await down(page, "KeyS");
    await up(page, "KeyS");
    check(
      "down first is explained",
      (await text(page, ".coach")).includes("starts with A"),
      await text(page, ".coach"),
    );
    await backdash(page, 1);
    await down(page, "KeyS", 70);
    await down(page, "KeyD", 90);
    check(
      "an overlap is a mistake with its reason",
      (await text(page, ".coach")).includes("before releasing S"),
      await text(page, ".coach"),
    );
    check(
      "the fix keeps back held",
      (await text(page, ".coach h3")) === "Let go of S and D. Keep A held",
      await text(page, ".coach h3"),
    );
    check(
      "the wrong key is marked in the history",
      (await page.locator(".history .is-wrong").count()) >= 1,
    );
    await up(page, "KeyS");
    await up(page, "KeyD", 200);
    const before = await streak(page);
    await down(page, "KeyS");
    await up(page, "KeyS", 25);
    await down(page, "KeyD");
    await up(page, "KeyD", 120);
    check(
      "the chain goes on after an overlap while back is held",
      (await streak(page)) === before + 1,
      String(await streak(page)),
    );
    await up(page, "KeyA", 100);

    await page.keyboard.press("Tab");
    await wait(page, 100);
    check(
      "Tab switches to P2",
      (await text(page, ".bar .side")).includes("P2"),
    );
    await backdash(page, 4, { back: "KeyD", forward: "KeyA" });
    check(
      "four mirrored cancels on P2 count",
      (await streak(page)) === 4,
      await text(page, ".score"),
    );
    await up(page, "KeyD", 100);
    await page.evaluate(() => {
      for (let index = 0; index < 30; index++)
        window.dispatchEvent(
          new KeyboardEvent("keydown", {
            code: "KeyD",
            repeat: true,
            bubbles: true,
          }),
        );
    });
    check(
      "key repeat adds no presses",
      (await page.locator(".live .key.is-down").count()) === 0,
    );
    await down(page, "KeyD");
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await wait(page, 80);
    check(
      "losing focus lets every key go",
      (await page.locator(".live .key.is-down").count()) === 0,
    );
    await up(page, "KeyD");

    await page.keyboard.press("Space");
    await wait(page, 100);
    check("Space stops", (await text(page, ".bar .start")).includes("Start"));
    await page.keyboard.press("KeyT");
    await wait(page, 80);
    check(
      "T turns timing checks on",
      (await text(page, ".bar .timing")).includes("on"),
    );
    await page.selectOption('[aria-label="Technique"]', "forwardDash");
    await page.keyboard.press("KeyT");
    await page.keyboard.press("KeyG");
    await wait(page, 80);
    check(
      "G hides the guide",
      (await page.locator(".hud .strip").count()) === 0,
    );
    await page.keyboard.press("KeyG");
    // A list picked with the mouse must not swallow the next key.
    await page.click('[aria-label="Mode"]');
    await page.keyboard.press("Escape");
    await page.locator('[aria-label="Technique"]').focus();
    await page.evaluate(() =>
      document
        .querySelector('[aria-label="Technique"]')
        .dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })),
    );
    await down(page, "KeyA");
    await up(page, "KeyA");
    await down(page, "KeyA");
    await up(page, "KeyA", 200);
    check(
      "move keys work right after picking from a list",
      (await streak(page)) === 1,
      await text(page, ".hud"),
    );
    await closeWith(page, "practice");
  },

  async replay() {
    const page = await open();
    await backdash(page, 2);
    await down(page, "KeyS", 60);
    await down(page, "KeyD", 60);
    await up(page, "KeyS");
    await up(page, "KeyD", 60);
    await up(page, "KeyA", 600);
    const counted = await page.evaluate(() =>
      JSON.stringify(
        [...document.querySelectorAll(".score dd")].map(
          (item) => item.textContent,
        ),
      ),
    );
    await page.keyboard.press("KeyP");
    await wait(page, 200);
    check(
      "P opens the last attempt",
      (await page.locator(".replay").count()) === 1,
    );
    check(
      "it starts at 10%",
      (await page.inputValue(".replay select")) === "0.1",
    );
    const position = async () =>
      Number(await page.inputValue(".replay .scrub input"));
    const first = await position();
    await wait(page, 1000);
    const second = await position();
    check(
      "10% speed really is a tenth",
      Math.abs(second - first - 100) < 30,
      `${second - first} ms in one second`,
    );
    await page.keyboard.press("Space");
    await page.keyboard.press("Home");
    await wait(page, 60);
    check("Home goes to the start", (await position()) === 0);
    await page.keyboard.press("ArrowRight");
    await wait(page, 60);
    const afterOne = await text(page, ".coach h3");
    check(
      "the right arrow steps one input",
      afterOne.includes("Input 2 of"),
      afterOne,
    );
    await page.keyboard.press("ArrowLeft");
    await wait(page, 60);
    check(
      "the left arrow steps back",
      (await text(page, ".coach h3")).includes("Input 1 of"),
      await text(page, ".coach h3"),
    );
    const frameBefore = await text(page, ".grid .head .is-now");
    await page.keyboard.press("Shift+ArrowRight");
    await wait(page, 60);
    check(
      "Shift and right arrow steps one frame",
      Number(await text(page, ".grid .head .is-now")) ===
        Number(frameBefore) + 1,
    );
    await page.click('button[title="Next mistake"]');
    await wait(page, 60);
    check(
      "next mistake lands on the mistake and explains it",
      (await text(page, ".coach")).includes("before releasing S"),
      await text(page, ".coach"),
    );
    check(
      "both panels are shown side by side",
      (await page.locator(".compare section").count()) === 2,
    );
    check(
      "the wrong key is red on my side",
      (await page
        .locator(".compare section")
        .first()
        .locator(".key.is-wrong")
        .count()) >= 1,
    );
    check(
      "the table marks what did not belong",
      (await page
        .locator(".align .is-extra, .align .is-order, .align .is-timing")
        .count()) >= 1,
    );
    await page.selectOption('[aria-label="Compare"]', "character");
    await wait(page, 200);
    check(
      "comparing fighters shows two stages",
      (await page.locator(".stage canvas").count()) === 2,
    );
    await page.click("text=By time");
    await page.click("text=Loop start");
    await page.keyboard.press("End");
    await page.click("text=Loop end");
    await page.selectOption(".replay select", "1");
    await page.keyboard.press("Home");
    await page.keyboard.press("Space");
    await wait(page, 1900);
    check(
      "auto pause stops on the mistake",
      (await text(page, ".replay .play")).includes("Play"),
      await text(page, ".replay .play"),
    );
    const download = page.waitForEvent("download");
    await page.click(".replay >> text=Export");
    const saved = await (await download).path();
    await page.click(".replay >> text=Save");
    await page.keyboard.press("Escape");
    await wait(page, 100);
    const after = await page.evaluate(() =>
      JSON.stringify(
        [...document.querySelectorAll(".score dd")].map(
          (item) => item.textContent,
        ),
      ),
    );
    check(
      "watching a replay changes no numbers",
      counted === after,
      `${counted} ${after}`,
    );
    await page.click("nav >> text=Replays");
    await page.waitForSelector("main li .btn[aria-pressed]");
    check(
      "the replay list has the attempt",
      (await page.locator("main li").count()) === 1,
    );
    const chooser = page.waitForEvent("filechooser");
    await page.click("main >> text=Import");
    await (await chooser).setFiles(saved);
    await page.waitForSelector(".replay");
    check(
      "an exported replay opens again",
      (await text(page, ".replay h3")).includes("Korean backdash"),
    );
    await closeWith(page, "replay");
  },

  async bindings() {
    const page = await open();
    await page.click("nav >> text=Settings");
    await page.click('[aria-label^="Change Right Punch"]');
    await page.keyboard.press("KeyL");
    await wait(page, 60);
    check(
      "a new key is taken",
      (await text(page, '[aria-label^="Change Right Punch"]')) === "L",
    );
    await page.click('[aria-label^="Change Left Punch"]');
    await page.keyboard.press("KeyL");
    await wait(page, 100);
    check(
      "a taken key asks first",
      (await text(page, "dialog h2")).includes("L is already"),
      await text(page, "dialog"),
    );
    await page.click('dialog button:has-text("Swap")');
    await wait(page, 60);
    check(
      "swap trades the two keys",
      (await text(page, '[aria-label^="Change Left Punch"]')) === "L" &&
        (await text(page, '[aria-label^="Change Right Punch"]')) === "U",
    );
    await page.click('[aria-label^="Change Left Punch"]');
    await page.keyboard.press("KeyU");
    await page.click("dialog >> text=Cancel");
    await wait(page, 60);
    check(
      "cancel keeps everything",
      (await text(page, '[aria-label^="Change Left Punch"]')) === "L",
    );
    await page.click('[aria-label="Add a key for Down"]');
    await page.keyboard.press("ArrowDown");
    await wait(page, 60);
    await page.click('[aria-label="Add a key for 1+2"]');
    await page.keyboard.press("KeyO");
    await wait(page, 60);
    check(
      "an action can have two keys",
      (await page.locator('[aria-label^="Change Down"]').count()) === 2,
    );
    await wait(page, 400);
    await reopen(page);
    await page.selectOption('[aria-label="Technique"]', "syncDrill");
    await wait(page, 100);
    check(
      "the practice page shows the new key",
      (await text(page, ".live")).includes("U"),
      await text(page, ".live"),
    );
    await page.keyboard.down("ArrowDown");
    await wait(page, 250);
    await page.keyboard.down("KeyD");
    await page.keyboard.down("KeyU");
    await wait(page, 100);
    check(
      "changed keys work after a restart",
      (await streak(page)) === 1,
      await text(page, ".hud"),
    );
    for (const code of ["KeyU", "KeyD", "ArrowDown"])
      await page.keyboard.up(code);
    await page.keyboard.press("Space");
    await page.click("nav >> text=Settings");
    await page.click("text=Test my keyboard");
    await page.keyboard.down("KeyA");
    await page.keyboard.down("KeyS");
    await wait(page, 80);
    check(
      "the key test sees keys held together",
      (await text(page, ".tester")).includes("2 held now"),
      await text(page, ".tester p"),
    );
    await page.keyboard.up("KeyA");
    await page.keyboard.up("KeyS");
    await page.click("text=Stop the test");
    await page.selectOption(".profiles select", "arrows");
    await page.click("nav >> text=Practice");
    await wait(page, 100);
    check(
      "another layout shows its own keys",
      (await text(page, ".live")).includes("→"),
    );
    await page.selectOption('[aria-label="Technique"]', "backdash");
    for (let index = 0; index < 2; index++) {
      await down(page, "ArrowLeft");
      await up(page, "ArrowLeft");
    }
    await wait(page, 150);
    check(
      "arrow keys play",
      (await streak(page)) === 1,
      await text(page, ".hud"),
    );
    await page.keyboard.press("Space");
    await page.click("nav >> text=Settings");
    await page.click("text=Restore defaults");
    await page.click("dialog >> text=Restore defaults");
    await wait(page, 60);
    await page.selectOption(".profiles select", "mine");
    await page.click("text=Restore defaults");
    await page.click("dialog >> text=Restore defaults");
    await wait(page, 60);
    check(
      "defaults can be restored",
      (await text(page, '[aria-label^="Change Right Punch"]')) === "I",
    );
    await closeWith(page, "bindings");
  },

  async electric() {
    const page = await open({ width: 1440, height: 900 });
    await page.selectOption('[aria-label="Technique"]', "ewgf");
    await page.click(".bar .timing");
    await page.click(".panels >> text=Timing");
    await page.selectOption('[aria-label="Speed"]', "1");
    await wait(page, 200);
    const seen = [];
    // Two simulated presses arrive 2 to 20 ms apart, so it takes a few tries until a pair falls into one frame.
    for (const gap of [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 34, 34, 80, 80, -40]) {
      await down(page, "KeyD", 30);
      await up(page, "KeyD", 30);
      await down(page, "KeyS", 30);
      if (gap < 0) {
        await page.keyboard.down("KeyI");
        await wait(page, -gap);
        await page.keyboard.down("KeyD");
      } else {
        await page.keyboard.down("KeyD");
        if (gap) await wait(page, gap);
        await page.keyboard.down("KeyI");
      }
      await wait(page, 80);
      const title = await text(page, ".coach h3");
      const lanes = (await page.locator(".side .lanes figcaption b").count())
        ? await text(page, ".side .lanes figcaption b")
        : "";
      seen.push({ gap, title, lanes });
      for (const code of ["KeyI", "KeyD", "KeyS"]) await page.keyboard.up(code);
      await wait(page, 700);
    }
    const words = JSON.stringify(seen);
    check(
      "presses in the same frame are called an electric",
      seen
        .slice(0, 10)
        .some(
          (item) => item.title === "Electric" && item.lanes === "Same frame",
        ),
      words,
    );
    check(
      "every electric really was one frame",
      seen.every(
        (item) =>
          (item.title === "Electric") === (item.lanes === "Same frame") ||
          item.lanes === "",
      ),
      words,
    );
    check(
      "a late punch is never an electric",
      seen.slice(10, 14).every((item) => item.title.includes("late")),
      words,
    );
    check(
      "a punch before the diagonal is refused",
      !seen[14].title.includes("Electric"),
      words,
    );
    await page.keyboard.press("Space");
    await page.selectOption('[aria-label="Technique"]', "pewgf");
    await wait(page, 150);
    const names = [];
    for (let index = 0; index < 3; index++) {
      await down(page, "KeyD", 70);
      await up(page, "KeyD", 40);
      await down(page, "KeyS", 40);
      await page.keyboard.down("KeyD");
      await page.keyboard.down("KeyI");
      await wait(page, 80);
      names.push(await text(page, ".coach h3"));
      for (const code of ["KeyI", "KeyD", "KeyS"]) await page.keyboard.up(code);
      await wait(page, 600);
    }
    check(
      "a slow motion is never a perfect electric",
      names.every((name) => name !== "Perfect Electric"),
      names.join(", "),
    );
    await page.keyboard.press("Space");
    await page.selectOption('[aria-label="Technique"]', "wavedash");
    await page.click(".bar .timing");
    await wait(page, 100);
    for (let rep = 0; rep < 3; rep++) {
      await down(page, "KeyD");
      await up(page, "KeyD", 35);
      await down(page, "KeyS", 35);
      await down(page, "KeyD", 60);
      await up(page, "KeyS", 40);
      await up(page, "KeyD", 40);
    }
    check(
      "three waves count",
      (await streak(page)) >= 2,
      await text(page, ".hud"),
    );
    await closeWith(page, "electric");
  },

  async modes() {
    const page = await open();
    for (const mode of [
      "learn",
      "rhythm",
      "precision",
      "free",
      "follow",
      "shadow",
      "challenge",
      "reaction",
      "endurance",
    ]) {
      await page.selectOption('[aria-label="Mode"]', mode);
      await wait(page, 60);
      await page.click(".bar .start");
      await wait(page, 350);
      check(
        `${mode} starts`,
        (await text(page, ".bar .start")).includes("Stop"),
      );
      await page.click(".bar .start");
      await wait(page, 40);
    }
    await page.selectOption('[aria-label="Mode"]', "challenge");
    await wait(page, 60);
    await backdash(page, 5);
    await wait(page, 150);
    check(
      "a challenge can be won",
      (await text(page, ".status")).includes("Done"),
      await text(page, ".status"),
    );
    await up(page, "KeyA");
    await page.click("nav >> text=Challenges");
    await page.waitForSelector(".won");
    check("and stays won", (await page.locator(".won").count()) === 1);
    await page
      .locator("text=2. Right order, slowly")
      .locator("xpath=ancestor::li")
      .locator("button")
      .click();
    await wait(page, 200);
    check(
      "a session starts with its first part",
      (await text(page, ".status")).includes("part 1 of 3"),
      await text(page, ".status"),
    );
    await page.click("text=Next part");
    await wait(page, 200);
    check(
      "and moves on",
      (await text(page, ".status")).includes("part 2 of 3"),
    );
    await page.click(".bar .start");
    await page.selectOption('[aria-label="Technique"]', "dashBlockReact");
    await wait(page, 60);
    await page.click(".bar .start");
    const didScore = await page
      .waitForSelector(".score", { timeout: 9000 })
      .then(
        () => true,
        () => false,
      );
    check("the training partner attacks and scores", didScore);
    await page.click(".bar .start");
    await page.selectOption('[aria-label="Technique"]', "kbd");
    await page.selectOption('[aria-label="Mode"]', "rhythm");
    await page.click(".panels >> text=Options");
    await page.click(".side >> text=Count down before I start");
    await page
      .locator(".side .toggle", { hasText: "Metronome" })
      .first()
      .click();
    await wait(page, 60);
    await page.click(".bar .start");
    await wait(page, 200);
    check(
      "the countdown shows",
      /^[123]$/.test(await text(page, ".coach h3")),
      await text(page, ".coach h3"),
    );
    await wait(page, 1900);
    await page.click(".bar .start");
    await closeWith(page, "modes");
  },

  async library() {
    const page = await open({ width: 1440, height: 900 });
    let count = 0;
    for (const character of [
      "kazuya",
      "reina",
      "devilJin",
      "jin",
      "heihachi",
      "generic",
    ]) {
      await page.selectOption('[aria-label="Character"]', character);
      const ids = await page
        .locator('[aria-label="Technique"] option')
        .evaluateAll((items) => items.map((item) => item.value));
      for (const id of ids) {
        await page.selectOption('[aria-label="Technique"]', id);
        await wait(page, 16);
        count++;
      }
    }
    check(
      `${count} technique and character pairs load`,
      count > 180 && page.problems.length === 0,
      page.problems[0],
    );
    await page.selectOption('[aria-label="Character"]', "kazuya");
    await page.click("nav >> text=Techniques");
    await page.fill("[type=search]", "df");
    await wait(page, 60);
    check(
      "search finds by notation",
      (await page.locator(".item").count()) > 3,
    );
    await page.click("text=Build your own drill");
    await page.fill(".builder input >> nth=0", "My test drill");
    await page.fill(".builder textarea", "b x");
    await wait(page, 60);
    check(
      "a broken sequence is explained",
      (await text(page, ".builder .error")).includes('"x"'),
    );
    await page.fill(".builder textarea", "b@4(1-12) n@3(1-9) f@4(1-12)");
    await page.click(".builder >> text=Add step");
    await wait(page, 60);
    check(
      "a new step fits between its neighbours",
      (await page.inputValue(".builder textarea")).startsWith("b@4(1-12) f@"),
      await page.inputValue(".builder textarea"),
    );
    await page.click(".builder >> text=Remove step");
    await page.click("text=Save drill");
    await wait(page, 100);
    await page.fill("[type=search]", "");
    await page.click(".detail >> text=Rhythm");
    await wait(page, 100);
    await down(page, "KeyA");
    await up(page, "KeyA", 30);
    await down(page, "KeyD");
    await up(page, "KeyD", 200);
    check(
      "a custom drill can be played",
      (await streak(page)) === 1,
      await text(page, ".hud"),
    );
    await closeWith(page, "library");
  },

  async data() {
    const page = await open();
    await backdash(page, 6);
    await up(page, "KeyA", 600);
    await page.keyboard.press("Space");
    await wait(page, 1400);
    await page.click("nav >> text=Analytics");
    await wait(page, 200);
    check(
      "analytics count the real reps",
      (await text(page, ".tiles")).includes("of 6 attempts"),
      await text(page, ".tiles"),
    );
    await reopen(page);
    await wait(page, 300);
    await page.click("nav >> text=Analytics");
    await wait(page, 200);
    check(
      "they are still there after a restart",
      (await text(page, ".tiles")).includes("of 6 attempts"),
    );
    await page.click("nav >> text=Settings");
    await page.click(".tabs >> text=Data");
    const download = page.waitForEvent("download");
    await page.click("text=Export everything");
    const saved = await (await download).path();
    await page.click("text=Delete all statistics");
    await page.click("dialog >> text=Delete everything");
    await wait(page, 200);
    check(
      "statistics can be deleted",
      (await text(page, "main")).includes("0 attempts"),
    );
    const chooser = page.waitForEvent("filechooser");
    await page.click("text=Import a backup");
    await (await chooser).setFiles(saved);
    await page.click("dialog >> text=Use its settings");
    await wait(page, 200);
    check(
      "and come back from a backup",
      (await text(page, "main")).includes("Imported 6 new attempts"),
      await text(page, "main"),
    );
    await page.click("text=Mechanics and limits");
    await wait(page, 60);
    check(
      "the mechanics page lists its sources",
      (await page.locator("table a").count()) > 5,
    );
    await closeWith(page, "data");
  },

  async screen() {
    const page = await open();
    const isFull = () =>
      page.evaluate(() => document.fullscreenElement !== null);
    const hasNav = async () => (await page.locator("header.nav").count()) === 1;
    const switchTo = (name) => page.click(`.ends >> text="${name}"`);
    check(
      "the page opens in a normal window",
      !(await isFull()) && (await hasNav()),
    );
    await backdash(page, 3);
    check("the first move key opens full screen", await isFull());
    check(
      "and the chain that started it counts",
      (await streak(page)) === 3,
      await text(page, ".score"),
    );
    check("the menu makes room while practising", !(await hasNav()));
    await up(page, "KeyA", 100);
    await page.keyboard.press("Space");
    await wait(page, 120);
    check(
      "stopping brings the menu back and stays full screen",
      (await hasNav()) && (await isFull()),
    );
    await page.keyboard.press("KeyF");
    await wait(page, 200);
    check("F leaves full screen", !(await isFull()));
    await page.click(".bar .start");
    await wait(page, 200);
    check("the Start button opens it again", await isFull());
    await page.evaluate(() => document.exitFullscreen());
    await wait(page, 200);
    check(
      "leaving full screen keeps practice going, with the menu",
      (await hasNav()) && (await text(page, ".bar .start")).includes("Stop"),
    );
    await page.keyboard.press("Space");

    await switchTo("Walls");
    await page.click(".panels >> text=Options");
    await page
      .locator(".side .slider", { hasText: "Length" })
      .locator("input")
      .fill("6");
    await page.click('[aria-label="Close panel"]');
    await switchTo("Infinite");
    await wait(page, 60);
    await backdash(page, 24);
    const metres = async () => parseFloat(await text(page, ".score .wide dd"));
    const far = await metres();
    check(
      "infinite has no wall",
      far > 5 &&
        !(await page.locator(".prompt, .popup").allInnerTexts())
          .join()
          .includes("Wall"),
      `${far} m`,
    );
    await up(page, "KeyA", 100);
    const counted = await streak(page);
    await switchTo("Walls");
    await wait(page, 80);
    check(
      "switching in the middle of a run keeps the score",
      (await streak(page)) === counted && counted > 20,
      `${counted}`,
    );
    let didHit = false;
    await down(page, "KeyA");
    await up(page, "KeyA");
    await down(page, "KeyA", 170);
    for (let rep = 0; rep < 40 && !didHit; rep++) {
      await down(page, "KeyS");
      await up(page, "KeyS", 25);
      await down(page, "KeyD");
      await up(page, "KeyD", 130);
      didHit = (await page.locator(".prompt, .popup").allInnerTexts())
        .join()
        .includes("Wall");
    }
    check("walls stop the run", didHit);
    await up(page, "KeyA", 100);
    await page.keyboard.press("Space");
    await page.evaluate(
      () => document.fullscreenElement && document.exitFullscreen(),
    );
    await wait(page, 150);
    await page.click(".panels >> text=Options");
    await page.click(".side >> text=Full screen when I start");
    await page.click(".bar .start");
    await wait(page, 200);
    check("it can be turned off", !(await isFull()));
    await closeWith(page, "screen");
  },

  desktop: () =>
    checkSizes([
      [1366, 768],
      [1366, 650],
      [1440, 900],
      [1920, 1080],
    ]),
  tablet: () =>
    checkSizes([
      [1024, 768],
      [820, 1180],
      [390, 844],
    ]),

  async offline() {
    // The single file needs no network at all, so only the served app has something to prove here.
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(address);
    if (isNuxt) await page.evaluate(() => navigator.serviceWorker.ready);
    await wait(page, 500);
    await context.setOffline(true);
    await page.reload();
    const didOpen = await page
      .waitForSelector(".practice", { timeout: 9000 })
      .then(
        () => true,
        () => false,
      );
    check("the installed app opens without a network", didOpen);
    check(
      "its fonts come along",
      await page.evaluate(async () => {
        await document.fonts.ready;
        return document.fonts.check('600 16px "Saira Condensed"');
      }),
    );
    await context.close();
  },

  async speed() {
    const page = await open();
    const client = await page.context().newCDPSession(page);
    await client.send("Emulation.setCPUThrottlingRate", { rate: 3 });
    await page.keyboard.press("Space");
    const times = await page.evaluate(
      () =>
        new Promise((done) => {
          const list = [];
          let last = performance.now();
          const step = (now) => {
            list.push(now - last);
            last = now;
            if (list.length < 240) requestAnimationFrame(step);
            else done(list.slice(20));
          };
          requestAnimationFrame(step);
        }),
    );
    const sorted = [...times].sort((a, b) => a - b);
    const middle = sorted[sorted.length >> 1];
    console.log(
      `     frame time at a third of this machine's speed: median ${middle.toFixed(1)} ms, slowest 5% ${sorted[Math.floor(sorted.length * 0.95)].toFixed(1)} ms`,
    );
    check(
      "frames keep coming on a slower computer",
      middle < 34,
      `${middle} ms`,
    );
    const memory = async () => {
      await client.send("HeapProfiler.collectGarbage");
      return page.evaluate(() => performance.memory.usedJSHeapSize / 1e6);
    };
    await client.send("Emulation.setCPUThrottlingRate", { rate: 1 });
    const before = await memory();
    for (let round = 0; round < 12; round++) {
      await backdash(page, 3);
      await up(page, "KeyA", 60);
    }
    const after = await memory();
    check(
      "memory stays flat over many reps",
      after - before < 25,
      `${before.toFixed(0)} to ${after.toFixed(0)} MB`,
    );
    await closeWith(page, "speed");
  },
  // The Controller Lab

  async lab() {
    const page = await openLab({ quality: "medium" });
    const player = ".playback";
    const frame = async () =>
      Number((await text(page, `${player} .count`)).match(/Frame (\d+)/)[1]);
    const pickRate = (name) =>
      page.click(`${player} [role="radio"]:text-is("${name}")`);
    const goTo = async (goal) => {
      for (let step = 0; step < 90 && (await frame()) !== goal; step++)
        await page.click(
          `${player} [aria-label="${(await frame()) < goal ? "One frame on" : "One frame back"}"]`,
        );
    };
    check(
      "the lab opens with a picture in 3D",
      (await colours(page)) > 60,
      `${await colours(page)} colours`,
    );
    await pickRate("0.1×");
    const first = await frame();
    await wait(page, 900);
    check(
      "the demonstration runs at a tenth of the speed",
      (await frame()) - first >= 2 && (await frame()) - first <= 12,
      `${(await frame()) - first} frames`,
    );
    await page.click(`${player} [aria-label="Pause"]`);
    const paused = await frame();
    await page.click(`${player} [aria-label="One frame on"]`);
    check(
      "one step is one frame",
      (await frame()) === paused + 1,
      `${paused} to ${await frame()}`,
    );
    await page.click(`${player} [aria-label="One frame back"]`);
    check("and one frame back", (await frame()) === paused);
    check(
      "the rows name finger and button",
      /Ring/.test(await text(page, ".rows")) &&
        /Middle/.test(await text(page, ".rows")) &&
        /Index/.test(await text(page, ".rows")),
      await text(page, ".rows"),
    );

    const before = await picture(page);
    const box = await page.locator(".stage canvas").first().boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 160, box.y + box.height / 2, {
      steps: 4,
    });
    await page.mouse.up();
    await wait(page, 700);
    check("dragging turns the camera", (await picture(page)) !== before);
    await page.click("text=Reset camera");
    await wait(page, 900);
    await page.click(".tools >> text=Look");
    const solid = await picture(page);
    await page.locator('.drawer input[type="range"]').first().fill("0.4");
    await wait(page, 500);
    check("hands can be made see-through", (await picture(page)) !== solid);
    await page.click('.drawer [aria-label="Close"]');

    for (const [id, word] of [
      ["ps-dual", /thumb/i],
      ["xb-standard", /thumb/i],
      ["stick-viewlix", /lever/i],
      ["leverless-standard", /finger/i],
      ["mixbox-wasd", /finger/i],
    ]) {
      await page.selectOption(".device", id);
      await wait(page, 700);
      check(`${id} shows its own hands`, (await colours(page)) > 60);
      await goTo(14);
      const said = await text(page, ".caption");
      check(
        `${id} explains the movement in its own words`,
        word.test(said) || word.test(await text(page, ".rows")),
        said,
      );
    }
    await page.selectOption(".device", "ps-dual");
    await wait(page, 300);
    check(
      "a d-pad never holds left and right together",
      /cannot hold left and right together/.test(await text(page, ".notes")),
      await text(page, ".stage"),
    );
    await page.selectOption(".device", "keyboard-tkl");

    await page.selectOption(".technique", "ewgf");
    await wait(page, 500);
    await page.click(`${player} >> text=Stop before the punch`);
    await pickRate("1×");
    await page.click(`${player} [aria-label="From the start"]`);
    if (await page.locator(`${player} [aria-label="Play"]`).count())
      await page.click(`${player} [aria-label="Play"]`);
    await page.waitForSelector(`${player} [aria-label="Play"]`);
    const stopped = await frame();
    const sync = await text(page, ".sync");
    const final = Number(sync.match(/frame (\d+)/i)?.[1]);
    check(
      "it stops right before the final input",
      stopped === final - 1,
      `stopped on ${stopped}, final ${final}, ${sync}`,
    );
    await page.click(`${player} [aria-label="One frame on"]`);
    await wait(page, 100);
    check(
      "then both hands arrive on one frame",
      /is down/.test(await text(page, ".sync")) &&
        !/No direction/.test(await text(page, ".sync")),
      await text(page, ".sync"),
    );
    await page.click('.bar [title*="Switch side"]');
    await wait(page, 300);
    check(
      "the other side works the same",
      /P2/.test(await text(page, ".bar")) && (await colours(page)) > 60,
    );
    // Several controllers in 3D at once take a few seconds to draw on a machine without a graphics card.
    for (const mode of [
      "Watch",
      "Practise",
      "Compare",
      "Learn",
      "Rhythm",
      "Controllers",
      "Set up",
    ]) {
      await page.click(`.bar nav >> text="${mode}"`, { timeout: 30000 });
      await wait(page, 450);
    }
    await closeWith(page, "lab");
  },

  async labhands() {
    const page = await openLab({ quality: "flat", mode: "practise" });
    await wait(page, 200);
    check(
      "nothing is claimed before the first try",
      /result of every try/.test(await text(page, ".strip")),
    );
    await backdash(page, 2);
    check(
      "two clean cancels count while the hands follow",
      /2\s*in a row/.test(await text(page, ".strip .score")),
      await text(page, ".strip .score"),
    );
    await down(page, "KeyS", 70);
    await down(page, "KeyD", 60);
    check(
      "an overlap names finger and key",
      /middle finger/.test(await text(page, ".strip .note")) &&
        /\bS\b/.test(await text(page, ".strip .note")),
      await text(page, ".strip .note"),
    );
    await up(page, "KeyS");
    await up(page, "KeyD", 60);
    await up(page, "KeyA", 200);
    await page.click("text=Compare my hands");
    await wait(page, 500);
    check(
      "my hands are labelled as reconstructed",
      /Hand motion reconstructed from your recorded inputs/.test(
        await text(page, ".lab"),
      ),
    );
    check(
      "two pictures stand side by side",
      (await page
        .locator(".stage canvas, .compare canvas, .side canvas")
        .count()) >= 2,
    );
    await page.click("text=Next mistake");
    await wait(page, 200);
    await page.click("text=Show correction");
    await wait(page, 300);
    check(
      "it says what went wrong and what to do",
      /middle finger/.test(await text(page, ".panel .fix")),
      await text(page, ".panel"),
    );
    await page.click("text=Let me repeat it");
    await wait(page, 100);
    const keyOf = {
      "←": ["KeyA"],
      "↓": ["KeyS"],
      "→": ["KeyD"],
      "↙": ["KeyA", "KeyS"],
      "↘": ["KeyD", "KeyS"],
    };
    const states = (await page.locator(".panel .drill li").allInnerTexts()).map(
      (name) =>
        /Nothing/.test(name)
          ? []
          : name
              .split(" + ")
              .flatMap((part) => keyOf[part.trim()] ?? [`Key${part.trim()}`]),
    );
    let held = [];
    for (const state of states) {
      for (const code of held.filter((item) => !state.includes(item)))
        await up(page, code, 60);
      for (const code of state.filter((item) => !held.includes(item)))
        await down(page, code, 60);
      held = state;
    }
    check(
      "repeating it in order is recognised",
      /That is it/.test(await text(page, ".panel")),
      await text(page, ".panel"),
    );
    for (const code of held) await up(page, code, 60);
    const stored = await page.evaluate(
      () =>
        new Promise((done) => {
          const open = indexedDB.open("tekken-execution-lab");
          open.onsuccess = () => done(open.result.objectStoreNames.length);
          open.onerror = () => done(-1);
        }),
    );
    check("recordings are kept for later", stored !== -1);
    await page.click("nav >> text=Replays");
    await wait(page, 300);
    await page.locator("text=See my hands").first().click();
    await wait(page, 400);
    check(
      "a stored attempt opens with both pairs of hands",
      /reconstructed/.test(await text(page, ".lab")),
    );
    await page.click(".app > header nav >> text=Practice");
    await wait(page, 200);
    if (await page.locator("text=Exit replay").count())
      await page.click("text=Exit replay");
    await wait(page, 500);
    await backdash(page, 2);
    check(
      "the Practice page counts the same with hands beside it",
      (await streak(page)) === 2,
      await text(page, ".score"),
    );
    await up(page, "KeyA", 60);
    await closeWith(page, "labhands");
  },

  /** Zaid, Sora and the first model, in 3D. */
  async arena() {
    const page = await open(undefined, {
      version: 8,
      layout: "advanced",
      hasAutoFullscreen: false,
      arena: { quality: "performance", graphics: { stats: "full" } },
      lab: { hasPracticeHands: false, graphics: { quality: "flat" } },
    });
    await page.addScriptTag({
      content:
        "window.frames60 = 0; const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (run) => { window.frames60++; return raf(run) }",
    });
    await wait(page, 1500);
    check(
      "Zaid is drawn",
      (await colours(page)) > 60,
      String(await colours(page)),
    );
    await backdash(page, 3);
    const before = await streak(page);
    check("the session runs", before >= 1, String(before));
    await page.click(".panels >> text=Fighter");
    const cards = page.locator(".cards button");
    for (const name of ["Sora", "Classic fighter", "Zaid", "Sora"]) {
      await cards.filter({ hasText: name }).click();
      await wait(page, 60);
    }
    await wait(page, 1500);
    check(
      "the last choice stands after quick changes",
      (await cards.filter({ hasText: "Sora" }).getAttribute("aria-checked")) ===
        "true",
    );
    check(
      "another fighter does not touch the session",
      (await streak(page)) === before &&
        (await text(page, ".bar .start")) === "Stop",
      `${await streak(page)} ${before}`,
    );
    const numbers = async () =>
      (await text(page, ".stats dl"))
        .match(/(\d+) textures, (\d+) shapes/)
        .slice(1)
        .map(Number);
    const kept = await numbers();
    for (let round = 0; round < 8; round++)
      for (const name of ["Zaid", "Classic fighter", "Sora"]) {
        await cards.filter({ hasText: name }).click();
        await wait(page, 80);
      }
    await wait(page, 1500);
    const later = await numbers();
    check(
      "changing fighters again and again keeps nothing behind",
      later.every((value, index) => value <= kept[index] + 1),
      `${kept} ${later}`,
    );
    const [calls, pictures] = await page.evaluate(
      () =>
        new Promise((done) => {
          const from = window.frames60;
          let count = 0;
          const step = () =>
            ++count < 20
              ? requestAnimationFrame(step)
              : done([window.frames60 - from, count]);
          requestAnimationFrame(step);
        }),
    );
    check(
      "there is one picture loop",
      calls <= pictures * 2 + 2,
      `${calls} for ${pictures}`,
    );
    await page.click('.side [aria-label="Close panel"]');
    for (const id of [
      "wide",
      "close",
      "angle",
      "front",
      "feet",
      "upper",
      "free",
      "side",
    ]) {
      await page.selectOption('.cameras [aria-label="Camera"]', id);
      await wait(page, 200);
    }
    check("cameras do not touch the session", (await streak(page)) === before);
    await page.keyboard.press("KeyU");
    await page.keyboard.up("KeyA");
    await wait(page, 200);
    await page.keyboard.press("KeyP");
    await page.waitForSelector(".replay");
    await page.click('button[title="Next mistake"]');
    await wait(page, 1200);
    const still = await picture(page);
    await wait(page, 900);
    check(
      "a paused replay stands completely still",
      (await picture(page)) === still,
    );
    for (let round = 0; round < 6; round++)
      await page.keyboard.press(round % 2 ? "Home" : "End");
    await page.click('button[title="From the start (Home)"]');
    await page.click('button[title="Next mistake"]');
    await wait(page, 1200);
    check(
      "the same moment looks the same after jumping around",
      (await picture(page)) === still,
    );
    await closeWith(page, "arena");
  },

  async views() {
    const page = await open(undefined, {
      version: 8,
      layout: "advanced",
      hasAutoFullscreen: false,
      arena: { quality: "low" },
      lab: { graphics: { quality: "flat" } },
    });
    await page.waitForSelector(".hands canvas");
    await backdash(page, 2);
    const before = await streak(page);
    const seen = [];
    for (const id of [
      "character",
      "corner",
      "cornerFighter",
      "analysis",
      "hands",
      "both",
    ]) {
      await page.selectOption('.bar [aria-label="Show"]', id);
      await wait(page, 200);
      seen.push(
        `${id}:${await page.locator(".stage canvas:not(.list canvas)").count()}:${await page.isVisible(".hands canvas")}`,
      );
    }
    check(
      "every view shows its parts",
      seen.join() ===
        "character:1:false,corner:2:true,cornerFighter:2:true,analysis:2:true,hands:1:true,both:2:true",
      seen.join(),
    );
    check(
      "views do not touch the session",
      (await streak(page)) === before,
      String(before),
    );
    const width = () =>
      page.evaluate(
        () =>
          document.querySelector(".stage .fighter").getBoundingClientRect()
            .width,
      );
    const from = await width();
    await page.focus(".handle");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await wait(page, 100);
    check(
      "the line between them moves with the keys",
      (await width()) > from + 40,
      `${from} ${await width()}`,
    );
    await page.keyboard.up("KeyA");
    await reopen(page);
    await page.waitForSelector(".handle");
    check("and stays there", (await width()) > from + 40);
    await page.keyboard.press("KeyA");
    await page.keyboard.press("KeyU");
    await wait(page, 300);
    await page.keyboard.press("KeyP");
    await page.waitForSelector(".replay");
    for (const [id, count] of [
      ["ghost", 2],
      ["character", 2],
      ["hands", 2],
      ["both", 4],
    ]) {
      await page.selectOption('[aria-label="Compare"]', id);
      await wait(page, 300);
      check(
        `replay as ${id} has ${count} pictures`,
        (await page.locator(".stage canvas").count()) === count,
        String(await page.locator(".stage canvas").count()),
      );
    }
    await page.click("text=Repeat the mistake");
    await wait(page, 900);
    check(
      "a mistake is played again and again",
      (await text(page, ".replay .play")).includes("Pause") &&
        (await page.isVisible("text=Stop repeating")),
    );
    await closeWith(page, "views");
  },

  // The hands in a corner, and the icon that goes through the three views.
  async swap() {
    const page = await open(undefined, {
      version: 8,
      hasAutoFullscreen: false,
      shouldPauseOnMistake: false,
      arena: { quality: "low" },
      lab: { graphics: { quality: "flat" } },
    });
    await page.waitForSelector(".hands canvas");
    const look = () =>
      page.evaluate(() => {
        const [stage, fighter, hands] = [".stage", ".fighter", ".hands"].map(
          (name) =>
            document.querySelector(name)?.getBoundingClientRect().width ?? 0,
        );
        return `${document.querySelector('.bar [aria-label="Show"]').value}:${fighter === stage ? "large" : fighter ? "small" : "none"}:${hands === stage ? "large" : hands ? "small" : "none"}`;
      });
    check(
      "Practice opens with the hands in a corner",
      (await look()) === "corner:large:small" &&
        (await page.locator('[aria-label="Technique"]').inputValue()) === "kbd",
      await look(),
    );
    await backdash(page, 2);
    const before = await streak(page);
    await page.evaluate(() =>
      [...document.querySelectorAll(".stage canvas")].forEach(
        (item) => (item.dataset.kept = "yes"),
      ),
    );
    const icon = (next) => `[aria-label="Next view: ${next}"]`;
    await page.click(`.inset ${icon("Fighter and hands")}`);
    await wait(page, 200);
    check(
      "the icon on the small picture puts the two side by side",
      (await look()) === "both:small:small",
      await look(),
    );
    check(
      "and the attempt goes on",
      (await streak(page)) === before,
      `${before} ${await streak(page)}`,
    );
    await page.click(`.stage .hands ${icon("Fighter in a corner")}`);
    await wait(page, 200);
    check(
      "the next click puts the fighter in the corner",
      (await look()) === "cornerFighter:small:large",
      await look(),
    );
    check(
      "nothing is built again for it",
      (await page.locator(".stage canvas[data-kept]").count()) === 2,
    );
    await page.click(`.inset ${icon("Hands in a corner")}`);
    await wait(page, 200);
    check(
      "and the third one is back at the start",
      (await look()) === "corner:large:small",
      await look(),
    );
    const seen = [];
    for (const next of [
      "Fighter and hands",
      "Fighter in a corner",
      "Hands in a corner",
      "Fighter and hands",
    ]) {
      await page.click(`.bar ${icon(next)}`);
      await wait(page, 100);
      seen.push((await look()).split(":")[0]);
    }
    check(
      "the same icon at the top goes around the same way",
      seen.join() === "both,cornerFighter,corner,both",
      seen.join(),
    );
    await page.keyboard.up("KeyA");
    await reopen(page);
    await page.waitForSelector(".hands canvas");
    check(
      "and the choice is kept",
      (await look()) === "both:small:small",
      await look(),
    );
    await page.selectOption('.bar [aria-label="Show"]', "character");
    await page.click(`.bar ${icon("Hands")}`);
    await wait(page, 100);
    check(
      "with only one of them on the stage it shows the other",
      (await look()) === "hands:none:large",
      await look(),
    );
    await page.selectOption('.bar [aria-label="Show"]', "analysis");
    await wait(page, 100);
    check(
      "the input analysis has no icon",
      (await page.locator(".practice .swap").count()) === 0,
    );

    // The small view may lie on the stage, but not on the two fighters.
    await page.selectOption('.bar [aria-label="Show"]', "corner");
    for (const [width, height] of [
      [1920, 1080],
      [1366, 768],
      [1100, 800],
      [820, 1180],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      await wait(page, 150);
      const found = await page.evaluate(() => {
        const [strip, inset, stage] = [".strip", ".inset", ".stage"].map(
          (name) => document.querySelector(name).getBoundingClientRect(),
        );
        return Math.min(strip.right, inset.right) -
          Math.max(strip.left, inset.left) >
          1 &&
          Math.min(strip.bottom, inset.bottom) -
            Math.max(strip.top, inset.top) >
            1
          ? "the steps lie on the small view"
          : inset.bottom > stage.bottom + 1 || inset.right > stage.right + 1
            ? "the small view leaves the stage"
            : "";
      });
      check(
        `${width}x${height}: the small view has its own place`,
        found === "",
        found,
      );
    }
    await closeWith(page, "swap");
  },

  // The see-through 3D hands never give way to the flat drawing by themselves, also not without a graphics card.
  async hands3d() {
    const start = {
      version: 8,
      hasAutoFullscreen: false,
      isTimed: false,
      shouldPauseOnMistake: false,
      arena: { quality: "low" },
      lab: { graphics: { quality: "auto" } },
    };
    const page = await open({ width: 1100, height: 700 }, start);
    // Counts contexts and can take them away. The first request after the reload is refused.
    await page.addInitScript(() => {
      const { getContext } = HTMLCanvasElement.prototype;
      window.gl = [];
      window.refused = 0;
      window.isCardAway = false;
      HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
        if (!/webgl/.test(type)) return getContext.call(this, type, ...rest);
        if (window.isCardAway || !window.refused) {
          window.refused++;
          return null;
        }
        const context = getContext.call(this, type, ...rest);
        if (context && !window.gl.includes(context)) window.gl.push(context);
        return context;
      };
    });
    await page.reload();
    await page.waitForSelector(".hands canvas");
    const isFlat = () =>
      page.evaluate(
        () =>
          document.querySelector(".hands canvas").dataset.flat !== undefined,
      );
    const seen = () =>
      page.evaluate(() => {
        const small = document.createElement("canvas");
        Object.assign(small, { width: 120, height: 68 });
        const context = small.getContext("2d", { willReadFrequently: true });
        context.drawImage(
          document.querySelector(".hands canvas"),
          0,
          0,
          120,
          68,
        );
        const { data } = context.getImageData(0, 0, 120, 68);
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
    const until = async (is, ms = 6000) => {
      for (let left = ms; left > 0 && !(await is()); left -= 100)
        await wait(page, 100);
      return is();
    };
    const flash = () =>
      page.evaluate(() => {
        window.flashed = false;
        const look = () => {
          window.flashed ||=
            document.querySelector(".hands canvas").dataset.flat !== undefined;
          requestAnimationFrame(look);
        };
        look();
      });
    await flash();
    check(
      "a refused start is tried again",
      (await until(async () => (await seen()) > 60)) &&
        !(await isFlat()) &&
        (await page.evaluate(() => window.refused)) > 0,
      `${await seen()} colours`,
    );
    const usual = await seen();

    const lose = (isBack) =>
      page.evaluate((isBack) => {
        const lost = window.gl.at(-1).getExtension("WEBGL_lose_context");
        lost.loseContext();
        if (isBack) setTimeout(() => lost.restoreContext(), 300);
      }, isBack);
    for (const [name, isBack] of [
      ["gives back", true],
      ["keeps", false],
    ]) {
      const contexts = await page.evaluate(() => window.gl.length);
      await lose(isBack);
      await wait(page, 150);
      check(
        `a graphics card the browser takes and ${name}: the picture stays`,
        !(await isFlat()) && (await seen()) > usual * 0.6,
        `${await seen()} of ${usual} colours`,
      );
      await wait(page, 2500);
      check(
        `a graphics card the browser takes and ${name}: the 3D hands go on`,
        !(await isFlat()) &&
          (await seen()) > usual * 0.6 &&
          (await page.evaluate(() => window.gl.length)) ===
            contexts + (isBack ? 0 : 1),
        `${await seen()} of ${usual} colours`,
      );
    }
    await page.evaluate(() => (window.isCardAway = true));
    await lose(false);
    const tried = await page.evaluate(() => window.refused);
    await until(
      async () => (await page.evaluate(() => window.refused)) > tried,
    );
    await wait(page, 1500);
    check(
      "without any graphics card the see-through hands go on",
      !(await isFlat()) && (await seen()) > usual * 0.6,
      `${await seen()} of ${usual} colours`,
    );
    const contexts = await page.evaluate(() => window.gl.length);
    await page.evaluate(() => (window.isCardAway = false));
    check(
      "and use one again as soon as it is there",
      (await until(
        async () => (await page.evaluate(() => window.gl.length)) > contexts,
        9000,
      )) && (await seen()) > usual * 0.6,
      `${await seen()} of ${usual} colours`,
    );
    check(
      "the flat hands never flashed up",
      !(await page.evaluate(() => window.flashed)),
    );

    // The top row of keys, where no hand ever is.
    const keys = () =>
      page.evaluate(() => {
        const canvas = document.querySelector(".hands canvas");
        const copy = Object.assign(document.createElement("canvas"), {
          width: 200,
          height: 24,
        }).getContext("2d", { willReadFrequently: true });
        copy.drawImage(
          canvas,
          canvas.width * 0.3,
          0,
          canvas.width * 0.4,
          canvas.height * 0.16,
          0,
          0,
          200,
          24,
        );
        const { data } = copy.getImageData(0, 0, 200, 24);
        return Array.from(data.filter((_, index) => index % 4 < 3));
      });
    const change = async (from) => {
      const now = await keys();
      return (
        now.reduce(
          (sum, value, index) => sum + Math.abs(value - from[index]),
          0,
        ) / now.length
      );
    };
    await wait(page, 800);
    const straight = await keys();
    const box = await page.locator(".hands canvas").boundingBox();
    const drag = async () => {
      await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.7);
      await page.mouse.down();
      await page.mouse.move(
        box.x + box.width / 2 + 70,
        box.y + box.height * 0.7 + 10,
        { steps: 5 },
      );
      await page.mouse.up();
      await page.mouse.wheel(0, 300);
      await wait(page, 700);
    };
    await drag();
    check(
      "a drag over the small view does not turn the hands",
      (await change(straight)) < 1.5,
      (await change(straight)).toFixed(2),
    );
    page.problems = page.problems.filter(
      (item) => !/WebGL|Context Lost/i.test(item),
    );
    await closeWith(page, "hands3d");
  },

  async simple() {
    const page = await open(undefined, {
      version: 8,
      hasAutoFullscreen: false,
      arena: { quality: "low" },
      lab: { graphics: { quality: "flat" } },
    });
    const notes = (selector) =>
      page.locator(`${selector} .notation`).allInnerTexts();
    check(
      "one row of keys, only those the technique needs",
      (await page.locator(".live .key").count()) === 3 &&
        (await notes(".live")).join() === "b,d,f" &&
        (await page.locator(".compare").count()) === 0,
      (await notes(".live")).join(),
    );
    const shown = await page
      .locator(".bar")
      .evaluate((bar) =>
        [...bar.querySelectorAll('select, button, [role="radiogroup"]')]
          .filter((item) => item.checkVisibility())
          .map(
            (item) => item.getAttribute("aria-label") ?? item.innerText.trim(),
          ),
      );
    const missing = [
      "Start",
      "Character",
      "Technique",
      "Method",
      "Mode",
      "Side P1. Switch side",
      "Timing off",
      "Speed",
      "Stage ends",
      "Hands",
      "Show",
      "Camera",
      "Steps",
      "Timing",
      "Stats",
      "Fighter",
      "View",
      "Options",
    ].filter((name) => !shown.includes(name));
    check(
      "every option stands at the top",
      missing.length === 0,
      `missing: ${missing.join()} in ${shown.join()}`,
    );
    check(
      "and none of them lies over the stage",
      (await page.locator(".stage .corner").count()) === 0,
    );
    check(
      "the coach says how to begin",
      (await text(page, ".coach h3")) === "Press A to begin",
      await text(page, ".coach h3"),
    );
    await page.selectOption('[aria-label="Technique"]', "ewgf");
    await wait(page, 100);
    check(
      "the strip has the notation of the game",
      (await page.locator(".strip li b").allInnerTexts()).join() ===
        "f,N,d,d/f+2",
      (await page.locator(".strip li b").allInnerTexts()).join(),
    );
    check(
      "and the keys of the player under it",
      (await page.locator(".strip li small").allInnerTexts()).join() ===
        "D,let go,S,S + D + I",
      (await page.locator(".strip li small").allInnerTexts()).join(),
    );
    check(
      "the punch has its number and its name",
      (await notes(".live")).join() === "d,f,2" &&
        (await text(page, ".live")).includes("Right punch"),
      await text(page, ".live"),
    );
    await page.click(".bar .side");
    check(
      "P2 keeps the notation and swaps the key",
      (await page.locator(".strip li b").allInnerTexts()).join() ===
        "f,N,d,d/f+2" &&
        (await page.locator(".strip li small").first().innerText()) === "A",
    );
    await page.click(".bar .ends >> text=Walls");
    await page.selectOption('.bar [aria-label="Camera"]', "wide");
    await page.click(".bar .beside");
    await wait(page, 200);
    check(
      "they work from there",
      (await page.locator('.bar .ends [aria-checked="true"]').innerText()) ===
        "Walls" &&
        !(await page.isVisible(".stage .hands")) &&
        (await page.locator('.bar [aria-label="Show"]').inputValue()) ===
          "character",
    );
    await page.selectOption('[aria-label="Layout"]', "focus");
    await wait(page, 100);
    check("focus hides them", (await page.locator(".bar").count()) === 0);
    await page.click("text=Leave focus");
    check(
      "and they come back",
      await page.isVisible('.bar [aria-label="Camera"]'),
    );
    await closeWith(page, "simple");
  },

  async presets() {
    const page = await open();
    await page.click(".panels >> text=View");
    await page.selectOption('[aria-label="Speed"]', "0.75");
    await page.selectOption('[aria-label="Training preset"]', "expert");
    await wait(page, 200);
    const strict = JSON.stringify([
      await page.locator('[aria-label="Mode"]').inputValue(),
      await page.locator('[aria-label="Speed"]').inputValue(),
      await page.isVisible(".lane"),
      await text(page, ".bar .timing"),
    ]);
    check(
      "Expert is strict and quiet",
      strict === JSON.stringify(["precision", "1", false, "Timing on"]),
      strict,
    );
    await reopen(page);
    await page.click(".panels >> text=View");
    await page.selectOption('[aria-label="Training preset"]', "own");
    await wait(page, 200);
    check(
      "the own settings come back, also after a reload",
      (await page.locator('[aria-label="Mode"]').inputValue()) === "rhythm" &&
        (await page.locator('[aria-label="Speed"]').inputValue()) === "0.75" &&
        (await page.isVisible(".lane")),
    );
    await closeWith(page, "presets");
  },

  // The words over the stage: the number in a row, the goal, and what went wrong. Nothing may lie on them.
  async words() {
    const SIZES = [
      [1600, 900],
      [1366, 768],
      [1280, 720],
      [1100, 800],
      [820, 1180],
      [390, 844],
    ];
    for (const layout of ["advanced", "focus"])
      for (const view of [
        "both",
        "character",
        "hands",
        "corner",
        "cornerFighter",
      ]) {
        const page = await open(
          { width: 1600, height: 900 },
          {
            ...QUICK,
            version: 8,
            layout,
            mode: "endurance",
            isTimed: false,
            hasAutoFullscreen: false,
            shouldPauseOnMistake: false,
            display: { view },
            lab: { ...QUICK.lab, hasPracticeHands: view !== "character" },
          },
        );
        check(
          `${layout} ${view}: the right view is open`,
          (await page.isVisible(".stage .hands")) === (view !== "character"),
        );
        await backdash(page, 1);
        await down(page, "KeyS", 70);
        await down(page, "KeyD", 60);
        check(
          `${layout} ${view}: the mistake is named over the stage`,
          (await text(page, ".popup")).length > 4,
        );
        const found = [];
        for (const [width, height] of SIZES) {
          await page.setViewportSize({ width, height });
          await wait(page, 120);
          found.push(
            ...(await page.evaluate((size) => {
              const boxes = [
                ".popup",
                ".status",
                ".score > div",
                ".corner > *",
                ".inset",
                ".strip",
                ".stage > .half:not(.inset) .hands header",
                ".stage > .half:not(.inset) .swap",
                ".hands .open",
                ".hands .lab",
                ".hands .list",
              ]
                .flatMap((name) =>
                  [
                    ...document.querySelectorAll(
                      name.startsWith(".stage") ? name : `.stage ${name}`,
                    ),
                  ].map((item) => ({
                    name,
                    box: item.getBoundingClientRect(),
                  })),
                )
                .filter(({ box }) => box.width > 0 && box.height > 0);
              const stage = document
                .querySelector(".stage")
                .getBoundingClientRect();
              const isOn = (a, b) =>
                Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
                Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
              return [
                ...boxes.flatMap((one, index) =>
                  boxes
                    .slice(index + 1)
                    .filter((other) => isOn(one.box, other.box))
                    .map((other) => `${size}: ${one.name} on ${other.name}`),
                ),
                ...boxes
                  .filter(
                    ({ name, box }) =>
                      name === ".popup" &&
                      (box.left < stage.left - 1 ||
                        box.right > stage.right + 1 ||
                        box.bottom > stage.bottom),
                  )
                  .map(() => `${size}: the word leaves the stage`),
              ];
            }, `${width}x${height}`)),
          );
        }
        check(
          `${layout} ${view}: nothing covers another at any size`,
          found.length === 0,
          [...new Set(found)].join(", "),
        );
        await closeWith(page, `${layout} ${view}`);
      }
  },

  async start() {
    const endsOf = async (page) => {
      if (!(await page.isVisible(".side .options")))
        await page.click(".panels >> text=Options");
      const value = await page
        .locator(".side label", { hasText: "Ends" })
        .locator("select")
        .inputValue();
      await page.click('[aria-label="Close panel"]');
      return value;
    };
    const looks = async (page) => {
      const start = {
        technique: await page.locator('[aria-label="Technique"]').inputValue(),
        end: await endsOf(page),
        layout: await page.inputValue('[aria-label="Layout"]'),
        view: await page.inputValue('.bar [aria-label="Show"]'),
        hasHands: await page.isVisible(".hands canvas"),
      };
      await page.click("nav >> text=Settings");
      await page.click(".tabs >> text=Graphics");
      const quality = await page
        .locator(
          '[aria-label="Graphics quality"] [aria-checked="true"], [aria-label="Graphics quality"] .is-on, [aria-label="Graphics quality"] [aria-pressed="true"]',
        )
        .first()
        .innerText();
      await page.click("nav >> text=Practice");
      await page.waitForSelector(".stage canvas");
      await wait(page, 400);
      return { ...start, quality };
    };
    const wanted = JSON.stringify({
      technique: "kbd",
      end: "endless",
      layout: "advanced",
      view: "corner",
      hasHands: true,
      quality: "Auto",
    });
    const first = await open(undefined, null);
    await first.waitForSelector(".hands canvas");
    const seen = JSON.stringify(await looks(first));
    check(
      "a new player starts with Korean backdash, no walls, automatic graphics and the hands in a corner",
      seen === wanted,
      seen,
    );
    check(
      "the stage and the fighters are drawn",
      (await colours(first)) > 60,
      String(await colours(first)),
    );
    await closeWith(first, "start");
    const old = await open(undefined, {
      version: 1,
      techniqueId: "wavedash",
      stageMode: "walls",
      side: "p2",
      arena: { quality: "medium" },
      lab: { hasPracticeHands: false },
    });
    await old.waitForSelector(".hands canvas");
    const moved = JSON.stringify(await looks(old));
    check(
      "someone who used it before gets the same start once",
      moved === wanted,
      moved,
    );
    check("and keeps the side", (await text(old, ".bar .side")).includes("P2"));
    await old.click(".bar >> text=Hands");
    await old.click(".panels >> text=Options");
    await old
      .locator(".side label", { hasText: "Ends" })
      .locator("select")
      .selectOption("walls");
    await wait(old, 400);
    await reopen(old);
    await wait(old, 300);
    const kept = JSON.stringify([
      await old.isVisible(".hands"),
      await looks(old),
    ]);
    check("later choices stay", /^\[false,.*"end":"walls"/.test(kept), kept);
    await closeWith(old, "start after an update");
  },

  async controllers() {
    const page = await open();
    await page.waitForSelector(".hands .list");
    const title = () => text(page, ".hands header");
    const found = async () =>
      (await page.locator(".found .item").allInnerTexts()).map((item) =>
        item.replace(/\s+/g, " "),
      );
    const boxes = await page.evaluate(() =>
      [".hands .picture", ".hands .list"]
        .map((name) => document.querySelector(name).getBoundingClientRect())
        .map(({ left, right }) => [left, right]),
    );
    check(
      "the list stands to the right of the hands",
      boxes[1][0] >= boxes[0][1] - 1 && boxes[1][1] > boxes[0][1],
    );
    check(
      "without a controller only the keyboard is detected",
      JSON.stringify(await found()) === '["Keyboard In use"]' &&
        /Plug in a controller/.test(await text(page, ".found")),
      JSON.stringify(await found()),
    );
    check(
      "every kind of controller can be chosen",
      (await page.locator(".list .rest .item").count()) >= 25,
    );
    await page.click(".list >> text=Korean lever, round gate");
    await wait(page, 200);
    check(
      "a controller that is not there is only shown, and says so",
      /Korean lever/.test(await title()) && /Not connected/.test(await title()),
      await title(),
    );
    check(
      "and the method is one it can do, as the hands show",
      (await page.locator('[aria-label="Method"]').inputValue()) === "trad",
    );
    await releaseBackdash(page, 2);
    check(
      "the keyboard still plays meanwhile",
      (await streak(page)) === 2,
      await text(page, ".score"),
    );
    await up(page, "KeyA", 120);
    await page.keyboard.press("Space");
    await wait(page, 100);

    await plug(page, {
      id: "Xbox 360 Controller (XInput STANDARD GAMEPAD)",
      mapping: "standard",
      axes: [0, 0, 0, 0],
      buttons: 17,
    });
    await wait(page, 300);
    check(
      "a controller is detected as soon as it is there",
      (await found())[0] === "Xbox 360 Controller In use" &&
        (await found())[1] === "Keyboard Ready",
      JSON.stringify(await found()),
    );
    check(
      "and the hands move onto it",
      /Xbox-style pad/.test(await title()) &&
        /Connected: Xbox 360 Controller/.test(await title()),
      await title(),
    );
    check(
      "the method changes to one a d-pad can do",
      (await page.locator('[aria-label="Method"]').inputValue()) === "trad",
    );
    const [DOWN, LEFT] = [13, 14];
    const tap = async (button, on, ms) => {
      await setPad(page, button, on);
      await wait(page, ms);
    };
    await tap(LEFT, 1, 50);
    await tap(LEFT, 0, 50);
    await tap(LEFT, 1, 180);
    for (let rep = 0; rep < 3; rep++) {
      await tap(DOWN, 1, 45);
      await tap(DOWN, 0, 45);
      await tap(LEFT, 0, 45);
      await tap(LEFT, 1, 180);
    }
    check(
      "the backdash counts on the controller",
      (await streak(page)) === 3,
      await text(page, ".score"),
    );
    await tap(LEFT, 0, 150);
    await page.keyboard.press("Space");
    await wait(page, 150);
    await page
      .locator(".list .rest .item", { hasText: "PlayStation-style pad" })
      .first()
      .click();
    await wait(page, 200);
    check(
      "the connected controller can be shown as another one",
      /PlayStation-style pad/.test(await title()) &&
        /Connected: Xbox 360/.test(await title()),
      await title(),
    );
    await page.locator(".found .item", { hasText: "Keyboard" }).click();
    await wait(page, 200);
    check(
      "one click goes back to the keyboard",
      /Your keyboard/.test(await title()) &&
        (await page.locator('[aria-label="Method"]').inputValue()) === "socd",
      await title(),
    );
    await page.locator(".found .item", { hasText: "Xbox" }).click();
    await wait(page, 200);
    check(
      "and one click to the controller",
      /Connected: Xbox 360/.test(await title()),
      await title(),
    );
    await page.evaluate(() => {
      const pad = window.pads[0];
      window.pads = [null];
      const event = new Event("gamepaddisconnected");
      event.gamepad = pad;
      window.dispatchEvent(event);
    });
    await wait(page, 200);
    check(
      "a controller that is gone is no longer claimed",
      JSON.stringify(await found()) === '["Keyboard In use"]' &&
        /Your keyboard/.test(await title()),
      `${JSON.stringify(await found())} ${await title()}`,
    );
    await page.click(".list >> text=Laptop keyboard");
    await wait(page, 150);
    check(
      "another keyboard is simply yours",
      /Laptop keyboard/.test(await title()) &&
        /Your keyboard/.test(await title()),
      await title(),
    );
    await page.click('[aria-label="Hide the controller list"]');
    await wait(page, 100);
    check("the list can be hidden", !(await page.isVisible(".hands .list")));
    await page.click(".hands >> text=Controllers");
    await wait(page, 100);
    check("and comes back", await page.isVisible(".hands .list"));

    await page.click(".hands >> text=Controller Lab");
    await page.waitForSelector(".lab .list");
    await page.click(".lab .list >> text=Leverless controller");
    await wait(page, 200);
    check(
      "the same list works in the Controller Lab",
      (await page.locator('.lab [aria-label="Controller"]').inputValue()) ===
        "leverless-standard",
    );
    await closeWith(page, "controllers");
  },

  // The Korean backdash with one thumb: nothing on the page may tell the player to keep back held.
  async thumb() {
    const page = await open();
    await page.waitForSelector(".hands .list");
    const dualsense = {
      id: "DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)",
      mapping: "standard",
      axes: [0, 0, 0, 0],
      buttons: 17,
    };
    const HELD = /never moves|keep .* held|stays down the whole/i;
    const method = () => page.locator('[aria-label="Method"]').inputValue();
    // Everything that can be read, without the names in the lists of methods.
    const visible = (selector = ".practice") =>
      page.locator(selector).evaluate((node) => {
        const lists = [
          ...node.querySelectorAll('select, [role="radiogroup"], .segments'),
        ];
        return lists.reduce(
          (all, item) => all.replace(item.innerText, ""),
          node.innerText,
        );
      });
    await page
      .locator(".list .rest .item", { hasText: "PlayStation-style pad" })
      .first()
      .click();
    await wait(page, 200);
    check(
      "a pad from the list brings its own method, before it is detected",
      (await method()) === "trad" && !HELD.test(await visible()),
      `${await method()} ${(await visible()).match(HELD)}`,
    );
    check(
      "and asks for a press on it",
      /Press any button on it/.test(await text(page, ".hands header")),
      await text(page, ".hands header"),
    );
    await plug(page, dualsense);
    await wait(page, 300);
    check(
      "the news says which method is used",
      /The method is now|connected/.test(
        await page.locator(".toast").innerText(),
      ),
      await page.locator(".toast").innerText(),
    );
    check(
      "the coach tells to let go of back",
      /Let go of back once in every round/.test(await text(page, ".coach")),
      await text(page, ".coach"),
    );
    check(
      "the strip shows a corner and the moment without a press",
      /d\/b .*b .*N let go b/.test(
        (await text(page, ".strip")).replace(/\s+/g, " "),
      ),
      await text(page, ".strip"),
    );
    check(
      "the keyboard method cannot be picked on a d-pad",
      await page
        .locator('[aria-label="Method"] option[value="socd"]')
        .evaluate((item) => item.disabled),
    );
    // The keys and the strip follow the drawn thumb through the whole round.
    const seen = new Set();
    for (let look = 0; look < 70 && seen.size < 3; look++) {
      seen.add(
        await page.evaluate(() => {
          const step = document.querySelector(
            ".strip .is-current b",
          )?.innerText;
          const lit = [
            ...document.querySelectorAll(".live .key.is-held .notation"),
          ]
            .map((key) => key.innerText)
            .sort()
            .reverse()
            .join("/");
          return step === (lit || "N") ? step : "other";
        }),
      );
      seen.delete("other");
      await wait(page, 50);
    }
    check(
      "words and thumb show the same moment",
      ["d/b", "b", "N"].every((item) => seen.has(item)),
      [...seen].join(),
    );

    await wait(page, 900);
    const [DOWN, LEFT, RIGHT] = [13, 14, 15];
    const set = async (on, ms) => {
      for (const index of [DOWN, LEFT, RIGHT])
        await setPad(page, index, on.includes(index) ? 1 : 0);
      await wait(page, ms);
    };
    const said = [];
    const say = async () => said.push(await visible());
    await set([LEFT], 60);
    await say();
    await set([], 60);
    await say();
    await set([LEFT], 1100);
    await say();
    for (let rep = 0; rep < 3; rep++) {
      await set([LEFT, DOWN], 60);
      await say();
      await set([LEFT], 60);
      await say();
      await set([], 60);
      await say();
      await set([LEFT], 200);
      await say();
    }
    check(
      "three rounds of the roll count",
      (await streak(page)) === 3,
      await text(page, ".score"),
    );
    check(
      "no text ever asks to keep back held",
      !said.some((all) => HELD.test(all)),
      said
        .map((all) => all.match(HELD)?.[0])
        .filter(Boolean)
        .join(),
    );
    check(
      "the prompt rolls to the corner",
      /Roll to ↙/.test(said.join(" ")),
      await text(page, ".coach h3"),
    );
    // One round without letting go, then on in the rhythm.
    await set([LEFT, DOWN], 60);
    await set([LEFT], 120);
    await set([LEFT, DOWN], 60);
    check(
      "a missing release is named",
      /without letting go/.test(await text(page, ".coach")),
      await text(page, ".coach"),
    );
    await set([LEFT], 60);
    await set([], 60);
    await set([LEFT], 200);
    for (let rep = 0; rep < 2; rep++) {
      await set([LEFT, DOWN], 60);
      await set([LEFT], 60);
      await set([], 60);
      await set([LEFT], 200);
    }
    check(
      "the next good rounds count again, without a new start",
      (await streak(page)) === 2,
      await text(page, ".score"),
    );
    await set([], 300);

    // The same on the left stick, with the path a thumb really takes.
    await page.keyboard.press("Space");
    await wait(page, 150);
    const push = async (x, y, ms) => {
      await page.evaluate(
        ([x, y]) => {
          window.pads[0].axes[0] = x;
          window.pads[0].axes[1] = y;
          window.pads[0].timestamp = performance.now();
        },
        [x, y],
      );
      await wait(page, ms);
    };
    await push(-1, 0, 60);
    await push(0, 0, 60);
    await push(-0.98, 0.1, 200);
    const before = (await streak(page)) ?? 0;
    for (let rep = 0; rep < 3; rep++) {
      await push(-0.9, 0.4, 16);
      await push(-0.72, 0.7, 60);
      await push(-0.9, 0.3, 16);
      await push(-1, 0.04, 60);
      await push(-0.3, 0, 12);
      await push(0.02, 0, 60);
      await push(-1, 0, 200);
    }
    check(
      "the left stick plays it too",
      (await streak(page)) - before === 3,
      await text(page, ".score"),
    );
    await push(0, 0, 100);

    await page.click(".bar >> text=Steps");
    await wait(page, 150);
    const steps = await text(page, ".steps");
    check(
      "the steps speak to a thumb",
      /Roll to ↙/.test(steps) && /Let go of ←/.test(steps) && !HELD.test(steps),
      steps.slice(0, 300),
    );
    await page.click("nav >> text=Techniques");
    await wait(page, 150);
    check(
      "the technique page opens on the same method",
      /Roll to ↙/.test(await visible(".detail")) &&
        !HELD.test(await visible(".detail")),
      (await visible(".detail")).match(HELD)?.[0] ??
        (await visible(".detail")).slice(0, 400),
    );
    // The Controller Lab opens on the pad in use, with the same method on every tab.
    await page.click(".app > header nav >> text=Controller Lab");
    await page.waitForSelector(".lab .list");
    await wait(page, 300);
    for (const tab of ["Watch", "Practise", "Learn"]) {
      await page.click(`.lab .bar nav >> text="${tab}"`);
      await wait(page, 300);
      check(
        `${tab} shows the pad and its method`,
        (await page.locator('.lab [aria-label="Controller"]').inputValue()) ===
          "ps-dual" &&
          (await method()) === "trad" &&
          !HELD.test(await visible(".lab")),
        (await visible(".lab")).match(HELD)?.[0] ?? (await method()),
      );
    }
    await closeWith(page, "thumb");
  },

  async fighter() {
    const page = await open(undefined, {
      version: 8,
      layout: "advanced",
      arena: { quality: "medium" },
      lab: { hasPracticeHands: false },
      mode: "free",
      hasAutoFullscreen: false,
    });
    await wait(page, 1500);
    const words = await page.locator(".live .key .word").allInnerTexts();
    check(
      "the attack keys say which hand or leg they move",
      ["Left punch", "Right punch", "Left kick", "Right kick"].every((name) =>
        words.includes(name),
      ),
      words.join(),
    );
    // The blue of the left side and the red of the right side, counted while each attack is out.
    const paint = () =>
      page.evaluate(() => {
        const canvas = document.querySelector(".stage canvas");
        const { width, height } = canvas;
        const copy = Object.assign(document.createElement("canvas"), {
          width,
          height,
        }).getContext("2d", { willReadFrequently: true });
        copy.drawImage(canvas, 0, 0);
        const { data } = copy.getImageData(0, 0, width, height);
        const seen = { blue: 0, red: 0 };
        for (let at = 0; at < data.length; at += 16) {
          const [r, g, b] = [data[at], data[at + 1], data[at + 2]];
          if (b > 225 && r < 90 && g > 120 && g < 190) seen.blue++;
          if (r > 235 && g > 55 && g < 100 && b > 40 && b < 85) seen.red++;
        }
        return seen;
      });
    const peak = async (code) => {
      // A slow computer may still show the last attack.
      for (let at = 0; at < 30; at++) {
        const seen = await paint();
        if (seen.blue + seen.red === 0) break;
        await wait(page, 100);
      }
      await page.keyboard.down(code);
      const best = { blue: 0, red: 0 };
      for (let at = 0; at < 12; at++) {
        const seen = await paint();
        best.blue = Math.max(best.blue, seen.blue);
        best.red = Math.max(best.red, seen.red);
        await wait(page, 25);
      }
      await page.keyboard.up(code);
      await wait(page, 700);
      return best;
    };
    const [one, two, three, four] = [
      await peak("KeyU"),
      await peak("KeyI"),
      await peak("KeyJ"),
      await peak("KeyK"),
    ];
    const detail = JSON.stringify([one, two, three, four]);
    check(
      "1 and 3 light up in the colour of the left side",
      one.blue > two.blue && three.blue > four.blue,
      detail,
    );
    check(
      "2 and 4 light up in the colour of the right side",
      two.red > one.red && four.red > three.red,
      detail,
    );
    await page.click("nav >> text=Settings");
    await page.click(".tabs >> text=Stage");
    check(
      "the names on the stage can be turned off",
      await page.isVisible("text=Name every attack"),
    );
    await closeWith(page, "fighter");
  },

  async labkeep() {
    const page = await openLab({ quality: "flat", mode: "practise" });
    await page.click(".app > header nav >> text=Practice");
    await page.click("nav >> text=Controller Lab");
    await wait(page, 200);
    // Two clean cancels, then an overlap of S and D.
    await backdash(page, 2);
    await down(page, "KeyS", 70);
    await down(page, "KeyD", 60);
    await up(page, "KeyS");
    await up(page, "KeyD", 60);
    // The window loses focus while A is down, and the key comes up somewhere else.
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await wait(page, 100);
    await page.keyboard.up("KeyA");
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await wait(page, 100);
    if (/Stop/.test(await text(page, ".strip")))
      await page.click(".strip >> text=Stop");
    await page.click(".strip >> text=Start");
    await wait(page, 100);
    await backdash(page, 2);
    check(
      "no key hangs after losing focus",
      /2\s*in a row/.test(await text(page, ".strip .score")),
      await text(page, ".strip .score"),
    );
    await up(page, "KeyA", 60);
    await page.click(".strip >> text=Stop");
    await wait(page, 100);

    await page.click("nav >> text=Analytics");
    await wait(page, 300);
    const counted = await text(page, ".view");
    await page.click("nav >> text=Settings");
    await page.click('[aria-label^="Change Down"]');
    await page.keyboard.press("KeyX");
    await wait(page, 100);
    await page.click("nav >> text=Controller Lab");
    await page.click('.bar nav >> text="Watch"');
    await wait(page, 300);
    check(
      "the demonstration follows a changed key",
      /X/.test(await text(page, ".rows")) &&
        !/\bS\b/.test(await text(page, ".rows")),
      await text(page, ".rows"),
    );
    await page.click("nav >> text=Replays");
    await wait(page, 200);
    await page.locator("text=See my hands").last().click();
    await wait(page, 400);
    await page.click("text=Next mistake");
    await wait(page, 200);
    check(
      "an older recording keeps the keys it was played with",
      /\bS\b/.test(await text(page, ".panel")) &&
        !/\bX\b/.test(await text(page, ".panel")),
      await text(page, ".panel"),
    );
    await page.click("text=Loop mistake and correction");
    await wait(page, 1500);
    await page.click("nav >> text=Analytics");
    await wait(page, 300);
    check(
      "looking at a replay changes no statistics",
      (await text(page, ".view")) === counted,
    );
    await closeWith(page, "labkeep");
  },

  async labpad() {
    const page = await openLab({ quality: "flat" });
    await plug(page, {
      id: "Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)",
      mapping: "standard",
      axes: [0, 0, 0, 0],
      buttons: 17,
    });
    await wait(page, 200);
    check(
      "a new controller is announced by name",
      /Wireless Controller connected/.test(
        await page.locator(".toast").innerText(),
      ),
      await page
        .locator(".app")
        .innerText()
        .then((all) => all.slice(-80)),
    );
    await page.click(".app > header nav >> text=Practice");
    await page.selectOption('[aria-label="Technique"]', "forwardDash");
    await wait(page, 100);
    const push = async (index, ms = 60) => {
      await setPad(page, index, 1);
      await wait(page, ms);
      await setPad(page, index, 0);
      await wait(page, ms);
    };
    await push(15);
    await push(15, 80);
    await wait(page, 150);
    check(
      "its d-pad plays like keys",
      (await streak(page)) === 1,
      await text(page, ".hud"),
    );
    check(
      "no full screen is forced by a controller",
      await page.evaluate(() => document.fullscreenElement === null),
    );
    await setPad(page, 14, 1);
    await wait(page, 80);
    await page.evaluate(() => {
      window.pads = [null];
      const event = new Event("gamepaddisconnected");
      event.gamepad = { index: 0 };
      window.dispatchEvent(event);
    });
    await wait(page, 200);
    check(
      "pulling the plug lets everything go",
      (await page.locator(".live .key.is-down").count()) === 0,
    );
    await plug(page, {
      id: "Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)",
      mapping: "standard",
      axes: [0, 0, 0, 0],
      buttons: 17,
    });
    await wait(page, 150);
    if (await page.locator('.bar .start:has-text("Stop")').count())
      await page.click(".bar .start");
    await push(15);
    await push(15, 80);
    await wait(page, 150);
    check(
      "it plays again after plugging back in, without a reload",
      (await streak(page)) >= 1,
      await text(page, ".hud"),
    );
    await page.evaluate(() => {
      window.pads = [null];
      const event = new Event("gamepaddisconnected");
      event.gamepad = { index: 0 };
      window.dispatchEvent(event);
    });

    // An unknown box has to be shown once.
    await page.click("nav >> text=Controller Lab");
    await wait(page, 200);
    await page.click('.bar nav >> text="Set up"');
    await page.click('.setup [role="radio"]:has-text("My real controller")');
    await plug(page, {
      id: "Some Box (Vendor: 0c12 Product: 0ef8)",
      mapping: "",
      axes: [0, 0, 0, 0, 0, 0, 0, 0, 0, 3.28],
      buttons: 14,
    });
    await wait(page, 200);
    check(
      "an unknown controller asks for the setup",
      /needs the setup/.test(await text(page, ".monitor")),
      await text(page, ".monitor"),
    );
    const next = () => page.click(".foot >> text=Next");
    await next();
    await page.selectOption(
      '[aria-label="Type of controller"]',
      "leverless-standard",
    );
    await next();
    await page.click("text=Show them one by one");
    await wait(page, 120);
    for (const index of [0, 3, 1, 2, 5, 7]) await push(index, 110);
    await next();
    await page.click("text=Show them one by one");
    await wait(page, 120);
    for (const name of await page.$$eval(".map b", (list) =>
      list.map((item) => item.textContent),
    )) {
      await page.evaluate(
        (value) => (window.pads[0].axes[9] = value),
        { Up: -1, Right: -0.428571, Down: 0.142857, Left: 0.714286 }[name],
      );
      await wait(page, 110);
      await page.evaluate(() => (window.pads[0].axes[9] = 3.28));
      await wait(page, 110);
    }
    await next();
    await setPad(page, 0, 1);
    await setPad(page, 3, 1);
    await page.evaluate(() => (window.pads[0].axes[9] = -0.142857));
    await wait(page, 150);
    check(
      "two buttons and a diagonal arrive together",
      /4 buttons arrived together/.test(await text(page, ".wizard")),
      await text(page, ".wizard"),
    );
    await setPad(page, 0, 0);
    await setPad(page, 3, 0);
    await page.evaluate(() => (window.pads[0].axes[9] = 3.28));
    await next();
    await wait(page, 900);
    check(
      "a quiet controller is called quiet",
      /Nothing is stuck/.test(await text(page, ".wizard")),
    );
    await next();
    await next();
    await page.fill(".wizard .name input", "Desk box");
    await page.click("text=Save controller");
    await wait(page, 100);
    check(
      "it is ready after saving",
      /Desk box is ready/.test(await text(page, ".wizard")) &&
        /Connected and ready/.test(await text(page, ".monitor")),
      await text(page, ".monitor"),
    );
    await page.click("text=Practise with it");
    await wait(page, 200);
    await page.evaluate(() => (window.pads[0].axes[9] = 0.714286));
    await wait(page, 250);
    check(
      "the lab practises on it at once",
      /Playing on Desk box/.test(await text(page, ".lab")) &&
        /Stop/.test(await text(page, ".strip")),
      await text(page, ".strip"),
    );
    await page.evaluate(() => (window.pads[0].axes[9] = 3.28));
    await closeWith(page, "labpad");
  },

  async labown() {
    const page = await openLab({ quality: "flat", mode: "setup" });
    // The placement tutorial answers the real keys.
    check(
      "the tutorial starts with the left ring finger",
      /Left ring finger on A/.test(await text(page, ".guide")),
      await text(page, ".guide"),
    );
    await down(page, "KeyD", 80);
    check(
      "another key is named",
      /That was D/.test(await text(page, ".guide")),
      await text(page, ".guide"),
    );
    await up(page, "KeyD", 60);
    await down(page, "KeyA", 60);
    await up(page, "KeyA", 500);
    check(
      "the right key leads on",
      /Left middle finger on S/.test(await text(page, ".guide")),
      await text(page, ".guide"),
    );
    // Another finger for one key
    await page.click('.plan li button:has-text("S")');
    await page.click('.fingers [aria-label="left index finger"]');
    await wait(page, 100);
    check(
      "a finger that has two jobs at once is reported",
      /Left index/.test(await text(page, ".plan")),
      await text(page, ".plan"),
    );
    await page.click("text=Back to the usual fingers");
    await page.click('.setup [role="radio"]:has-text("Controller designer")');
    await wait(page, 250);
    await page.selectOption('[aria-label="Layout"] >> nth=-1', "new/fightpad");
    await wait(page, 150);
    const parts = await page.locator(".part").count();
    await page.click("text=+ Button");
    await wait(page, 60);
    check(
      "a part can be added",
      (await page.locator(".part").count()) === parts + 1,
    );
    await page.keyboard.press("Delete");
    await page.keyboard.press("Control+z");
    await wait(page, 60);
    check(
      "removing it can be undone",
      (await page.locator(".part").count()) === parts + 1,
    );
    await page.keyboard.press("Control+z");
    await wait(page, 60);
    const spot = page.locator(".part").nth(2);
    const from = await spot.boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + 90, from.y - 60, { steps: 4 });
    await page.mouse.up();
    await wait(page, 60);
    const place = await page.locator(".part").nth(2).getAttribute("transform");
    await page.fill(".designer .line input", "My pad");
    await page.click(".designer footer >> text=Save");
    await wait(page, 500);
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.click(".designer footer >> text=Export"),
    ]);
    const saved = JSON.parse(
      (await import("node:fs")).readFileSync(await download.path(), "utf8"),
    );
    check(
      "the layout is written to a file",
      saved.layout.name === "My pad" && saved.layout.parts.length === parts,
      JSON.stringify(saved).slice(0, 120),
    );
    await reopen(page);
    await page.click("nav >> text=Controller Lab");
    await page.waitForSelector(".lab");
    await wait(page, 200);
    check(
      "it is still chosen after a reload",
      (await page.locator(".device option:checked").innerText()) === "My pad",
    );
    await page.click('.setup [role="radio"]:has-text("Controller designer")');
    await wait(page, 150);
    check(
      "and every part is where it was",
      (await page.locator(".part").nth(2).getAttribute("transform")) === place,
    );
    await page.click('.bar nav >> text="Watch"');
    await wait(page, 300);
    check(
      "the hands play on it",
      /thumb/i.test(await text(page, ".rows")),
      await text(page, ".rows"),
    );
    await closeWith(page, "labown");
  },

  async labsizes() {
    for (const [width, height] of [
      [1366, 768],
      [1366, 650],
      [1920, 1080],
      [1024, 768],
      [390, 844],
    ]) {
      const page = await openLab({ quality: "flat" }, { width, height });
      for (const mode of [
        "Watch",
        "Practise",
        "Compare",
        "Learn",
        "Rhythm",
        "Controllers",
        "Set up",
      ]) {
        await page.click(`.bar nav >> text="${mode}"`);
        await wait(page, 160);
        const over = await page.evaluate(() =>
          Math.max(
            document.documentElement.scrollWidth - innerWidth,
            ...[...document.querySelectorAll(".view, .lab")].map(
              (item) => item.scrollWidth - item.clientWidth,
            ),
          ),
        );
        check(
          `${width}x${height} ${mode}: nothing sticks out sideways`,
          over <= 1,
          `${over}px`,
        );
        if (width < 1280) continue;
        const low = await page.evaluate(() => {
          const view = document.querySelector(".view");
          return view.scrollHeight - view.clientHeight;
        });
        check(
          `${width}x${height} ${mode}: fits without scrolling`,
          low <= 1,
          `${low}px`,
        );
      }
      await closeWith(page, `${width}x${height} lab`);
    }
  },

  async labspeed() {
    const page = await openLab({ quality: "low" });
    const client = await page.context().newCDPSession(page);
    const memory = async () => {
      await client.send("HeapProfiler.collectGarbage");
      return page.evaluate(() => performance.memory.usedJSHeapSize / 1e6);
    };
    const round = async () => {
      for (const id of [
        "ps-dual",
        "stick-viewlix",
        "leverless-standard",
        "keyboard-tkl",
      ]) {
        await page.selectOption(".device", id);
        await wait(page, 130);
      }
      for (const mode of ["Controllers", "Practise", "Watch"]) {
        await page.click(`.bar nav >> text="${mode}"`);
        await wait(page, 160);
      }
      await page.click(".app > header nav >> text=Settings");
      await wait(page, 60);
      await page.click("nav >> text=Controller Lab");
      await wait(page, 160);
    };
    await round();
    const before = await memory();
    for (let index = 0; index < 7; index++) await round();
    const after = await memory();
    check(
      "memory stays flat while controllers and pages change",
      after - before < 30,
      `${before.toFixed(0)} to ${after.toFixed(0)} MB`,
    );
    check("the picture is still there", (await colours(page)) > 40);
    // Heavy drawing must not make a key late: the time comes from the key itself.
    await page.click('.bar nav >> text="Practise"');
    await wait(page, 300);
    await backdash(page, 6);
    check(
      "six cancels count while everything is drawn in 3D",
      /6\s*in a row/.test(await text(page, ".strip .score")),
      await text(page, ".strip .score"),
    );
    await up(page, "KeyA", 60);
    await closeWith(page, "labspeed");
  },
};

const wanted = process.argv.slice(2).filter((item) => !item.startsWith("--"));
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
target.close();
console.log(failures ? `${failures} failed` : "All browser checks passed");
process.exit(failures ? 1 : 0);
