// Draws the film frame by frame and packs it into video files.
//
//   node build/motion/export.mjs                          everything
//   node build/motion/export.mjs --only master            one film or loop, see --list
//   node build/motion/export.mjs --only master --scale 2  3840 × 2160 (1.3333 gives 2560 × 1440)
//   node build/motion/export.mjs --list                   the names of all films
//
// --workers 4  browsers side by side    --out motion-out  folder    --gpu  use the graphics card
// --voice file.wav  also writes the master with a voice recording that begins at 0:00
// --only a,b   --format wide|tall|square    --frames-only    --fresh  draw again what is already there
//
// Frames are kept as pictures, so an export that was stopped goes on where it was. Needs ffmpeg.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { link, mkdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { launchBrowser } from "./browser.mjs";

const args = process.argv.slice(2);
const option = (name, fallback) =>
  args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback;
const has = (name) => args.includes(`--${name}`);
const out = resolve(option("out", "motion-out"));
const scale = Number(option("scale", 1));
const workers = Number(option("workers", 4));
const FPS = 60;

const server = await createServer({
  configFile: fileURLToPath(new URL("./vite.config.ts", import.meta.url)),
  logLevel: "error",
  server: { port: 5300, hmr: false, watch: null },
});
await server.listen();
const address = `${server.resolvedUrls.local[0]}export.html`;
const openPage = async () => {
  const browser = await launchBrowser({ hasGpu: has("gpu") });
  const page = await browser.newPage();
  page.on("pageerror", (error) => console.error("page error:", error.message));
  await page.goto(address);
  await page.waitForFunction(() => window.motion, null, { timeout: 60000 });
  return { browser, page };
};
const run = (command, list) =>
  new Promise((done, fail) => {
    const child = spawn(command, list, { stdio: ["ignore", "ignore", "pipe"] });
    let errors = "";
    child.stderr.on("data", (part) => (errors += part));
    child.on("close", (code) =>
      code
        ? fail(
            new Error(`${command} ended with ${code}\n${errors.slice(-1500)}`),
          )
        : done(errors),
    );
  });

const first = await openPage();
const plans = await first.page.evaluate(() => window.motion.plans());
if (has("list")) {
  for (const { id, title, length, formats } of plans)
    console.log(
      `${id.padEnd(36)} ${title}, ${length} frames, ${formats.join(" and ")}`,
    );
  await first.browser.close();
  await server.close();
  process.exit(0);
}
const only = option("only", "")?.split(",").filter(Boolean);
const wantedFormat = option("format", null);
const jobs = plans
  .filter(({ id }) => !only.length || only.includes(id))
  .flatMap((plan) =>
    (wantedFormat ? [wantedFormat] : plan.formats).map((format) => ({
      ...plan,
      format,
    })),
  );
if (!jobs.length)
  throw new Error("No film has that name. --list shows them all.");

// Every frame is drawn once, also when several films use it.
const folderOf = (format) =>
  `${out}/frames/${format}${scale === 1 ? "" : `@${scale}`}`;
const pathOf = (format, frame) =>
  `${folderOf(format)}/${String(frame).padStart(5, "0")}.jpg`;
