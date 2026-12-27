import { FRAME_MS } from "@/engine/timing/constants";
import { C } from "../data/colours";
import { TARGET_PUNCH } from "../data/fixtures";
import {
  ground,
  letterCap,
  line,
  round,
  tag,
  text,
  withAlpha,
} from "../kit/draw";
import { smallPrint } from "../kit/lane";
import { statement, title } from "../kit/panels";
import type { MotionScene, Rect, Stage } from "../engine/scene";
import type { Cue } from "../engine/sound";
import { clamp, easeInOut, easeOut, lerp, span, window } from "../engine/time";

const SAME_AT = 196;
const GUIDES_AT = 300;
const LAST_AT = 420;
const LENGTH = 480;

const heading = (
  stage: Stage,
): { x: number; y: number; size: number; width: number } =>
  stage.format === "wide"
    ? { x: 100, y: 170, size: 116, width: 1720 }
    : stage.format === "tall"
      ? { x: 60, y: 300, size: 116, width: 960 }
      : { x: 50, y: 120, size: 84, width: 980 };

/** Onsets of the keys in frames, for one round. Uneven, as the moves are. */
const PATTERNS = [
  {
    name: "Korean backdash",
    keys: [
      ["S", 0, 2],
      ["D", 4, 6],
    ],
    cycle: 17,
  },
  {
    name: "Electric",
    keys: [
      ["D", 0, 1],
      ["S", 2, 9],
      ["D + I", 4, 9],
    ],
    cycle: 34,
  },
] as const;
const COLOURS: Record<string, string> = {
  S: C.turquoise,
  D: C.ivory,
  "D + I": C.attack,
};
const SPEEDS = [0.25, 0.5, 0.75, 1] as const;
const SPEED_LENGTH = (SAME_AT - 8) / SPEEDS.length;
/** Where the pattern is: every speed goes on from where the last one stopped. */
const beatAt = (frame: number): number =>
  SPEEDS.reduce(
    (sum, speed, index) =>
      sum + clamp(frame - 6 - index * SPEED_LENGTH, 0, SPEED_LENGTH) * speed,
    0,
  );
const rhythm = (stage: Stage, frame: number): void => {
  const { c, W, format } = stage;
  const alpha = window(frame, 0, SAME_AT, 8, 8);
  if (alpha <= 0) return;
  c.save();
  c.globalAlpha = alpha;
  const isWide = format === "wide";
  title(
    stage,
    ["Every move has its own rhythm."],
    frame,
    4,
    SAME_AT,
    heading(stage),
  );
  const now = beatAt(frame);
  const speed = Math.min(
    3,
    Math.max(0, Math.floor((frame - 6) / SPEED_LENGTH)),
  );
  const left = isWide ? 100 : 60;
  const w = W - 2 * left;
  const top = isWide ? 300 : format === "tall" ? 560 : 230;
  const step = isWide ? 290 : format === "tall" ? 420 : 300;
  PATTERNS.forEach((pattern, index) => {
    const y = top + index * step;
    text(c, pattern.name, left, y, { size: 48, weight: 600, color: C.muted });
    const h = format === "tall" ? 220 : 170;
    round(c, { x: left, y: y + 24, w, h }, 8, C.panel);
    const cell = w / 68;
    for (let round_ = 0; round_ * pattern.cycle < 68; round_++)
      for (const [key, from, to] of pattern.keys) {
        const [a, b] = [
          round_ * pattern.cycle + from,
          Math.min(68, round_ * pattern.cycle + to),
        ];
        const isOn = now % 68 >= a && now % 68 < b + 1;
        const slot = {
          x: left + a * cell + 1,
          y: y + 24 + h * (key === "S" ? 0.1 : 0.53),
          w: (b - a) * cell - 2,
          h: h * 0.37,
        };
        round(c, slot, 5, isOn ? COLOURS[key] : withAlpha(COLOURS[key], 0.35));
        const size = Math.min(
          slot.h * 0.72,
          slot.w * (key.length > 1 ? 0.34 : 0.9),
        );
        if (size > 14)
          text(c, key, slot.x + slot.w / 2, slot.y + slot.h / 2 + 2, {
            size,
            align: "center",
            base: "middle",
            color: isOn ? C.ink : C.ivory,
            alpha: isOn ? 1 : 0.8,
          });
      }
    line(
      c,
      [
        [left + (now % 68) * cell, y + 14],
        [left + (now % 68) * cell, y + 34 + h],
      ],
      C.ivory,
      5,
    );
  });
  const y = isWide ? 960 : format === "tall" ? 1480 : 930;
  SPEEDS.forEach((value, index) => {
    const size = isWide ? 160 : 180;
    round(
      c,
      { x: W / 2 + (index - 2) * (size + 16) + 8, y: y - 50, w: size, h: 90 },
      8,
      index === speed ? C.turquoise : C.panel,
    );
    text(
      c,
      `${value * 100}%`,
      W / 2 + (index - 2) * (size + 16) + 8 + size / 2,
      y - 2,
      {
        size: 52,
        align: "center",
        base: "middle",
        color: index === speed ? C.ink : C.muted,
      },
    );
  });
  c.restore();
};

