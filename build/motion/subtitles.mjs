// Writes the subtitles and the script for a voice recording from app/motion/data/narration.ts.
// Usage: node build/motion/subtitles.mjs [folder]
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { NARRATION } from "../../app/motion/data/narration.ts";

const folder = resolve(process.argv[2] ?? "motion-out");
const two = (value) => String(value).padStart(2, "0");
const stamp = (seconds, comma) => {
  const ms = Math.round(seconds * 1000);
  return `${two(Math.floor(ms / 3600000))}:${two(Math.floor(ms / 60000) % 60)}:${two(Math.floor(ms / 1000) % 60)}${comma}${String(ms % 1000).padStart(3, "0")}`;
};
await mkdir(folder, { recursive: true });
await writeFile(
  `${folder}/execution-lab-subtitles.srt`,
  NARRATION.map(
    ({ from, to, text }, index) =>
      `${index + 1}\n${stamp(from, ",")} --> ${stamp(to, ",")}\n${text}\n`,
  ).join("\n"),
);
await writeFile(
  `${folder}/execution-lab-subtitles.vtt`,
  `WEBVTT\n\n${NARRATION.map(({ from, to, text }) => `${stamp(from, ".")} --> ${stamp(to, ".")}\n${text}\n`).join("\n")}`,
);
await writeFile(
  `${folder}/execution-lab-narration-script.md`,
  `# Narration, ${NARRATION.length} lines\n\nRead each line inside its time. Record one WAV file that begins at 0:00, then run\n\`node build/motion/export.mjs --only master --voice your-recording.wav\`.\n\n| From | To | Line |\n| --- | --- | --- |\n${NARRATION.map(({ from, to, text }) => `| ${stamp(from, ".").slice(3)} | ${stamp(to, ".").slice(3)} | ${text.replaceAll("\n", " ")} |`).join("\n")}\n`,
);
console.log(`${NARRATION.length} lines in ${folder}`);
