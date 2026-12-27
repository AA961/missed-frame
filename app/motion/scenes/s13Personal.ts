import { CHALLENGES } from "@/techniques/challenges";
import { C } from "../data/colours";
import { SPECS, take } from "../data/fixtures";
import { perform, type Performance } from "../data/performance";
import {
  angleOf,
  arrow,
  cap,
  ground,
  letterCap,
  line,
  round,
  tag,
  text,
} from "../kit/draw";
import { inputCues } from "../kit/lane";
import { fighterPicture, person, sideOn, statement } from "../kit/panels";
import { stepTiles } from "../kit/press";
import type { MotionScene, Rect, Stage } from "../engine/scene";
import type { Cue } from "../engine/sound";
import { TimeMap, clamp, easeInOut, easeOut, lerp, span } from "../engine/time";
import { tilesOf } from "./s07Electric";

const EACH = 60;
const LENGTH = 300;

/** Room for a picture beside or above its title. */
const board = ({
  W,
  H,
  format,
}: Stage): { box: Rect; x: number; y: number; size: number } =>
  format === "wide"
    ? { box: { x: 760, y: 150, w: 1080, h: 780 }, x: 90, y: 520, size: 124 }
    : format === "tall"
      ? { box: { x: 40, y: 520, w: 1000, h: 1020 }, x: 60, y: 350, size: 140 }
      : {
          box: { x: 40, y: 210, w: W - 80, h: H - 270 },
          x: 44,
          y: 130,
          size: 104,
        };

let mirrored: Performance | null = null;
const ARROWS = { up: "u", back: "b", down: "d", forward: "f" } as const;

interface Card {
  name: string;
  draw: (stage: Stage, box: Rect, frame: number) => void;
}
const CARDS: readonly Card[] = [
  {
    name: "Both sides",
    draw: (stage, box, frame) => {
      const isRight = frame >= 30;
      mirrored ??= perform({ ...SPECS.electric, side: "p2" });
      const sample = isRight ? mirrored : take("electric");
      const t = 6 + (frame - (isRight ? 30 : 0)) * 0.66;
      const face = isRight ? -1 : 1;
      const { c } = stage;
      c.save();
      round(c, box, 10);
      c.clip();
      fighterPicture(stage, box, {
        camera: sideOn(
          sample.view(t).x * face,
          Math.max(2.8, (2 * box.h) / box.w),
          { middle: 1.1 },
        ),
        people: [person("zaid", sample, t, { face, electric: "electric" })],
      });
      c.restore();
      const size = 116;
      stepTiles(
        c,
        box.x + box.w / 2,
        box.y + box.h - size * 1.42 - 20,
        size,
        tilesOf(sample, t, { from: 8, to: 13 }),
        { isMirrored: isRight },
      );
      tag(c, isRight ? "Player 2" : "Player 1", box.x + 34, box.y + 60, 50, {
        fill: C.turquoise,
        ink: C.ink,
      });
    },
  },
  {
    name: "Your keys",
    draw: ({ c }, box, frame) => {
      const swap = easeInOut(span(frame, 24, 38));
      const size = Math.min(box.w, box.h) * 0.25;
      round(c, box, 10, C.raised);
      const [x, y] = [
        box.x + (box.w - size * 3.24) / 2,
        box.y + (box.h - size * 2.3) / 2 - 30,
      ];
      const places = [
        [1, 0, "up"],
        [0, 1, "back"],
        [1, 1, "down"],
        [2, 1, "forward"],
      ] as const;
      places.forEach(([column, row, name], index) => {
        const spot = {
          x: x + column * size * 1.12,
          y: y + row * size * 1.12,
          w: size,
          h: size,
        };
        const alpha = Math.abs(swap * 2 - 1);
        if (swap < 0.5)
          letterCap(c, spot, "WASD"[index], { state: "idle", alpha }, name);
        else
          cap(c, spot, { state: "next", alpha }, (ink, middle) => {
            arrow(
              c,
              middle.x,
              middle.y - size * 0.07,
              size * 0.42,
              angleOf(ARROWS[name]),
              ink,
            );
            text(c, name, middle.x, middle.y + size * 0.31, {
              size: size * 0.17,
              weight: 600,
              align: "center",
              base: "middle",
              color: ink,
            });
          });
      });
      text(
        c,
        swap < 0.5 ? "WASD and UIJK" : "Arrow keys",
        box.x + box.w / 2,
        box.y + box.h - 44,
        { size: 58, weight: 600, align: "center", color: C.muted },
      );
    },
  },
  {
    name: "Challenges",
    draw: ({ c }, box, frame) => {
      const challenge = CHALLENGES.find((item) => item.id === "kbd5")!;
      const done = clamp(Math.floor((frame - 8) / 7), 0, 5);
      round(c, box, 10, C.raised);
      text(c, challenge.name, box.x + box.w / 2, box.y + box.h * 0.22, {
        size: Math.min(64, box.w * 0.062),
        weight: 600,
        align: "center",
      });
      text(c, `${done} of 5`, box.x + box.w / 2, box.y + box.h * 0.6, {
        size: 230,
        align: "center",
        color: done === 5 ? C.turquoise : C.ivory,
        isTabular: true,
      });
      for (let index = 0; index < 5; index++)
        round(
          c,
          {
            x: box.x + box.w * 0.12 + index * box.w * 0.154,
            y: box.y + box.h * 0.76,
            w: box.w * 0.14,
            h: 36,
          },
          8,
          index < done ? C.turquoise : C.panel,
        );
    },
  },
  {
    name: "Your progress",
    draw: ({ c }, box, frame) => {
      // Invented for the film and labelled so. The app draws this from the player's own attempts.
      const values = [38, 44, 41, 55, 62, 60, 74, 81];
      round(c, box, 10, C.raised);
      text(c, "Clean attempts in each session", box.x + 50, box.y + 90, {
        size: 52,
        weight: 600,
      });
      const base = box.y + box.h - 90;
      const w = (box.w - 100) / values.length;
      line(
        c,
        [
          [box.x + 50, base],
          [box.x + box.w - 50, base],
        ],
        C.line,
        3,
      );
      values.forEach((value, index) => {
        const show = easeOut(span(frame, 4 + index * 3, 20 + index * 3));
        const h = (box.h - 320) * (value / 100) * show;
        round(
          c,
          { x: box.x + 50 + index * w + 8, y: base - h, w: w - 16, h },
          6,
          index === values.length - 1 ? C.turquoise : C.line,
        );
        if (index === values.length - 1 || index === 0)
          text(c, `${value}%`, box.x + 50 + (index + 0.5) * w, base - h - 18, {
            size: 50,
            align: "center",
            alpha: show,
          });
      });
      tag(c, "Sample data", box.x + 50, box.y + 146, 34, { fill: C.panel });
    },
  },
];
const LAST_AT = EACH * CARDS.length;

