// Looks at every exported file: size, length, frame count, frame rate, sound, black pictures and stuck pictures.
// Usage: node build/motion/validate.mjs [folder]
import { spawn } from "node:child_process";
import { readdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

const folder = resolve(process.argv[2] ?? "motion-out");
const run = (command, list) =>
  new Promise((done) => {
    const child = spawn(command, list);
    let text = "";
    child.stdout.on("data", (part) => (text += part));
    child.stderr.on("data", (part) => (text += part));
    child.on("close", (code) => done({ code, text }));
  });
const EXPECTED = {
  "execution-lab-master-60fps.mp4": [1920, 1080, 7200, true],
  "execution-lab-master-60fps-muted.mp4": [1920, 1080, 7200, false],
  "execution-lab-introduction.mp4": [1920, 1080, 3600, true],
  "execution-lab-trailer-30s.mp4": [1920, 1080, 1800, true],
  "execution-lab-ad-15s.mp4": [1920, 1080, 900, true],
  "execution-lab-vertical.mp4": [1080, 1920, 3600, true],
  "execution-lab-square.mp4": [1080, 1080, 1800, true],
};
const LOOPS = {
  "execution-lab-hero-loop": 600,
  "korean-backdash": 732,
  "backdash-mistakes": 696,
  "finger-simulation": 446,
  "electric-wind-god-fist": 610,
  "frame-analysis": 480,
  wavedash: 456,
  "rhythm-training": 396,
  "replay-comparison": 576,
  "keyboard-input": 396,
  "controller-showcase": 492,
};
for (const [name, frames] of Object.entries(LOOPS))
  for (const type of ["webm", "mp4"])
    EXPECTED[`loops/${name}.${type}`] = [1280, 720, frames, false];

// The large masters are only there when someone asked for them.
const here = await readdir(folder);
for (const [name, size] of [
  ["execution-lab-master-60fps-1440p.mp4", [2560, 1440]],
  ["execution-lab-master-60fps-2160p.mp4", [3840, 2160]],
])
  if (here.includes(name)) EXPECTED[name] = [...size, 7200, true];

const rows = [];
let failures = 0;
const files = Object.entries(EXPECTED);
const check = async ([name, [width, height, frames, hasSound]]) => {
  const path = `${folder}/${name}`;
  const probe = await run("ffprobe", [
    "-v",
    "error",
    "-count_packets",
    "-show_streams",
    "-show_format",
    "-of",
    "json",
    path,
  ]);
  if (probe.code) {
    failures++;
    rows.push([
      name,
      "missing",
      "",
      "",
      "",
      "",
      probe.text.trim().slice(0, 80),
    ]);
    return;
  }
  const { streams, format } = JSON.parse(probe.text);
  const video = streams.find((item) => item.codec_type === "video");
  const audio = streams.find((item) => item.codec_type === "audio");
  // Reads every picture, so a broken one is found too.
  const { text } = await run("ffmpeg", [
    "-hide_banner",
    "-nostats",
    "-v",
    "info",
    "-i",
    path,
    "-vf",
    "blackdetect=d=0.25:pix_th=0.06:pic_th=0.999,freezedetect=n=0.0001:d=2.5",
    "-an",
    "-f",
    "null",
    "-",
  ]);
  const decoded = Number([...text.matchAll(/frame=\s*(\d+)/g)].at(-1)?.[1]);
  const black = [
    ...text.matchAll(/black_start:([\d.]+) black_end:([\d.]+)/g),
  ].map(([, from, to]) => `${from}-${to}`);
  const stuck = [...text.matchAll(/freeze_start: ([\d.]+)/g)].map(
    ([, from]) => from,
  );
  const errors = (text.match(/error|corrupt|invalid/gi) ?? []).length;
  const problems = [
    video.width !== width || video.height !== height ? "size" : "",
    Number(video.nb_read_packets) !== frames || decoded !== frames
      ? `frames ${video.nb_read_packets}/${decoded}`
      : "",
    video.avg_frame_rate !== "60/1" || video.r_frame_rate !== "60/1"
      ? `rate ${video.avg_frame_rate}`
      : "",
    Boolean(audio) !== hasSound ? "sound" : "",
    audio && (audio.sample_rate !== "48000" || audio.channels !== 2)
      ? "sound format"
      : "",
    audio && Math.abs(Number(audio.duration) - frames / 60) > 0.05
      ? `sound length ${audio.duration}`
      : "",
    errors ? "errors" : "",
    // The film begins and ends in darkness. Anywhere else a black picture is a mistake.
    black.some(
      (item) =>
        Number(item.split("-")[0]) > 0.5 &&
        Number(item.split("-")[1]) < frames / 60 - 0.5,
    )
      ? "black"
      : "",
  ].filter(Boolean);
  if (problems.length) failures++;
  rows.push([
    name,
    `${video.width}×${video.height}`,
    `${decoded} frames`,
    `${(decoded / 60).toFixed(2)} s`,
    `${video.codec_name}${audio ? ` + ${audio.codec_name}` : ""}`,
    `${(format.size / 1e6).toFixed(1)} MB`,
    problems.join(", ") || "ok",
    black.length ? `dark ${black.join(" ")}` : "",
    stuck.length ? `still from ${stuck.join(" ")}` : "",
  ]);
};
const queue = [...files];
await Promise.all(
  [0, 1, 2].map(async () => {
    for (let next = queue.shift(); next; next = queue.shift())
      await check(next);
  }),
);
rows.sort((a, b) => a[0].localeCompare(b[0]));
for (const row of rows) console.log(row.filter(Boolean).join("  |  "));
const posters = (await readdir(`${folder}/loops`).catch(() => [])).filter(
  (name) => name.endsWith(".webp"),
);
console.log(`${posters.length} loop posters, ${failures} problems`);
await writeFile(
  `${folder}/validation.txt`,
  `${rows.map((row) => row.filter(Boolean).join("  |  ")).join("\n")}\n${posters.length} loop posters, ${failures} problems\n`,
);
process.exit(failures ? 1 : 0);
