import type { RelInput } from "@/types/input";
import { C } from "../data/colours";
import { take, type FixtureId } from "../data/fixtures";
import { text } from "../kit/draw";
import { inputCues, lane, laneX, rateTag } from "../kit/lane";
import {
  controlTag,
  fighterPicture,
  full,
  person,
  sideOn,
  statement,
  wipe,
} from "../kit/panels";
import { bandTitle, practiceAreas, practicePicture } from "../kit/practice";
import { keyCards, stepTiles, verdict } from "../kit/press";
import type { MotionScene, Rect, Stage } from "../engine/scene";
import type { Cue } from "../engine/sound";
import { TimeMap, easeOut, span, window } from "../engine/time";
import { tilesOf } from "./s07Electric";

const SLOW_AT = 100;
const MISS_AT = 226;
const RIGHT_AT = 348;
const LAST_AT = 416;
const LENGTH = 480;
const ROWS: readonly RelInput[] = ["down", "fwd"];

const fast = new TimeMap([
  [0, 4],
  [SLOW_AT, 104],
]);
const slow = new TimeMap([
  [SLOW_AT, 24],
  [SLOW_AT + 106, 42],
  [MISS_AT, 44],
]);
const miss = new TimeMap([
  [MISS_AT, 7],
  [MISS_AT + 50, 18.4],
  [RIGHT_AT, 18.8],
]);
const right = new TimeMap([
  [RIGHT_AT, 9],
  [LAST_AT - 10, 19.5],
  [LAST_AT, 20],
]);
const last = new TimeMap([
  [LAST_AT, 24],
  [LENGTH, 88],
]);

const run = (stage: Stage, t: number): void => {
  const { W, H, format } = stage;
  const isWide = format === "wide";
  const sample = take("wavedash");
  fighterPicture(stage, full(stage), {
    camera: sideOn(
      sample.view(t).x + 0.1,
      isWide ? 2.95 : format === "tall" ? 4.6 : 3.2,
      { middle: isWide ? 1.16 : format === "tall" ? 1.4 : 1.12 },
    ),
    people: [person("sora", sample, t)],
    shade: 1,
  });
  stepTiles(
    stage.c,
    W / 2,
    isWide ? H - 172 : format === "tall" ? H - 470 : H - 176,
    isWide ? 104 : 112,
    tilesOf(sample, 26 + ((((t - 26) % 18) + 18) % 18), { from: 26, to: 40 }),
  );
};

const lesson = (
  stage: Stage,
  id: FixtureId,
  map: TimeMap,
  frame: number,
  range: { from: number; to: number },
  tiles: { from: number; to: number },
): void => {
  const { c, W, format } = stage;
  const sample = take(id);
  const t = map.at(frame);
  const isMissing = id === "noDiagonal";
  const isFound = isMissing && t >= 17;
  const has = (input: RelInput): boolean =>
    sample.bars.some(
      (bar) => bar.input === input && t >= bar.from && t < bar.to,
    );
  const tags = isFound
    ? [...controlTag(sample, "down", "Too soon", C.wrong)]
    : [
        ...(has("down") ? controlTag(sample, "down", "Hold", C.turquoise) : []),
        ...(has("fwd") ? controlTag(sample, "fwd", "Press", C.turquoise) : []),
      ];
  const {
    fighter,
    lane: box,
    keys,
    tile,
  } = practicePicture(stage, {
    take: sample,
    t,
    id: "sora",
    tags,
    dim: isFound ? 0.4 : 0,
    zoom: format === "square" ? 1.02 : 0.95,
  });
  stepTiles(
    c,
    fighter.x + fighter.w / 2,
    fighter.y + fighter.h - tile * 1.42 - 14,
    tile,
    tilesOf(sample, t, { ...tiles, wrong: isMissing ? 17 : undefined }),
  );
  const pad = format === "wide" ? 40 : 24;
  const rect: Rect = {
    x: box.x + pad,
    y: box.y + 14,
    w: box.w - 2 * pad,
    h: box.h - 26,
  };
  const both = sample.bars.filter((bar) => bar.from >= range.from);
  const [down, forward] = [
    both.find((bar) => bar.input === "down")!,
    both.find(
      (bar) =>
        bar.input === "fwd" &&
        bar.from >= (both.find((item) => item.input === "down")?.from ?? 0),
    )!,
  ];
  lane(c, rect, sample, {
    ...range,
    now: t,
    rows: ROWS,
    hasFuture: !isMissing,
  });
  // Where down and forward share time there is a diagonal. A gap has none.
  const x = (value: number): number =>
    laneX(rect, { ...range, rows: ROWS }, value);
  const [a, b] =
    forward.from < down.to
      ? [forward.from, Math.min(t, down.to)]
      : [down.to, forward.from];
  if (t > (isMissing ? forward.from : forward.from) && b > a) {
    c.save();
    c.globalAlpha = 0.3;
    c.fillStyle = isMissing ? C.wrong : C.attack;
    c.fillRect(x(a), rect.y + 34, x(b) - x(a), rect.h - 34);
    c.restore();
  }
  if (isFound)
    verdict(
      c,
      sample.advice!.title,
      fighter.x + fighter.w / 2,
      format === "tall" ? 210 : 56,
      format === "wide" ? 54 : format === "tall" ? 66 : 42,
      C.wrong,
      easeOut(span(t, 17, 17.6)),
    );
  rateTag(
    c,
    W - 24,
    format === "tall" ? 770 : 42,
    map.rateAt(frame),
    format === "square" ? 24 : 30,
    "right",
  );
  if (format === "wide")
    keyCards(c, keys.x, keys.y, keys.size, [
      { key: "A", corner: "b", word: "Back", state: "idle" },
      {
        key: "S",
        corner: "d",
        word: isFound ? "Hold" : "Down",
        state: isFound ? "missed" : has("down") ? "on" : "idle",
      },
      {
        key: "D",
        corner: "f",
        word: "Forward",
        state: has("fwd") ? "on" : "idle",
      },
    ]);
};
const note = (
  stage: Stage,
  value: string,
  color: string,
  alpha: number,
): void => {
  const { words } = practiceAreas(stage);
  text(stage.c, value, words.x, words.y + words.size * 0.84, {
    size: words.size * 0.56,
    weight: 600,
    color,
    alpha,
  });
};

