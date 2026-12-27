import { FRAME_MS } from "@/engine/timing/constants";
import { MISTAKE_NAMES } from "@/engine/coaching/explain";
import type { MistakeCode } from "@/types/result";
import type { RelInput } from "@/types/input";
import { C } from "../data/colours";
import {
  ACTUAL_PUNCH,
  LATE_FRAMES,
  LATE_MS,
  TARGET_PUNCH,
  take,
  type FixtureId,
} from "../data/fixtures";
import { arrow, ground, line, round, tag, text } from "../kit/draw";
import { inputCues, lane, rateTag, smallPrint } from "../kit/lane";
import { fighterPicture, person, sideOn, statement } from "../kit/panels";
import { stepTiles } from "../kit/press";
import type { MotionScene, Rect, Stage } from "../engine/scene";
import type { Cue } from "../engine/sound";
import { TimeMap, easeOut, span, window } from "../engine/time";
import { tilesOf } from "./s07Electric";

const FIND_AT = 300;
const STEP_AT = 392;
const LIST_AT = 476;
const LAST_AT = 540;
const LENGTH = 600;
const ROWS: readonly RelInput[] = ["down", "fwd", "2"];

/** The same replay, slower every time, until it moves one frame at a time. */
const map = new TimeMap([
  [0, 0],
  [56, 56],
  [56.001, 2],
  [104, 26],
  [104.001, 4],
  [176, 22],
  [176.001, 8],
  [246, 14.9],
  [FIND_AT, 14.9],
  [STEP_AT, 14.9],
  // Frame steps: each jump takes no time and is then held near the end of its frame, so its inputs are visible.
  ...[11, 12, 13, 14].flatMap((frame, index): [number, number][] => [
    [STEP_AT + 0.001 + index * 18, frame + 0.9],
    [STEP_AT + (index + 1) * 18, frame + 0.9],
  ]),
  [LIST_AT, 14.9],
  [LAST_AT, 14.9],
  [LAST_AT + 0.001, 10],
  [LENGTH, 40],
]);
const SPEEDS = [
  { at: 0, name: "100%" },
  { at: 56, name: "50%" },
  { at: 104, name: "25%" },
  { at: 176, name: "10%" },
  { at: 246, name: "Pause" },
  { at: STEP_AT, name: "Step" },
] as const;
/** Some of the mistakes the app can name, in its own words. */
const MISTAKES: readonly MistakeCode[] = [
  "attackLate",
  "attackEarly",
  "missingDiagonal",
  "missingNeutral",
  "releasedAnchor",
  "overlap",
  "releasedEarly",
  "tooSlow",
];

interface Side {
  id: FixtureId;
  name: string;
  note: string;
  color: string;
}
const SIDES: readonly [Side, Side] = [
  { id: "late", name: "Your inputs", note: "Sample attempt", color: C.ivory },
  {
    id: "electric",
    name: "The correct inputs",
    note: "Reference",
    color: C.turquoise,
  },
];

