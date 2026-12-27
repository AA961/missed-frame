import { makeProjector, project } from "@/render/lab/orbit";
import { DEVICE_IDS } from "@/controllers/registry";
import { C } from "../data/colours";
import { SPECS, take } from "../data/fixtures";
import { onDevice, type Performance } from "../data/performance";
import { cap, fadeEdge, ground, line, round, tag, text } from "../kit/draw";
import { inputCues, smallPrint } from "../kit/lane";
import { full, handPicture, statement, title } from "../kit/panels";
import { stepTiles } from "../kit/press";
import type { MotionScene, Rect, Stage } from "../engine/scene";
import type { Cue } from "../engine/sound";
import {
  TimeMap,
  clamp,
  easeInOut,
  easeOut,
  lerp,
  seeded,
  span,
  window,
} from "../engine/time";
import { HandLayer } from "../layers/hands";
import { tilesOf } from "./s07Electric";

const BUILD = 120;
const EACH = 54;
const LENGTH = 540;

const DEVICES: readonly { id: string; name: string }[] = [
  { id: "keyboard-60", name: "Keyboard" },
  { id: "ps-dual", name: "PlayStation-style pad" },
  { id: "xb-standard", name: "Xbox-style pad" },
  { id: "stick-viewlix", name: "Arcade stick" },
  { id: "leverless-standard", name: "Leverless" },
  { id: "mixbox-wasd", name: "Mixbox" },
];
const FINALE = BUILD + EACH * DEVICES.length;

/** What each step means on every device. */
const WORDS: Record<string, string> = {
  f: "tap",
  N: "let go",
  d: "down",
  "d/f+2": "together",
};
const takes = new Map<string, Performance>();
/** The same four inputs, played on every device with the grip the app teaches for it. */
const on = (id: string): Performance => {
  const known = takes.get(id);
  if (known) return known;
  const made = onDevice(SPECS.electric, id);
  takes.set(id, made);
  return made;
};
/** f, N, d, d/f+2 in slow motion, once for each device. */
const map = new TimeMap([
  [0, 6],
  [8, 7.6],
  [42, 15],
  [EACH, 17],
]);

/** Keys fly into their places before the board becomes solid. */
const assembly = (stage: Stage, rect: Rect, frame: number): void => {
  const { c, film } = stage;
  const keyboard = on("keyboard-tkl");
  const aspect = rect.w / rect.h;
  const high = film.hands.orbit(keyboard, "top", 0, { aspect, zoom: 0.95 });
  const low = film.hands.orbit(keyboard, "player", 0, { aspect, zoom: 1.02 });
  const camera = HandLayer.blend(high, low, easeInOut(span(frame, 56, BUILD)));
  const solid = easeOut(span(frame, 50, 68));
  const hands = easeOut(span(frame, 78, 100));
  if (solid > 0)
    handPicture(stage, rect, keyboard, {
      t: 2,
      camera,
      opacity: Math.max(0.02, hands * 0.9),
      hasNames: hands > 0.9,
    });
  if (solid >= 1) return;
  const view = makeProjector(camera, rect.w, rect.h);
  c.save();
  c.globalAlpha = 1 - solid;
  if (solid <= 0) ground(stage);
  for (const [index, key] of keyboard.setup.device.controls.entries()) {
    const at = project(view, key.at);
    const delay = seeded(index + 3) * 22 + Math.abs(key.at[0]) * 0.36;
    const show = easeOut(span(frame, 2 + delay, 22 + delay));
    if (show <= 0) continue;
    const [w, h] = [key.w * at.scale * 0.94, key.d * at.scale * 0.94];
    const isUsed = Object.values(keyboard.setup.controls).some(
      (item) => item?.id === key.id,
    );
    cap(
      c,
      {
        x: rect.x + at.x - w / 2,
        y: rect.y + at.y - h / 2 + (1 - show) * 420,
        w,
        h,
      },
      { state: isUsed ? "held" : "idle", down: 0, alpha: show },
      (ink, middle) => {
        if (key.label.length < 3)
          text(c, key.label.toUpperCase(), middle.x, middle.y + 2, {
            size: h * 0.42,
            weight: 600,
            align: "center",
            base: "middle",
            color: ink,
          });
      },
    );
  }
  c.restore();
};

