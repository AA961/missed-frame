import { FRAME_MS } from "@/engine/timing/constants";
import { C } from "../data/colours";
import { take } from "../data/fixtures";
import { ground, headline, line, tag, text } from "../kit/draw";
import { heroPicture, person, sideOn } from "../kit/panels";
import type { MotionScene, Rect, Stage } from "../engine/scene";
import type { Cue } from "../engine/sound";
import { easeIn, easeInOut, easeOut, lerp, span, window } from "../engine/time";

const LENGTH = 360;
const TARGET = 12;
const ACTUAL = 13;
const BACK_AT = 180;

/** The band under the stage where the ruler comes to rest. */
const bandOf = ({ W, H, format }: Stage): Rect => {
  const h = format === "wide" ? 330 : format === "tall" ? 470 : 300;
  return { x: 0, y: H - h - (format === "tall" ? 130 : 0), w: W, h };
};

/** A clock, one line, and the single frame between an attempt and the move. */
const strip = (stage: Stage, frame: number): void => {
  const { c, W, H, format } = stage;
  const isWide = format === "wide";
  const band = bandOf(stage);
  // One column of the ruler grows until a single simulation frame fills the middle of the picture.
  const zoom = easeInOut(span(frame, 78, 138));
  const back = easeInOut(span(frame, BACK_AT, BACK_AT + 50));
  const rush = easeIn(span(frame, 322, LENGTH));
  const near = isWide ? 620 : 560;
  const cell = lerp(
    lerp(lerp(26, near, zoom), isWide ? 200 : 150, back),
    near * 9,
    rush,
  );
  const middle = lerp(lerp(W / 2, isWide ? 600 : W * 0.38, back), W / 2, rush);
  const y = lerp(lerp(H * 0.5, band.y + band.h * 0.47, back), H / 2, rush);
  const height = lerp(lerp(90, 300, zoom), 130, back) * lerp(1, 10, rush);
  const x = (value: number): number => middle + (value - TARGET - 0.5) * cell;
  const spread = easeOut(span(frame, 36, 80)) * (W / 2 + 60);
  const start = window(frame, 0, 9999, 26);
  const grow = easeOut(span(frame, 44, 80));

  c.save();
  c.beginPath();
  c.rect(W / 2 - spread, 0, frame > BACK_AT ? W * 2 : spread * 2, H);
  c.clip();
  for (
    let value = Math.floor(TARGET - W / cell);
    value <= TARGET + W / cell;
    value++
  ) {
    const at = x(value);
    if (at < -cell || at > W + cell) continue;
    const isFive = value % 5 === 0;
    const length = height * (isFive ? 1 : lerp(0.62, 1, Math.max(zoom, back)));
    line(
      c,
      [
        [at, y - length / 2],
        [at, y + length / 2],
      ],
      C.line,
      isFive ? 4 : 2.5,
      grow,
    );
    if (cell > 90 && cell < near * 1.5)
      text(c, String(value), at + 12, y - height / 2 + 30, {
        size: 28,
        weight: 600,
        color: C.muted,
        alpha: Math.max(zoom, back) * 0.8 * (1 - rush),
      });
  }
  c.restore();

  const target = easeOut(span(frame, 148, 164));
  const actual = easeOut(span(frame, 196, 212));
  if (zoom > 0) {
    c.save();
    c.globalAlpha = zoom * lerp(0.2, 0.42, target);
    c.fillStyle = C.turquoise;
    c.fillRect(x(TARGET), y - height / 2, cell, height);
    c.restore();
    line(
      c,
      [
        [x(TARGET), y - height / 2],
        [x(TARGET), y + height / 2],
      ],
      C.turquoise,
      7,
      zoom,
    );
    line(
      c,
      [
        [x(TARGET + 1), y - height / 2],
        [x(TARGET + 1), y + height / 2],
      ],
      C.turquoise,
      7,
      zoom * (1 - back),
    );
  }
  // The opening line, before there is a ruler.
  line(
    c,
    [
      [W / 2, H / 2 - H * 0.36 * start * (1 - zoom)],
      [W / 2, H / 2 + H * 0.36 * start * (1 - zoom)],
    ],
    C.turquoise,
    6,
    1 - zoom,
  );

  if (actual > 0 && rush < 0.2) {
    const mark = x(ACTUAL);
    c.save();
    c.globalAlpha = actual * 0.42;
    c.fillStyle = C.wrong;
    c.fillRect(mark, y - height / 2, cell, height);
    c.restore();
    line(
      c,
      [
        [mark, y + height / 2],
        [mark, y + height / 2 - (height + 16) * actual],
      ],
      C.wrong,
      8,
    );
    // The distance between the two is the whole story.
    const gap = easeOut(span(frame, 214, 234));
    const under = y + height / 2 + 26;
    line(
      c,
      [
        [x(TARGET), under],
        [lerp(x(TARGET), mark, gap), under],
      ],
      C.wrong,
      8,
      gap,
    );
    text(c, "1 frame late", x(TARGET), under + 52, {
      size: 46,
      color: C.wrong,
      alpha: gap,
    });
  }
  if (target > 0 && rush < 0.2)
    tag(
      c,
      "Needed",
      x(TARGET) + cell / 2,
      y - lerp(0, height / 2 + 34, back),
      lerp(50, 28, back),
      { fill: C.turquoise, ink: C.ink, align: "center", alpha: target },
    );
  if (actual > 0 && rush < 0.2)
    tag(c, "Pressed", x(ACTUAL) + cell / 2, y - height / 2 - 34, 28, {
      fill: C.wrong,
      ink: C.ink,
      align: "center",
      alpha: actual,
    });

  headline(
    c,
    ["1 frame"],
    W / 2,
    H / 2 - near * 0.24 - 66,
    { size: isWide ? 160 : 150, align: "center" },
    frame,
    94,
    184,
  );
  text(c, `${FRAME_MS.toFixed(2)} ms`, W / 2, H / 2 + near * 0.24 + 118, {
    size: 84,
    align: "center",
    color: C.turquoise,
    alpha: window(frame, 94, 184, 16, 10) * span(frame, 108, 120),
    isTabular: true,
  });
};