export const wavedash: MotionScene = {
  id: "wavedash",
  title: "Wavedash",
  length: LENGTH,
  draw: (frame, stage) => {
    const { W, format } = stage;
    const isWide = format === "wide";
    if (frame < SLOW_AT) {
      run(stage, fast.at(frame));
      statement(
        stage,
        ["Wavedash"],
        frame,
        6,
        SLOW_AT,
        isWide ? 176 : format === "tall" ? 330 : 160,
        isWide ? 180 : 190,
      );
      return;
    }
    if (frame < MISS_AT) {
      lesson(
        stage,
        "wavedash",
        slow,
        frame,
        { from: 24, to: isWide ? 46 : 42 },
        { from: 26, to: 40 },
      );
      bandTitle(stage, ["f, let go, d, d/f."], frame, SLOW_AT + 4, MISS_AT);
      note(
        stage,
        "Then again, before the dash ends.",
        C.muted,
        window(frame, SLOW_AT + 40, MISS_AT),
      );
      wipe(stage, frame, SLOW_AT, 12);
      return;
    }
    if (frame < RIGHT_AT) {
      const found = miss.outputOf(17)!;
      lesson(
        stage,
        "noDiagonal",
        miss,
        frame,
        { from: 6, to: isWide ? 24 : 21 },
        { from: 8, to: 18 },
      );
      bandTitle(stage, ["Down, then forward."], frame, MISS_AT + 4, found);
      bandTitle(
        stage,
        [{ t: "You let go of S too soon.", color: C.wrong }],
        frame,
        found,
        RIGHT_AT,
      );
      note(
        stage,
        "No overlap, so no d/f and no crouch dash.",
        C.ivory,
        window(frame, found + 20, RIGHT_AT),
      );
      return;
    }
    if (frame < LAST_AT) {
      lesson(
        stage,
        "crouchDash",
        right,
        frame,
        { from: 6, to: isWide ? 24 : 21 },
        { from: 8, to: 18 },
      );
      bandTitle(
        stage,
        [{ t: "Hold S. Add D.", color: C.turquoise }],
        frame,
        RIGHT_AT + 2,
        LAST_AT,
      );
      note(
        stage,
        "The overlap is the diagonal.",
        C.ivory,
        window(frame, RIGHT_AT + 16, LAST_AT),
      );
      return;
    }
    run(stage, last.at(frame));
    statement(
      stage,
      [{ t: "Now it chains.", color: C.ivory }],
      frame,
      LAST_AT + 4,
      LENGTH + 20,
      isWide ? 200 : format === "tall" ? 330 : 160,
      isWide ? 160 : W * 0.13,
    );
    wipe(stage, frame, LAST_AT, 12);
  },
  cues: (): Cue[] => [
    { at: 0, sound: "air", gain: 0.5 },
    ...inputCues(take("wavedash"), fast, { to: SLOW_AT }),
    ...inputCues(take("wavedash"), slow, { from: SLOW_AT, to: MISS_AT }),
    ...inputCues(take("noDiagonal"), miss, { from: MISS_AT, to: RIGHT_AT }),
    { at: miss.outputOf(17)! + 2, sound: "knock" },
    ...inputCues(take("crouchDash"), right, { from: RIGHT_AT, to: LAST_AT }),
    { at: right.outputOf(15)! + 2, sound: "bell", gain: 0.7 },
    ...inputCues(take("wavedash"), last, { from: LAST_AT, to: LENGTH }),
  ],
};