/** Two presses in one frame. They do not have to touch the key at the same moment. */
const PRESSES = [
  { key: "D", ms: TARGET_PUNCH * FRAME_MS + 3.2, color: C.turquoise },
  { key: "I", ms: TARGET_PUNCH * FRAME_MS + 11.6, color: C.attack },
] as const;
const same = (stage: Stage, frame: number): void => {
  const { c, W, format } = stage;
  const alpha = window(frame, SAME_AT, GUIDES_AT, 8, 8);
  if (alpha <= 0) return;
  c.save();
  c.globalAlpha = alpha;
  title(
    stage,
    format === "wide"
      ? ["Same frame, different millisecond."]
      : ["Same frame,", "different millisecond."],
    frame,
    SAME_AT + 2,
    GUIDES_AT,
    heading(stage),
  );
  const zoom = easeInOut(span(frame, SAME_AT + 4, SAME_AT + 32));
  const box: Rect =
    format === "wide"
      ? { x: 100, y: 340, w: 1720, h: 420 }
      : format === "tall"
        ? { x: 60, y: 720, w: 960, h: 520 }
        : { x: 50, y: 370, w: 980, h: 340 };
  const start = TARGET_PUNCH * FRAME_MS;
  // One frame grows until its milliseconds can be read.
  const from = lerp(start - FRAME_MS * 6, start - 1.6, zoom);
  const to = lerp(start + FRAME_MS * 6, start + FRAME_MS + 1.6, zoom);
  const x = (ms: number): number => box.x + ((ms - from) / (to - from)) * box.w;
  round(c, box, 8, C.panel);
  c.save();
  c.beginPath();
  c.rect(box.x, box.y - 90, box.w, box.h + 170);
  c.clip();
  c.fillStyle = withAlpha(C.turquoise, 0.16);
  c.fillRect(x(start), box.y, x(start + FRAME_MS) - x(start), box.h);
  for (let index = 5; index < 20; index++)
    line(
      c,
      [
        [x(index * FRAME_MS), box.y],
        [x(index * FRAME_MS), box.y + box.h],
      ],
      index === TARGET_PUNCH || index === TARGET_PUNCH + 1
        ? C.turquoise
        : C.line,
      4,
    );
  for (let ms = 0; ms <= 16; ms++)
    line(
      c,
      [
        [x(start + ms), box.y + box.h - (ms % 5 ? 16 : 34)],
        [x(start + ms), box.y + box.h],
      ],
      C.line,
      3,
      zoom,
    );
  PRESSES.forEach(({ key, ms, color }, index) => {
    const show = easeOut(
      span(frame, SAME_AT + 28 + index * 14, SAME_AT + 40 + index * 14),
    );
    line(
      c,
      [
        [x(ms), box.y + box.h],
        [x(ms), box.y + box.h - (box.h - 160) * show],
      ],
      color,
      7,
      show,
    );
    letterCap(c, { x: x(ms) - 54, y: box.y + 34, w: 108, h: 108 }, key, {
      state: "on",
      tone: color,
      alpha: show,
    });
    text(c, `${(ms - start).toFixed(1)} ms`, x(ms) + 18, box.y + box.h - 60, {
      size: 52,
      color,
      alpha: show,
    });
  });
  c.restore();
  tag(c, `Frame ${TARGET_PUNCH}`, x(start + FRAME_MS / 2), box.y - 34, 40, {
    fill: C.turquoise,
    ink: C.ink,
    align: "center",
    alpha: zoom,
  });
  text(
    c,
    format === "wide"
      ? "The app keeps the exact time of each press, and the frame it falls into."
      : "The app keeps both for every press.",
    W / 2,
    box.y + box.h + (format === "tall" ? 100 : 90),
    {
      size: format === "wide" ? 50 : 46,
      weight: 600,
      align: "center",
      color: C.muted,
      alpha: easeOut(span(frame, SAME_AT + 50, SAME_AT + 62)),
    },
  );
  c.restore();
};