export const replay: MotionScene = {
  id: "replay",
  title: "Replay next to the correct inputs",
  length: LENGTH,
  draw: (frame, stage: Stage) => {
    const { c, W, H, format } = stage;
    const isWide = format === "wide";
    const t = map.at(frame);
    ground(stage);
    const half = W / 2;
    const height = isWide ? 540 : format === "tall" ? 700 : 420;
    SIDES.forEach(({ id, name, note, color }, index) => {
      const sample = take(id);
      const rect: Rect = { x: index * half, y: 0, w: half, h: height };
      const isHit = index === 1;
      fighterPicture(stage, rect, {
        camera: sideOn(
          sample.view(t).x + 0.1,
          isWide ? 2.75 : format === "tall" ? 3.2 : 2.9,
          { middle: isWide ? 1.02 : 1.15 },
        ),
        people: [
          person("zaid", sample, t, { electric: isHit ? "electric" : "none" }),
        ],
        look: { dim: isHit ? 0 : 0.35 },
        shade: 0.9,
      });
      const nameSize = isWide ? 66 : 50;
      text(c, name, rect.x + 40, isWide ? 82 : format === "tall" ? 210 : 62, {
        size: nameSize,
        color,
      });
      tag(
        c,
        note,
        rect.x + 42,
        isWide ? 126 : format === "tall" ? 256 : 100,
        26,
        { fill: C.panel },
      );
      const size = isWide ? 74 : format === "tall" ? 82 : 60;
      stepTiles(
        c,
        rect.x + half / 2,
        height - size * 1.42 - 14,
        size,
        tilesOf(sample, t, {
          from: 8,
          to: index ? 13 : 15,
          wrong: index ? undefined : ACTUAL_PUNCH,
        }),
      );
    });
    line(
      c,
      [
        [half, 0],
        [half, height],
      ],
      C.line,
      4,
    );

    // Both attempts on one ruler with one cursor.
    const [left, w] = isWide ? [60, 1270] : [40, W - 80];
    const laneH = isWide ? 220 : format === "tall" ? 250 : 175;
    const top = height + (isWide ? 34 : format === "tall" ? 60 : 30);
    const found = window(frame, FIND_AT, 9999);
    const range = { from: 6, to: 20 };
    const marks = (index: number): Parameters<typeof lane>[3]["marks"] =>
      found > 0
        ? [
            index
              ? {
                  frame: TARGET_PUNCH,
                  color: C.turquoise,
                  isCell: true,
                  alpha: found,
                }
              : {
                  frame: ACTUAL_PUNCH,
                  color: C.wrong,
                  isCell: true,
                  alpha: found,
                },
          ]
        : [];
    SIDES.forEach(({ id }, index) =>
      lane(
        c,
        { x: left, y: top + index * (laneH + 14), w, h: laneH },
        take(id),
        { ...range, now: t, rows: ROWS, marks: marks(index) },
      ),
    );

    const speed = SPEEDS.findLast((item) => frame >= item.at)!;
    const panel: Rect = isWide
      ? { x: 1380, y: top + 34, w: 480, h: 420 }
      : {
          x: 40,
          y: top + 2 * laneH + 40,
          w: W - 80,
          h: format === "tall" ? 460 : 190,
        };
    const finding = window(frame, FIND_AT, LIST_AT, 10, 8);
    if (frame < FIND_AT) {
      // The way down to a single frame.
      const alpha = window(frame, 0, FIND_AT, 6, 8);
      SPEEDS.slice(0, 5).forEach((item, index) => {
        const isOn = item === speed;
        const box = isWide
          ? { x: panel.x, y: panel.y + index * 84, w: panel.w, h: 72 }
          : {
              x: panel.x + index * ((panel.w + 12) / 5),
              y: panel.y,
              w: (panel.w + 12) / 5 - 12,
              h: format === "tall" ? 130 : 100,
            };
        c.save();
        c.globalAlpha = alpha;
        round(c, box, 8, isOn ? C.turquoise : C.panel);
        text(c, item.name, box.x + box.w / 2, box.y + box.h / 2 + 3, {
          size: 48,
          align: "center",
          base: "middle",
          color: isOn ? C.ink : C.muted,
        });
        c.restore();
      });
      if (format === "tall")
        text(c, "Slow it down.", W / 2, panel.y + 270, {
          size: 116,
          align: "center",
          alpha,
        });
    }
    if (finding > 0 && frame < LIST_AT) {
      c.save();
      c.globalAlpha = finding;
      round(c, panel, 10, C.raised);
      const isFlat = format === "square";
      const s = isWide ? 60 : isFlat ? 44 : 80;
      const [px, py] = [panel.x + 34, panel.y + (isFlat ? 66 : 84)];
      const drawRow = (
        label: string,
        x: number,
        y: number,
        isTogether: boolean,
        color: string,
      ): void => {
        text(c, label, x, y, { size: s * 0.72, weight: 600, color: C.muted });
        const at = x + s * 3.3;
        arrow(c, at, y - s * 0.24, s * 0.95, 45, C.turquoise);
        text(c, isTogether ? "+" : "then", at + s * 1.15, y, {
          size: s * (isTogether ? 0.9 : 0.5),
          align: "center",
          color: C.muted,
        });
        text(c, "2", at + s * 1.75, y, { size: s, color });
      };
      drawRow("Needed", px, py, true, C.attack);
      drawRow(
        "Pressed",
        isFlat ? px + 480 : px,
        isFlat ? py : py + s * 1.45,
        false,
        C.wrong,
      );
      text(c, `${LATE_FRAMES} frames late`, px, py + s * (isFlat ? 1.9 : 3.2), {
        size: s * 1.15,
        color: C.wrong,
      });
      text(
        c,
        `${LATE_MS.toFixed(1)} ms`,
        isFlat ? px + 480 : px,
        py + s * (isFlat ? 1.9 : 4.2),
        { size: s * 0.8, color: C.ivory },
      );
      if (frame >= STEP_AT && !isFlat)
        tag(
          c,
          `Frame ${Math.floor(t + 1e-6)}, ${(Math.floor(t + 1e-6) * FRAME_MS).toFixed(1)} ms`,
          px,
          py + s * 5,
          34,
          { fill: C.panel, edge: C.turquoise, ink: C.turquoise },
        );
      c.restore();
    }
    if (frame >= LIST_AT && frame < LAST_AT) {
      const alpha = window(frame, LIST_AT, LAST_AT, 8, 8);
      const across = isWide ? 1 : format === "square" ? 3 : 2;
      const rowH = isWide ? 50 : format === "tall" ? 96 : 58;
      MISTAKES.forEach((code, index) => {
        const show =
          easeOut(span(frame, LIST_AT + index * 3, LIST_AT + 10 + index * 3)) *
          alpha;
        const cw = panel.w / across;
        const box = {
          x: panel.x + (index % across) * cw,
          y: panel.y - 14 + Math.floor(index / across) * (rowH + 6),
          w: cw - 10,
          h: rowH,
        };
        c.save();
        c.globalAlpha = show;
        round(c, box, 6, index ? C.panel : C.wrong);
        text(c, MISTAKE_NAMES[code], box.x + 18, box.y + rowH / 2 + 2, {
          size: Math.min(rowH * 0.64, format === "square" ? 32 : 46),
          weight: 600,
          base: "middle",
          color: index ? C.ivory : C.ink,
        });
        c.restore();
      });
    }
    rateTag(
      c,
      W - 24,
      isWide ? 44 : format === "tall" ? 330 : 150,
      map.rateAt(frame) > 2 ? 1 : map.rateAt(frame),
      28,
      "right",
      frame < LAST_AT ? 1 : 0,
    );
    smallPrint(stage, "Sample data", frame < LAST_AT ? 0.9 : 0);
    if (frame >= LAST_AT) {
      c.save();
      c.globalAlpha = 0.9 * easeOut(span(frame, LAST_AT, LAST_AT + 12));
      ground(stage);
      c.restore();
      statement(
        stage,
        [
          "Find the mistake.",
          "Understand it.",
          { t: "Fix it.", color: C.turquoise },
        ],
        frame,
        LAST_AT + 2,
        LENGTH,
        isWide ? 430 : H * 0.42,
        isWide ? 160 : 136,
      );
    }
  },
  cues: (): Cue[] => [
    ...[56, 104, 176].map((at): Cue => ({
      at: at - 3,
      sound: "air",
      gain: 0.45,
    })),
    ...inputCues(take("late"), map, { to: FIND_AT, gain: 0.8 }),
    { at: 246, sound: "tick", gain: 1.4 },
    { at: FIND_AT, sound: "knock" },
    ...[0, 1, 2, 3].map((index): Cue => ({
      at: STEP_AT + index * 18,
      sound: "count",
    })),
    ...MISTAKES.map((_, index): Cue => ({
      at: LIST_AT + index * 3,
      sound: "tick",
      gain: 0.6,
    })),
    { at: LAST_AT + 26, sound: "bell", gain: 0.8 },
  ],
};
