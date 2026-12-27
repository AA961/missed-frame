import { C } from "../data/colours";
import { take } from "../data/fixtures";
import { fadeEdge, headline, round, tag, text } from "../kit/draw";
import { inputCues, rateTag, smallPrint } from "../kit/lane";
import { full, handPicture, statement } from "../kit/panels";
import type { MotionScene } from "../engine/scene";
import type { Cue } from "../engine/sound";
import { TimeMap, easeInOut, easeOut, span, window } from "../engine/time";
import { HandLayer, type HandCamera } from "../layers/hands";

const LENGTH = 540;
/** One Korean backdash, very slowly. */
const map = new TimeMap([
  [0, 13],
  [70, 14],
  [100, 16],
  [170, 24.6],
  [204, 26.2],
  [270, 28.4],
  [330, 30.4],
  [390, 32.4],
  [450, 41],
  [LENGTH, 60],
]);

/** Camera places and the frame at which each begins. */
const SHOTS: readonly { at: number; id: HandCamera; zoom: number }[] = [
  { at: 0, id: "top", zoom: 1.02 },
  { at: 70, id: "move", zoom: 1 },
  { at: 192, id: "fingers", zoom: 1 },
  { at: 300, id: "move", zoom: 0.92 },
  { at: 392, id: "player", zoom: 0.95 },
];
const MOVE = 32;

const CALLS: readonly {
  from: number;
  to: number;
  finger: string;
  what: string[];
  color: string;
}[] = [
  {
    from: 100,
    to: 194,
    finger: "Ring finger",
    what: ["Press A.", "Keep it held."],
    color: C.turquoise,
  },
  {
    from: 204,
    to: 262,
    finger: "Middle finger",
    what: ["Tap S."],
    color: C.turquoise,
  },
  {
    from: 264,
    to: 324,
    finger: "Middle finger",
    what: ["Let go of S.", "A stays down."],
    color: C.release,
  },
  {
    from: 328,
    to: 392,
    finger: "Index finger",
    what: ["Tap D.", "A stays down."],
    color: C.turquoise,
  },
];

export const hands: MotionScene = {
  id: "hands",
  title: "Which finger does what",
  length: LENGTH,
  draw: (frame, stage) => {
    const { c, W, H, format, film } = stage;
    const isWide = format === "wide";
    const backdash = take("backdash");
    const t = map.at(frame);
    const rect = full(stage);
    const index = SHOTS.findLastIndex((shot) => frame >= shot.at);
    // A tall picture needs the camera further away for the same width of keyboard.
    const reach = isWide ? 1 : 1.05;
    const orbitOf = (place: number) =>
      film.hands.orbit(backdash, SHOTS[place].id, t, {
        aspect: W / H,
        zoom: SHOTS[place].zoom * reach,
        side: !isWide ? 0 : place === 0 ? -6 : place < 4 ? -2.2 : 0,
      });
    const now = orbitOf(index);
    const camera = index
      ? HandLayer.blend(
          orbitOf(index - 1),
          now,
          easeInOut(span(frame, SHOTS[index].at, SHOTS[index].at + MOVE)),
        )
      : now;
    handPicture(stage, rect, backdash, {
      t,
      camera: { ...camera, yaw: camera.yaw + Math.sin(frame / 70) * 1.2 },
      hasNames: true,
      unit: isWide ? 1.7 : 1.9,
      opacity: 0.88,
    });
    if (isWide) fadeEdge(c, rect, "left", 820, C.page);
    fadeEdge(c, rect, "top", H * (isWide ? 0.2 : 0.34), C.page);
    fadeEdge(c, rect, "bottom", isWide ? 200 : H * 0.24, C.page);
    const [x, y, size] = isWide
      ? [90, 330, 132]
      : format === "tall"
        ? [60, 300, 150]
        : [44, 164, 96];
    headline(
      c,
      ["Every finger", { t: "has a job.", color: C.turquoise }],
      x,
      y,
      { size },
      frame,
      6,
      76,
      9,
      W - 2 * x,
    );
    for (const call of CALLS) {
      const alpha = window(frame, call.from, call.to, 8, 7);
      if (alpha <= 0) continue;
      tag(c, call.finger, x, y - size * 1.06, isWide ? 42 : 40, {
        fill: call.color,
        ink: C.ink,
        alpha,
      });
      headline(
        c,
        call.what,
        x,
        y + size * 0.1,
        { size },
        frame,
        call.from,
        call.to,
        7,
        W - 2 * x,
      );
    }
    // One bar for A that never breaks while the other fingers work.
    const show = window(frame, 108, 456, 12, 12);
    if (show > 0) {
      const box = isWide
        ? { x: 90, y: 950, w: 1740, h: 48 }
        : { x: 60, y: format === "tall" ? 1560 : 958, w: W - 120, h: 44 };
      const at = (value: number): number => box.x + (box.w * (value - 15)) / 27;
      c.save();
      c.globalAlpha = show;
      round(c, box, 6, C.panel);
      round(
        c,
        { ...box, w: Math.max(2, Math.min(box.w, at(t) - box.x)) },
        6,
        C.line,
      );
      text(c, "Keep A held", box.x + 18, box.y + box.h / 2 + 2, {
        size: 34,
        weight: 600,
        base: "middle",
      });
      for (const [from, to, key, color] of [
        [26, 28, "S", C.turquoise],
        [30, 32, "D", C.ivory],
      ] as const) {
        const slot = {
          x: at(from),
          y: box.y - 72,
          w: at(to) - at(from),
          h: 60,
        };
        round(c, slot, 6, C.panel, C.line, 3);
        if (t > from)
          round(c, { ...slot, w: slot.w * span(t, from, to) }, 6, color);
        text(c, key, slot.x + slot.w / 2, slot.y + 32, {
          size: 42,
          align: "center",
          base: "middle",
          color: t > (from + to) / 2 ? C.ink : C.ivory,
        });
      }
      c.restore();
    }
    statement(
      stage,
      ["See what your", { t: "fingers should do.", color: C.turquoise }],
      frame,
      450,
      LENGTH,
      isWide ? 150 : format === "tall" ? 330 : 120,
      isWide ? 124 : 116,
    );
    rateTag(
      c,
      W - (isWide ? 60 : 44),
      isWide ? 70 : format === "tall" ? 190 : 44,
      map.rateAt(frame),
      30,
      "right",
      window(frame, 104, 446),
    );
    smallPrint(
      stage,
      "Drawn hands that teach the movement, not a recording of a player",
      window(frame, 20, LENGTH) * easeOut(span(frame, 20, 34)),
    );
  },
  cues: (): Cue[] => [
    { at: 6, sound: "air", gain: 0.5 },
    ...SHOTS.slice(1).map(({ at }): Cue => ({ at, sound: "air", gain: 0.4 })),
    ...inputCues(take("backdash"), map, { from: 74 }),
    { at: 456, sound: "bell", gain: 0.6 },
  ],
};