const MODES = [
  {
    name: "Timing on",
    note: "Order and frames are checked.",
    isChecked: true,
    isShown: true,
  },
  {
    name: "Timing off",
    note: "Only the order counts.",
    isChecked: false,
    isShown: true,
  },
  {
    name: "Guidance hidden",
    note: "You play from memory.",
    isChecked: true,
    isShown: false,
  },
] as const;
const guides = (stage: Stage, frame: number): void => {
  const { c, W, format } = stage;
  const alpha = window(frame, GUIDES_AT, LAST_AT, 8, 8);
  if (alpha <= 0) return;
  c.save();
  c.globalAlpha = alpha;
  const isWide = format === "wide";
  title(
    stage,
    ["Start slow. Then let go of the help."],
    frame,
    GUIDES_AT + 2,
    LAST_AT,
    { ...heading(stage), size: isWide ? 104 : format === "tall" ? 84 : 66 },
  );
  const gap = 36;
  const w = isWide ? (W - 200 - 2 * gap) / 3 : W - 120;
  const h = isWide ? 540 : format === "tall" ? 370 : 262;
  const top = isWide ? 300 : format === "tall" ? 420 : 190;
  MODES.forEach((mode, index) => {
    const show = easeOut(
      span(frame, GUIDES_AT + 6 + index * 14, GUIDES_AT + 22 + index * 14),
    );
    const box = {
      x: (isWide ? 100 : 60) + (isWide ? index * (w + gap) : 0),
      y: top + (isWide ? 0 : index * (h + 26)) + (1 - show) * 40,
      w,
      h,
    };
    c.save();
    c.globalAlpha *= show;
    round(c, box, 10, C.raised);
    text(c, mode.name, box.x + 30, box.y + 74, {
      size: 62,
      color: mode.isChecked ? C.turquoise : C.ivory,
    });
    text(c, mode.note, box.x + 30, box.y + 124, {
      size: 40,
      weight: 600,
      color: C.muted,
    });
    const [sy, sh] = [box.y + 156, h - 190];
    const cell = (w - 60) / 12;
    round(c, { x: box.x + 30, y: sy, w: w - 60, h: sh }, 8, C.panel);
    if (mode.isShown && mode.isChecked)
      for (let tick = 0; tick <= 12; tick++)
        line(
          c,
          [
            [box.x + 30 + tick * cell, sy],
            [box.x + 30 + tick * cell, sy + sh],
          ],
          C.line,
          1.5,
          0.7,
        );
    for (const [key, at, long] of [
      ["S", 2, 2],
      ["D", 5, 2],
      ["S", 9, 2],
    ] as const) {
      const slot = {
        x: box.x + 30 + at * cell,
        y: sy + sh * 0.26,
        w: long * cell,
        h: sh * 0.48,
      };
      if (!mode.isShown) round(c, slot, 7, undefined, C.raised, 3);
      else {
        round(c, slot, 7, COLOURS[key]);
        text(c, key, slot.x + slot.w / 2, slot.y + slot.h / 2 + 3, {
          size: Math.min(54, slot.h * 0.7),
          align: "center",
          base: "middle",
          color: C.ink,
        });
      }
    }
    c.restore();
  });
  c.restore();
};

export const rhythmTraining: MotionScene = {
  id: "rhythm",
  title: "Rhythm and timing",
  length: LENGTH,
  draw: (frame, stage) => {
    ground(stage);
    rhythm(stage, frame);
    same(stage, frame);
    guides(stage, frame);
    smallPrint(stage, "Sample values", window(frame, SAME_AT + 8, GUIDES_AT));
    statement(
      stage,
      ["Learn the timing.", { t: "Build the rhythm.", color: C.turquoise }],
      frame,
      LAST_AT,
      LENGTH,
    );
  },
  cues: (): Cue[] => {
    const keys: Cue[] = [];
    // Each press sounds at the frame where the line reaches it, whatever the speed.
    const [{ keys: beats, cycle }] = PATTERNS;
    for (let frame = 7; frame < SAME_AT - 4; frame++)
      for (const [key, from] of beats) {
        const [before, now] = [beatAt(frame - 1) - from, beatAt(frame) - from];
        if (Math.floor(now / cycle) > Math.floor(before / cycle))
          keys.push({
            at: frame,
            sound: key === "S" ? "mid" : "high",
            gain: 0.8,
          });
      }
    return [
      ...keys,
      { at: SAME_AT + 4, sound: "air", gain: 0.5 },
      { at: SAME_AT + 28, sound: "mid" },
      { at: SAME_AT + 42, sound: "high" },
      ...[6, 20, 34].map((at): Cue => ({ at: GUIDES_AT + at, sound: "tick" })),
      { at: LAST_AT + 4, sound: "rise" },
    ];
  },
};