export const personal: MotionScene = {
  id: "personal",
  title: "Your own training",
  length: LENGTH,
  draw: (frame, stage) => {
    const { c, format } = stage;
    ground(stage);
    if (frame >= LAST_AT) {
      statement(
        stage,
        ["One mistake", { t: "at a time.", color: C.turquoise }],
        frame,
        LAST_AT + 2,
        LENGTH,
        format === "wide" ? 500 : stage.H * 0.44,
        format === "wide" ? 180 : 140,
      );
      return;
    }
    const index = Math.floor(frame / EACH);
    const local = frame - index * EACH;
    const { box, x, y, size } = board(stage);
    const show = easeOut(span(local, 0, 11));
    c.save();
    c.globalAlpha = show;
    CARDS[index].draw(stage, { ...box, x: box.x + (1 - show) * 90 }, local);
    c.restore();
    const words = CARDS[index].name;
    const lines =
      format === "wide" && words.includes(" ") ? words.split(" ") : [words];
    const top = y - (lines.length - 1) * size * 0.5;
    lines.forEach((value, row) =>
      text(c, value, x + (1 - show) * -40, top + row * size, {
        size,
        color: row === lines.length - 1 ? C.turquoise : C.ivory,
        alpha: show * lerp(1, 0, span(local, EACH - 3, EACH)),
      }),
    );
    CARDS.forEach((_, dot) =>
      round(
        c,
        { x: x + dot * 60, y: format === "wide" ? 700 : y + 38, w: 50, h: 8 },
        4,
        dot === index ? C.turquoise : C.line,
      ),
    );
  },
  cues: (): Cue[] => [
    ...CARDS.map((_, index): Cue => ({
      at: index * EACH,
      sound: index % 2 ? "mid" : "low",
      gain: 0.8,
    })),
    ...CARDS.map((_, index): Cue => ({
      at: Math.max(0, index * EACH - 4),
      sound: "air",
      gain: 0.35,
    })),
    ...inputCues(
      take("electric"),
      new TimeMap([
        [0, 6],
        [30, 25.8],
      ]),
      { to: 30, gain: 0.5 },
    ),
    ...[1, 2, 3, 4, 5].map((count): Cue => ({
      at: EACH * 2 + 8 + count * 7,
      sound: count === 5 ? "bell" : "count",
      gain: 0.7,
    })),
    { at: LAST_AT + 4, sound: "rise" },
  ],
};
