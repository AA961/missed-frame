import { controlOfInput } from "@/engine/execution/execution";
import type { RelInput } from "@/types/input";
import { C } from "../data/colours";
import { take, type FixtureId } from "../data/fixtures";
import { inputCues, rateTag, smallPrint } from "../kit/lane";
import { controlTag } from "../kit/panels";
import { practicePicture } from "../kit/practice";
import {
  coach,
  keyCards,
  pressLane,
  verdict,
  type KeyCard,
  type PressRow,
} from "../kit/press";
import { round, text } from "../kit/draw";
import type { MotionScene, Stage } from "../engine/scene";
import type { Cue } from "../engine/sound";
import { TimeMap, easeOut, span } from "../engine/time";

const EACH = 240;
/** Where a mistake is found in its own shot. After it time stands still, so there is time to read. */
const FOUND = 76;

interface Case {
  id: FixtureId;
  /** The frame at which the app says what is wrong. */
  at: number;
  broken: { from: number; to: number; text: string };
  cards: readonly KeyCard[];
  tags: readonly { input: RelInput; label: string; isWrong?: boolean }[];
}
const CASES: readonly Case[] = [
  {
    id: "backdashOverlap",
    at: 47.6,
    broken: { from: 46, to: 49, text: "S + D" },
    tags: [
      { input: "back", label: "Keep" },
      { input: "down", label: "Lift" },
      { input: "fwd", label: "Too soon", isWrong: true },
    ],
    cards: [
      { key: "A", corner: "b", word: "Keep", state: "on" },
      { key: "S", corner: "d", word: "Let go", state: "missed" },
      { key: "D", corner: "f", word: "Wrong", state: "wrong" },
    ],
  },
  {
    id: "backdashLost",
    at: 45.6,
    broken: { from: 44, to: 47, text: "No A" },
    tags: [{ input: "back", label: "Let go", isWrong: true }],
    cards: [
      { key: "A", corner: "b", word: "Let go", state: "wrong" },
      { key: "S", corner: "d", word: "Down", state: "idle" },
      { key: "D", corner: "f", word: "Forward", state: "idle" },
    ],
  },
  {
    id: "backdashSlow",
    at: 53,
    broken: { from: 43, to: 52, text: "8 frames too late" },
    tags: [
      { input: "back", label: "Keep" },
      { input: "down", label: "Late", isWrong: true },
    ],
    cards: [
      { key: "A", corner: "b", word: "Keep", state: "on" },
      { key: "S", corner: "d", word: "Sooner", state: "wrong" },
      { key: "D", corner: "f", word: "Forward", state: "idle" },
    ],
  },
];
const mapOf = ({ at }: Case, start: number): TimeMap =>
  new TimeMap([
    [start, 24],
    [start + 30, 38],
    [start + FOUND, at],
    [start + EACH, at],
  ]);

export const backdashMistakes: MotionScene = {
  id: "backdash-mistakes",
  title: "Korean backdash, every mistake named",
  length: EACH * CASES.length,
  draw: (frame, stage: Stage) => {
    const { c, format, W } = stage;
    const index = Math.min(CASES.length - 1, Math.floor(frame / EACH));
    const start = index * EACH;
    const item = CASES[index];
    const sample = take(item.id);
    const map = mapOf(item, start);
    const t = map.at(frame);
    const show = easeOut(span(frame, start + FOUND, start + FOUND + 10));
    const isFound = show > 0;
    const wrong = item.tags
      .filter((tag) => tag.isWrong)
      .flatMap(({ input }) => controlOfInput(sample.setup, input) ?? []);
    const tags = isFound
      ? item.tags.flatMap(({ input, label, isWrong }) =>
          controlTag(sample, input, label, isWrong ? C.wrong : C.turquoise),
        )
      : controlTag(sample, "back", "Keep", C.turquoise);
    const { fighter, lane, band, words, keys } = practicePicture(stage, {
      take: sample,
      t,
      dim: 0.45 * show,
      tags,
      wrong: isFound ? wrong : [],
      zoom: format === "square" ? 1.02 : 0.95,
    });
    const advice = sample.advice!;
    if (isFound)
      verdict(
        c,
        advice.title,
        fighter.x + fighter.w / 2,
        format === "tall" ? 210 : 56,
        format === "wide" ? 54 : format === "tall" ? 66 : 42,
        C.wrong,
        show,
      );
    const rows: PressRow[] = [
      { name: "Press", take: take("backdashLong") },
      {
        name: "You",
        take: sample,
        isLive: true,
        broken: { ...item.broken, alpha: show },
      },
    ];
    pressLane(
      c,
      { ...lane, y: lane.y + 8, h: lane.h - 16 },
      isFound ? rows : [rows[0], { ...rows[1], broken: undefined }],
      { now: t, frames: format === "wide" ? 52 : 34, cursor: 0.5 },
    );
    rateTag(
      c,
      W - 24,
      format === "tall" ? 770 : 42,
      map.rateAt(frame),
      format === "square" ? 24 : 30,
      "right",
    );
    const calm: KeyCard[] = [
      { key: "A", corner: "b", word: "Keep", state: "on" },
      { key: "S", corner: "d", word: "Down", state: "idle" },
      { key: "D", corner: "f", word: "Forward", state: "idle" },
    ];
    if (format === "wide")
      keyCards(c, keys.x, keys.y, keys.size, isFound ? item.cards : calm);
    const plain = { x: words.x, y: words.y, w: words.w };
    if (isFound)
      coach(
        c,
        plain,
        { ...advice, what: advice.fix, fix: "" },
        { size: words.size * 0.86, show },
      );
    else
      text(c, "Second round. Watch the keys.", words.x, words.y, {
        size: words.size * 0.72,
        weight: 600,
        color: C.muted,
      });
    CASES.forEach((_, dot) =>
      round(
        c,
        { x: W - 50 - (CASES.length - dot) * 54, y: band.y + 24, w: 44, h: 8 },
        4,
        dot === index ? C.turquoise : C.line,
      ),
    );
    smallPrint(stage, "Sample attempts, judged by the app", 1);
  },
  cues: (): Cue[] =>
    CASES.flatMap((item, index): Cue[] => {
      const start = index * EACH;
      return [
        { at: start, sound: "air", gain: 0.5 },
        ...inputCues(take(item.id), mapOf(item, start), {
          from: start,
          to: start + EACH,
        }),
        { at: start + FOUND, sound: "knock" },
        { at: start + FOUND + 24, sound: "tick", gain: 0.8 },
      ];
    }),
};
