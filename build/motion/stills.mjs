// Draws single frames to look at. Usage: node build/motion/stills.mjs <cut> <format> <frame,frame,...> [folder] [scale]
import { mkdir, writeFile } from "node:fs/promises";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";
import { launchBrowser } from "./browser.mjs";

const [
  cut = "master",
  format = "wide",
  list = "0",
  folder = "motion-out/stills",
  scale = "1",
] = process.argv.slice(2);
const server = process.env.MOTION_URL
  ? null
  : await createServer({
      configFile: fileURLToPath(new URL("./vite.config.ts", import.meta.url)),
      logLevel: "error",
    }).then((made) => made.listen());
const address = process.env.MOTION_URL ?? server.resolvedUrls.local[0];
await mkdir(folder, { recursive: true });
const browser = await launchBrowser();
const page = await browser.newPage();
page.on("pageerror", (error) => console.log("page error:", error.message));
page.on(
  "console",
  (message) =>
    message.type() === "error" && console.log("page:", message.text()),
);
await page.goto(`${address}export.html`);
await page.waitForFunction(() => window.motion, null, { timeout: 30000 });
await page.evaluate(
  ([cut, format, scale]) =>
    window.motion.open(cut, { format, scale, quality: "high" }),
  [cut, format, Number(scale)],
);
for (const frame of list.split(",").map(Number)) {
  const start = Date.now();
  await writeFile(
    `${folder}/${cut}-${format}-${String(frame).padStart(4, "0")}.jpg`,
    Buffer.from(
      await page.evaluate((frame) => window.motion.frame(frame, 0.92), frame),
      "base64",
    ),
  );
  console.log(cut, format, frame, `${Date.now() - start} ms`);
}
await browser.close();
await server?.close();