export const controllers: MotionScene = {
  id: "controllers",
  title: "Controllers",
  length: LENGTH,
  draw: (frame, stage) => {
    const { c, W, H, format } = stage;
    const isWide = format === "wide";
    const strip = isWide ? 190 : format === "tall" ? 480 : 220;
    const rect: Rect = { x: 0, y: 0, w: W, h: H - strip };
    ground(stage);
    if (frame < BUILD) {
      assembly(stage, full(stage), frame);
      fadeEdge(c, full(stage), "top", H * 0.4, C.page);
      title(
        stage,
        ["Use what you play with."],
        frame,
        60,
        BUILD + 10,
        isWide
          ? { size: 130, y: 170, x: 90, width: 1500 }
          : { size: format === "tall" ? 118 : 88 },
      );
      return;
    }
    if (frame < FINALE) {
      const index = Math.floor((frame - BUILD) / EACH);
      const local = frame - BUILD - index * EACH;
      const { id, name } = DEVICES[index];
      const t = map.at(local);
      // A small turn of the camera, so every device has depth.
      const orbit = stage.film.hands.orbit(on(id), "player", t, {
        aspect: rect.w / rect.h,
        zoom: isWide ? 0.98 : 1.04,
      });
      const slide = 1 - easeOut(span(local, 0, 14));
      handPicture(stage, rect, on(id), {
        t,
        camera: {
          ...orbit,
          yaw: orbit.yaw + lerp(-9, 6, local / EACH) + slide * 14,
          distance: orbit.distance * (1 + slide * 0.1),
        },
        hasNames: false,
      });
      fadeEdge(c, rect, "top", 280, C.page);
      title(
        stage,
        [name],
        local,
        0,
        EACH + 10,
        isWide
          ? { size: 116, y: 150, x: 90 }
          : { size: format === "tall" ? 118 : 88 },
      );
      const [bx, by, bw] = isWide
        ? [92, 190, 60]
        : [62, format === "tall" ? 300 : 130, 44];
      DEVICES.forEach((_, place) =>
        round(
          c,
          { x: bx + place * (bw + 8), y: by, w: bw, h: 8 },
          4,
          place === index ? C.turquoise : C.line,
        ),
      );
      c.fillStyle = C.panel;
      c.fillRect(0, H - strip, W, strip);
      line(
        c,
        [
          [0, H - strip],
          [W, H - strip],
        ],
        C.line,
        2,
      );
      // The steps do not move while the hardware changes. That is the point of this scene.
      const size = isWide ? 104 : format === "tall" ? 170 : 108;
      stepTiles(
        c,
        W / 2,
        H - strip + (isWide ? 21 : format === "tall" ? 40 : 26),
        size,
        tilesOf(on(id), t, { from: 8, to: 13 }).map((tile) => ({
          ...tile,
          word: WORDS[tile.notation] ?? "",
        })),
      );
      smallPrint(stage, "Drawn controllers playing a sample", 0.9);
      return;
    }
    const local = frame - FINALE;
    const four = [
      "keyboard-tkl",
      "ps-dual",
      "stick-viewlix",
      "leverless-standard",
    ];
    const gap = 28;
    const columns = isWide ? 4 : 2;
    const w = (W - 120 - gap * (columns - 1)) / columns;
    const h = isWide ? 420 : format === "tall" ? 420 : 280;
    const top = isWide ? 480 : format === "tall" ? 760 : 400;
    four.forEach((id, index) => {
      const show = easeOut(span(local, index * 4, 16 + index * 4));
      const box = {
        x: 60 + (index % columns) * (w + gap),
        y: top + Math.floor(index / columns) * (h + gap) + (1 - show) * 60,
        w,
        h,
      };
      c.save();
      c.globalAlpha = show * window(frame, FINALE, LENGTH, 1, 8);
      round(c, box, 10, C.desk);
      c.clip();
      handPicture(stage, box, on(id), {
        t: map.at(clamp(local * 0.7, 0, EACH)),
        cameraId: "player",
        hasNames: false,
        zoom: 0.98,
        unit: 1,
      });
      c.restore();
    });
    statement(
      stage,
      ["Different controllers.", { t: "The same motion.", color: C.turquoise }],
      frame,
      FINALE + 6,
      LENGTH,
      isWide ? 210 : format === "tall" ? 420 : 170,
      isWide ? 140 : 116,
    );
    tag(
      c,
      `${DEVICE_IDS.length} devices to choose from`,
      W / 2,
      isWide ? 985 : format === "tall" ? 1720 : 1030,
      38,
      {
        fill: C.panel,
        align: "center",
        alpha: window(frame, FINALE + 40, LENGTH),
      },
    );
  },
  cues: (): Cue[] => [
    ...[6, 11, 15, 20, 24, 29, 33, 38].map((at): Cue => ({
      at,
      sound: "tick",
      gain: 0.8,
    })),
    { at: 54, sound: "air", gain: 0.7 },
    { at: 62, sound: "low" },
    ...DEVICES.flatMap((_, index): Cue[] => [
      { at: BUILD + index * EACH, sound: "air", gain: 0.45 },
      ...inputCues(take("electric"), map, { to: EACH, gain: 0.7 }).map(
        (cue) => ({ ...cue, at: cue.at + BUILD + index * EACH }),
      ),
    ]),
    { at: FINALE, sound: "rise" },
    { at: FINALE + 18, sound: "bell", gain: 0.7 },
  ],
};