const started = Date.now();
const report = { machine: "", drawn: 0, seconds: 0, workers };
for (const format of new Set(jobs.map((job) => job.format))) {
  await mkdir(folderOf(format), { recursive: true });
  const needed = [
    ...new Set(
      jobs.filter((job) => job.format === format).flatMap((job) => job.frames),
    ),
  ].sort((a, b) => a - b);
  const missing = has("fresh")
    ? needed
    : needed.filter((frame) => !existsSync(pathOf(format, frame)));
  console.log(
    `${format}: ${missing.length} of ${needed.length} frames to draw`,
  );
  if (!missing.length) continue;
  const pieces = [];
  for (let at = 0; at < missing.length; at += 40)
    pieces.push(missing.slice(at, at + 40));
  const total = pieces.length;
  let done = 0;
  await Promise.all(
    Array.from({ length: Math.min(workers, total) }, async () => {
      let { browser, page } = await openPage();
      const ready = () =>
        page.evaluate(
          ([format, scale]) =>
            window.motion.open("master", { format, scale, quality: "high" }),
          [format, scale],
        );
      await ready();
      for (let piece = pieces.shift(); piece; piece = pieces.shift()) {
        for (let attempt = 0; ; attempt++) {
          try {
            for (const frame of piece) {
              const picture = Buffer.from(
                await page.evaluate(
                  (frame) => window.motion.frame(frame, 0.95),
                  frame,
                ),
                "base64",
              );
              await writeFile(`${pathOf(format, frame)}.part`, picture);
              await rename(
                `${pathOf(format, frame)}.part`,
                pathOf(format, frame),
              );
            }
            break;
          } catch (error) {
            if (attempt === 2) throw error;
            console.log(
              `Starting a browser again: ${error.message.split("\n")[0]}`,
            );
            await browser.close().catch(() => undefined);
            ({ browser, page } = await openPage());
            await ready();
          }
        }
        report.drawn += piece.length;
        if (++done % 10 === 0 || done === total)
          console.log(
            `${format} ${done}/${total} pieces, ${((Date.now() - started) / 1000).toFixed(0)} s`,
          );
      }
      await browser.close();
    }),
  );
}
report.seconds = (Date.now() - started) / 1000;
if (report.drawn)
  console.log(
    `${report.drawn} frames in ${report.seconds.toFixed(0)} s, ${(report.drawn / report.seconds).toFixed(2)} a second`,
  );