export const missingFrame: MotionScene = {
  id: "missing-frame",
  title: "The missing frame",
  length: LENGTH,
  draw: (frame, stage) => {
    const { c, W, format } = stage;
    ground(stage);
    const show = easeOut(span(frame, BACK_AT + 4, BACK_AT + 46));
    const isWide = format === "wide";
    const band = bandOf(stage);
    if (show > 0) {
      const attempt = take("oneLate");
      // The uppercut comes up at quarter speed, and there is no light around the fist.
      const t = lerp(12, 26, easeOut(span(frame, BACK_AT, BACK_AT + 100)));
      const height = isWide ? 2.5 : format === "tall" ? 5 : 3.5;
      c.save();
      c.globalAlpha = show;
      heroPicture(
        stage,
        { x: 0, y: 0, w: W, h: band.y },
        {
          camera: sideOn(attempt.view(20).x + (isWide ? -1.2 : 0), height, {
            middle: isWide ? 1.06 : format === "tall" ? 2.15 : 1.56,
          }),
          people: [person("zaid", attempt, t)],
        },
        { reach: 0.62 },
      );
      c.restore();
      c.fillStyle = C.panel;
      c.globalAlpha = show;
      c.fillRect(0, band.y, W, band.h);
      line(
        c,
        [
          [0, band.y],
          [W, band.y],
        ],
        C.line,
        2,
      );
      c.globalAlpha = 1;
    }
    strip(stage, frame);
    const { size, x, y } = isWide
      ? { size: 150, x: 90, y: 300 }
      : format === "tall"
        ? { size: 160, x: 60, y: 330 }
        : { size: 116, x: 44, y: 130 };
    headline(
      c,
      ["The difference", { t: "is one frame.", color: C.turquoise }],
      x,
      y,
      { size },
      frame,
      246,
      338,
      12,
      W - 2 * x,
    );
    // Through the frame into the app.
    const end = easeIn(span(frame, 340, LENGTH));
    if (end > 0) {
      c.save();
      c.globalAlpha = end;
      ground(stage);
      c.restore();
    }
  },
  cues: (): Cue[] => [
    ...[0, 24, 48, 72].map((at): Cue => ({ at, sound: "tick" })),
    { at: 4, sound: "swell", gain: 0.8 },
    { at: 78, sound: "air", gain: 0.8 },
    { at: 96, sound: "count" },
    { at: 148, sound: "mid" },
    { at: 184, sound: "air", gain: 0.6 },
    { at: 196, sound: "high" },
    { at: 214, sound: "knock", gain: 0.8 },
    { at: 248, sound: "low", gain: 0.6 },
    { at: 260, sound: "mid", gain: 0.6 },
    { at: 326, sound: "air", gain: 1.2 },
  ],
};
