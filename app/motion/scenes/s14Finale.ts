import { C } from "../data/colours";
import { take } from "../data/fixtures";
import { headline, mixHex, round, text, veil, wordmark } from "../kit/draw";
import { inputCues } from "../kit/lane";
import { fighterPicture, full, person, sideOn } from "../kit/panels";
import { stepTiles } from "../kit/press";
import type { MotionScene } from "../engine/scene";
import type { Cue } from "../engine/sound";
import { TimeMap, easeOut, lerp, span, window } from "../engine/time";
import { tilesOf } from "./s07Electric";

const LOGO_AT = 104;
const LENGTH = 300;
/** The move that was missed in the first seconds, now on the right frame. The blow stops time. */
const map = new TimeMap([
  [0, -8],
  [50, 10],
  [76, 21.5],
  [LENGTH, 22.5],
]);

export const finale: MotionScene = {
  id: "finale",
  title: "See the frame you missed",
  length: LENGTH,
  draw: (frame, stage) => {
    const { c, W, H, format } = stage;
    const isWide = format === "wide";
    const t = map.at(frame);
    const hit = take("electric");
    const away = lerp(0, 0.35, easeOut(span(frame, 0, 76)));
    fighterPicture(stage, full(stage), {
      camera: sideOn(
        0.62,
        (isWide ? 2.7 : format === "tall" ? 4.6 : 3.4) + away * 0.5,
        { middle: isWide ? 1 : format === "tall" ? 1.4 : 1.15 },
      ),
      people: [
        person("sora", take("idle"), 30 + Math.min(frame, 80) * 0.5, {
          x: 1.62,
          face: -1,
        }),
        person("zaid", hit, t, { electric: "electric", x: -0.4 }),
      ],
    });
    const cover = easeOut(span(frame, LOGO_AT - 14, LOGO_AT + 16));
    if (frame < LOGO_AT + 10) {
      const size = isWide ? 112 : 130;
      c.save();
      c.globalAlpha = 1 - cover;
      stepTiles(
        c,
        W / 2,
        format === "tall" ? H - 520 : H - size * 1.42 - 18,
        size,
        tilesOf(hit, t, { from: 8, to: 13 }),
      );
      c.restore();
    }
    if (cover > 0) {
      veil(stage, cover * 0.93);
      const y = isWide ? 430 : format === "tall" ? 820 : 415;
      const s = isWide ? 172 : format === "tall" ? 156 : 132;
      const below = y + s * (isWide ? 1.16 : 2.1);
      wordmark(c, W / 2, y, s, span(frame, LOGO_AT, LOGO_AT + 46), !isWide);
      headline(
        c,
        ["See the frame you missed."],
        W / 2,
        below,
        { size: isWide ? 96 : 92, align: "center" },
        frame,
        LOGO_AT + 40,
        9999,
        9,
        W - 100,
      );
      const show = window(frame, LOGO_AT + 72, 9999);
      const button = { x: W / 2 - 230, y: below + 80, w: 460, h: 104 };
      c.save();
      c.globalAlpha = show;
      round(
        c,
        { ...button, y: button.y + 7 },
        8,
        mixHex(C.turquoise, C.ink, 0.35),
      );
      round(c, button, 8, C.turquoise);
      text(c, "Start practising", W / 2, button.y + 55, {
        size: 56,
        align: "center",
        base: "middle",
        color: C.ink,
      });
      c.restore();
      text(
        c,
        "A free, unofficial Tekken 8 trainer made by a fan",
        W / 2,
        button.y + (isWide ? 172 : 184),
        {
          size: isWide ? 38 : 40,
          weight: 600,
          align: "center",
          color: C.muted,
          alpha: show,
        },
      );
    }
    // Back to the empty page of the first frame, so the film can begin again.
    veil(stage, 1 - span(frame, 0, 10));
    veil(stage, span(frame, LENGTH - 24, LENGTH - 1));
  },
  cues: (): Cue[] => [
    { at: 0, sound: "air", gain: 0.8 },
    ...inputCues(take("electric"), map, { to: 78 }),
    { at: map.outputOf(19)!, sound: "spark", gain: 1.1 },
    { at: LOGO_AT, sound: "rise" },
    { at: LOGO_AT + 24, sound: "bell" },
    { at: LOGO_AT + 44, sound: "low" },
    { at: LOGO_AT + 56, sound: "mid" },
    { at: LOGO_AT + 72, sound: "high" },
  ],
};