if (!has("frames-only")) {
  const COLOUR =
    "scale=out_color_matrix=bt709:out_range=tv:in_range=pc,format=yuv420p,setparams=colorspace=bt709:color_primaries=bt709:color_trc=bt709:range=tv";
  const H264 = [
    "-c:v",
    "libx264",
    "-preset",
    "medium",
    "-profile:v",
    "high",
    "-pix_fmt",
    "yuv420p",
    "-colorspace",
    "bt709",
    "-color_primaries",
    "bt709",
    "-color_trc",
    "bt709",
    "-color_range",
    "tv",
    "-movflags",
    "+faststart",
  ];
  const suffix = scale === 1 ? "" : `-${Math.round(1080 * scale)}p`;
  await mkdir(`${out}/audio`, { recursive: true });
  await mkdir(`${out}/loops`, { recursive: true });
  for (const job of jobs) {
    const { id, format, loopFade, name, frames, poster } = job;
    // Hard links in the order of the film, so ffmpeg reads one unbroken row of pictures. Windows allows these without extra rights.
    const links = `${out}/order/${id}-${format}${suffix}`;
    await rm(links, { recursive: true, force: true });
    await mkdir(links, { recursive: true });
    const order = loopFade
      ? [...frames.slice(loopFade), ...frames.slice(0, loopFade)]
      : frames;
    await Promise.all(
      order.map((frame, index) =>
        link(
          pathOf(format, frame),
          `${links}/${String(index).padStart(5, "0")}.jpg`,
        ),
      ),
    );
    const pictures = (from = 0, count = order.length) => [
      "-framerate",
      String(FPS),
      "-start_number",
      String(from),
      "-t",
      String(count / FPS),
      "-i",
      `${links}/%05d.jpg`,
    ];
    if (loopFade) {
      const length = frames.length - loopFade;
      const input = [...pictures(0, length), ...pictures(length, loopFade)];
      const melt = `[0:v]settb=1/${FPS}[a];[1:v]settb=1/${FPS}[b];[a][b]xfade=transition=fade:duration=${loopFade / FPS}:offset=${(length - loopFade) / FPS}`;
      const file = `${out}/loops/${name}`;
      await run("ffmpeg", [
        "-y",
        ...input,
        "-filter_complex",
        `${melt},scale=1280:-2:flags=lanczos,${COLOUR}[v]`,
        "-map",
        "[v]",
        "-an",
        "-c:v",
        "libvpx-vp9",
        "-b:v",
        "0",
        "-crf",
        "32",
        "-row-mt",
        "1",
        "-cpu-used",
        "3",
        "-g",
        "120",
        "-frames:v",
        String(length),
        `${file}.webm`,
      ]);
      await run("ffmpeg", [
        "-y",
        ...input,
        "-filter_complex",
        `${melt},scale=1280:-2:flags=lanczos,${COLOUR}[v]`,
        "-map",
        "[v]",
        "-an",
        ...H264,
        "-crf",
        "22",
        "-frames:v",
        String(length),
        `${file}.mp4`,
      ]);
      await run("ffmpeg", [
        "-y",
        "-i",
        pathOf(format, frames[poster]),
        "-vf",
        "scale=1280:-2:flags=lanczos",
        "-quality",
        "82",
        `${file}-poster.webp`,
      ]);
      console.log(`loops/${name}: ${length} frames`);
      continue;
    }
    const target =
      {
        wide: name,
        tall: "execution-lab-vertical",
        square: "execution-lab-square",
      }[format] + suffix;
    const wav = `${out}/audio/${id}.wav`;
    await writeFile(
      wav,
      Buffer.from(
        await first.page.evaluate((id) => window.motion.sound(id), id),
        "base64",
      ),
    );
    if (id === "master")
      for (const bus of ["music", "interface", "rhythm"])
        await writeFile(
          `${out}/audio/${id}-${bus}.wav`,
          Buffer.from(
            await first.page.evaluate(
              ([id, bus]) =>
                window.motion.sound(id, {
                  music: 0,
                  interface: 0,
                  rhythm: 0,
                  [bus]: 0.85,
                }),
              [id, bus],
            ),
            "base64",
          ),
        );
    const silent = `${out}/${target}-muted.mp4`;
    // `--sound-only` keeps the finished pictures and puts new sound under them.
    if (has("sound-only"))
      await run("ffmpeg", [
        "-y",
        "-i",
        `${out}/${target}.mp4`,
        "-map",
        "0:v",
        "-c:v",
        "copy",
        silent,
      ]);
    else
      await run("ffmpeg", [
        "-y",
        ...pictures(),
        "-vf",
        COLOUR,
        "-an",
        ...H264,
        "-crf",
        "17",
        "-fps_mode",
        "cfr",
        "-r",
        String(FPS),
        "-frames:v",
        String(order.length),
        silent,
      ]);
    await run("ffmpeg", [
      "-y",
      "-i",
      silent,
      "-i",
      wav,
      "-map",
      "0:v",
      "-map",
      "1:a",
      "-c:v",
      "copy",
      "-c:a",
      "aac",
      "-b:a",
      "256k",
      "-ar",
      "48000",
      "-ac",
      "2",
      "-movflags",
      "+faststart",
      `${out}/${target}.mp4`,
    ]);
    await mkdir(`${out}/posters`, { recursive: true });
    await run("ffmpeg", [
      "-y",
      "-i",
      pathOf(format, frames[poster]),
      "-q:v",
      "2",
      `${out}/posters/${target}.jpg`,
    ]);
    if (id === "master" && option("voice", null)) {
      // The recording begins at 0:00. Music and tones step back while someone speaks.
      await run("ffmpeg", [
        "-y",
        "-i",
        silent,
        "-i",
        wav,
        "-i",
        resolve(option("voice")),
        "-filter_complex",
        `[2:a]aresample=48000,aformat=channel_layouts=stereo,apad,atrim=0:${order.length / FPS},asplit[key][voice];[1:a][key]sidechaincompress=threshold=0.03:ratio=6:attack=20:release=400[bed];[bed][voice]amix=inputs=2:normalize=0,alimiter=limit=0.9[a]`,
        "-map",
        "0:v",
        "-map",
        "[a]",
        "-c:v",
        "copy",
        "-c:a",
        "aac",
        "-b:a",
        "256k",
        "-ar",
        "48000",
        "-movflags",
        "+faststart",
        `${out}/${target}-voiceover.mp4`,
      ]);
    }
    if (id !== "master") await rm(silent);
    console.log(
      `${target}.mp4: ${order.length} frames, ${((await stat(`${out}/${target}.mp4`)).size / 1e6).toFixed(1)} MB`,
    );
  }
}
await first.browser.close();
await server.close();
process.exit(0);
