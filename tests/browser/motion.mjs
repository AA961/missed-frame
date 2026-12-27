// Uses the film player like a person does. Usage: npm run motion:build && node tests/browser/motion.mjs [picture.png]
import { launchBrowser } from "../../build/motion/browser.mjs";

let failures = 0;
const check = (name, isOk, detail = "") => {
  if (!isOk) failures++;
  console.log(
    `${isOk ? "ok  " : "FAIL"} ${name}${detail === "" ? "" : `: ${detail}`}`,
  );
};
const browser = await launchBrowser();
const page = await browser.newPage({
  viewport: { width: 1600, height: 1000 },
  acceptDownloads: true,
});
page.setDefaultTimeout(20000);
const problems = [];
page.on("pageerror", (error) => problems.push(error.message));
page.on(
  "console",
  (message) => message.type() === "error" && problems.push(message.text()),
);
await page.goto(new URL("../../dist-motion/index.html", import.meta.url).href);
const ready = () =>
  page.waitForFunction(
    () =>
      document.querySelector("canvas") && !document.querySelector(".stage p"),
  );
await ready();
const frame = () =>
  page.evaluate(() =>
    Number(
      document
        .querySelector("output small")
        .textContent.match(/frame (\d+)/)[1],
    ),
  );
const picture = () =>
  page.evaluate(() =>
    document.querySelector("canvas").toDataURL("image/jpeg", 0.9),
  );
const seek = (value) =>
  page.locator(".timeline input").evaluate((input, value) => {
    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, value);
const press = (name) => page.getByRole("button", { name, exact: true }).click();

check(
  "the page fits the window",
  await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  ),
);
await press("Next frame");
check("one frame on", (await frame()) === 1);
await press("Previous frame");
check("one frame back", (await frame()) === 0);
await seek(5400);
const before = await picture();
check("the slider jumps", (await frame()) === 5400);
await seek(7000);
await seek(5400);
check(
  "the same frame is the same picture after a jump",
  before === (await picture()),
);
await page.locator("canvas").click();
await page.waitForTimeout(1500);
check("a click on the picture plays", (await frame()) > 5400, await frame());
const speed = await page.locator(".controls small").last().textContent();
await page.keyboard.press("Space");
const held = await frame();
await page.waitForTimeout(300);
check("space pauses", (await frame()) === held);
await page.keyboard.press("ArrowRight");
check("arrow keys step", (await frame()) === held + 1);
await press("Restart");
check("restart", (await frame()) === 0);
await page
  .getByRole("button", { name: "Korean backdash, step by step", exact: true })
  .click();
check("a scene can be chosen", (await frame()) === 1740);
await press("Turn sound on");
await press("Play");
await page.waitForTimeout(800);
await press("Pause");
check("plays with sound", (await frame()) > 1740);
await page.getByRole("combobox", { name: "Speed" }).selectOption("0.25");
await seek(100);
await press("Play");
await page.waitForTimeout(1600);
await press("Pause");
const slow = (await frame()) - 100;
check(
  "quarter speed",
  slow >= 15 && slow <= 40,
  `${slow} frames in about 1.6 seconds`,
);
await page.getByRole("combobox", { name: "Speed" }).selectOption("1");
await page.getByRole("combobox", { name: "Film" }).selectOption("trailer-30s");
await ready();
check(
  "another film",
  /of 1800/.test(await page.locator("output").textContent()),
);
await page.getByRole("button", { name: "Loop on" }).click();
await seek(1795);
await press("Play");
await page.waitForTimeout(700);
check(
  "without a loop it stops at the end",
  (await frame()) === 1799 &&
    (await page.getByRole("button", { name: "Play", exact: true }).isVisible()),
);
await page.getByRole("combobox", { name: "Format" }).selectOption("tall");
await ready();
check(
  "vertical format",
  await page.evaluate(() => {
    const { width, height } = document.querySelector("canvas");
    return (
      height / width === 16 / 9 || Math.abs(height / width - 16 / 9) < 0.01
    );
  }),
);
const [download] = await Promise.all([
  page.waitForEvent("download"),
  press("Save this frame"),
]);
check(
  "a frame can be saved",
  download.suggestedFilename() === "trailer-30s-tall-1799.png",
);
await page.getByRole("combobox", { name: "Format" }).selectOption("wide");
await page.getByRole("combobox", { name: "Film" }).selectOption("master");
await ready();
for (const [mode, width] of [
  ["performance", 960],
  ["high", 1920],
  ["export", 1920],
  ["balanced", 1280],
]) {
  await page.getByRole("combobox", { name: "Preview" }).selectOption(mode);
  await ready();
  check(
    `preview ${mode}`,
    Math.abs(
      (await page.evaluate(() => document.querySelector("canvas").width)) -
        width,
    ) < 2,
  );
}
await seek(5400);
if (process.argv[2]) await page.screenshot({ path: process.argv[2] });
check("no errors in the page", problems.length === 0, problems.join(" / "));
console.log(`Measured while playing here: ${speed}`);
await browser.close();
process.exit(failures ? 1 : 0);
