// Takes the pictures of the real Practice page that the film shows.
// Usage: npm run build:single && node build/motion/screens.mjs
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "./browser.mjs";

const folder = fileURLToPath(new URL("./screens/", import.meta.url));
await mkdir(folder, { recursive: true });
const browser = await launchBrowser();
const down = async (page, key, ms) => {
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
};
const up = async (page, key, ms) => {
  await page.keyboard.up(key);
  await page.waitForTimeout(ms);
};

/** The page as someone sees it who opens the app for the first time and picks a move. */
const shoot = async (name, techniqueId, play) => {
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
  });
  await context.addInitScript(
    (id) =>
      localStorage.setItem(
        "tekken-execution-lab/settings",
        JSON.stringify({
          version: 8,
          techniqueId: id,
          isTimed: false,
          hasAutoFullscreen: false,
          display: { view: "both" },
        }),
      ),
    techniqueId,
  );
  const page = await context.newPage();
  await page.goto(
    new URL("../../dist-single/index.html", import.meta.url).href,
  );
  await page.waitForSelector(".practice");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(800);
  await play(page);
  await page.screenshot({
    path: `${folder}${name}.jpg`,
    type: "jpeg",
    quality: 90,
  });
  await context.close();
  console.log(`${name}.jpg`);
};
await shoot("kbd", "kbd", async (page) => {
  await down(page, "a", 60);
  await up(page, "a", 50);
  await down(page, "a", 180);
  for (let rep = 0; rep < 2; rep++) {
    await down(page, "s", 45);
    await up(page, "s", 45);
    await down(page, "d", 45);
    await up(page, "d", 180);
  }
  await down(page, "s", 60);
});
await browser.close();
