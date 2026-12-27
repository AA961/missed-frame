import { describe, expect, it } from "vitest";
import {
  ACTUAL_PUNCH,
  LATE_FRAMES,
  LATE_MS,
  TARGET_PUNCH,
  take,
  type FixtureId,
} from "@/motion/data/fixtures";
import {
  CUTS,
  MASTER,
  cuesOf,
  lengthOf,
  locate,
  sceneById,
} from "@/motion/data/storyboard";
import { TOTAL_FRAMES, TimeMap, seeded } from "@/motion/engine/time";
import { rateLabel } from "@/motion/kit/lane";
import { SCENES } from "@/motion/scenes";

const verdicts = (id: FixtureId): string[] =>
  take(id).results.map(({ isOk, verdict, mistake }) =>
    isOk ? verdict : (mistake?.code ?? verdict),
  );

describe("sample attempts, judged by the app", () => {
  it("the target is an electric on frame 12", () => {
    const { results, states, view } = take("electric");
    expect(results.map((item) => item.verdict)).toEqual(["electric"]);
    expect(results[0].electric?.sync).toBe(0);
    expect(states.map(({ from, notation }) => `${from}${notation}`)).toEqual([
      "0N",
      "8f",
      "9N",
      "10d",
      "12d/f+2",
      "17d/f",
      "18N",
    ]);
    expect(view(20).action).toBe("ewgf");
  });
  it("the late punch is a Wind God Fist without an electric", () => {
    const { results, view } = take("late");
    expect(results[0].verdict).toBe("wgf");
    expect(results[0].mistake).toMatchObject({
      code: "attackLate",
      deltaFrames: LATE_FRAMES,
    });
    expect(view(20)).toMatchObject({ action: "wgf", isCharged: false });
    expect([TARGET_PUNCH, ACTUAL_PUNCH, LATE_FRAMES]).toEqual([12, 14, 2]);
    expect(LATE_MS).toBeCloseTo(33.33, 2);
  });
  it("one frame is enough to lose it", () => {
    expect(take("oneLate").results[0].mistake?.deltaFrames).toBe(1);
    expect(take("oneLate").view(22).action).toBe("wgf");
  });
  it("only the fastest motion is called perfect", () => {
    expect(take("perfect").results[0]).toMatchObject({
      isOk: true,
      verdict: "perfectElectric",
    });
    expect(take("electric").results[0].verdict).toBe("electric");
  });
  it("a held back key gives four clean backdashes", () =>
    expect(verdicts("backdash")).toEqual([
      "perfect",
      "perfect",
      "perfect",
      "perfect",
    ]));
  it("the long chain stays clean", () =>
    expect(new Set(verdicts("backdashLong"))).toEqual(new Set(["perfect"])));
  it("the three mistakes of the backdash are found by the app, with its own words", () => {
    expect(verdicts("backdashLost")).toContain("releasedAnchor");
    expect(verdicts("backdashOverlap")).toContain("overlap");
    expect(verdicts("backdashSlow")).toContain("timingLate");
    expect(
      ["backdashOverlap", "backdashLost", "backdashSlow"].map(
        (id) => take(id as FixtureId).advice?.title,
      ),
    ).toEqual(["Keys overlapped", "You let go of A", "8 frames too late"]);
  });
  it("a backdash that is left alone lasts longer than a cancelled one", () => {
    const lasts = (id: FixtureId): number =>
      Array.from(
        { length: 60 },
        (_, frame) => take(id).view(frame).action,
      ).filter((action) => action === "backdash").length;
    expect(lasts("plainBackdash")).toBe(26);
    expect(take("backdash").view(25).action).toBe("backdash");
    expect(take("backdash").view(26).action).not.toBe("backdash");
  });
  it("three wavedashes", () =>
    expect(verdicts("wavedash")).toEqual(["perfect", "perfect", "perfect"]));
  it("no overlap means no diagonal", () =>
    expect(verdicts("noDiagonal")[0]).toBe("missingDiagonal"));
  it("back and forward together read as neutral", () =>
    expect(
      take("backdash").states.find((state) => state.from === 30)?.notation,
    ).toBe("N"));
});

describe("timeline", () => {
  it("the master has 7,200 frames in fourteen scenes", () => {
    expect(SCENES).toHaveLength(14);
    expect(lengthOf(MASTER)).toBe(TOTAL_FRAMES);
  });
  it("finds the scene of any frame", () => {
    expect(locate(MASTER, 0)).toMatchObject({ frame: 0, clip: 0 });
    expect(locate(MASTER, 360).scene.id).toBe("introduction");
    expect(locate(MASTER, 7199)).toMatchObject({ frame: 299 });
  });
  it("every cut stays inside its scenes", () => {
    for (const { clips } of CUTS)
      for (const { scene, from, to } of clips) {
        expect(from).toBeGreaterThanOrEqual(0);
        expect(to).toBeGreaterThan(from);
        expect(to).toBeLessThanOrEqual(sceneById(scene).length);
      }
  });
  it("the cuts have the promised lengths", () => {
    const lengths = Object.fromEntries(
      CUTS.map((cut) => [cut.id, lengthOf(cut) - (cut.loopFade ?? 0)]),
    );
    expect(lengths).toMatchObject({
      "introduction-60s": 3600,
      "trailer-30s": 1800,
      "ad-15s": 900,
      "loop-execution-lab-hero-loop": 600,
      "loop-frame-analysis": 480,
      "loop-korean-backdash": 732,
      "loop-backdash-mistakes": 696,
    });
    const backdash = SCENES.filter(
      ({ id }) => id.startsWith("backdash") || id === "hands",
    ).reduce((sum, scene) => sum + scene.length, 0);
    expect(backdash / TOTAL_FRAMES).toBeGreaterThan(1 / 3);
    for (const cut of CUTS.filter((item) => item.loopFade))
      expect(lengths[cut.id]).toBeGreaterThanOrEqual(300);
  });
  it("every sound is on a frame of its scene", () => {
    for (const scene of SCENES)
      for (const cue of scene.cues?.() ?? []) {
        expect(cue.at, scene.id).toBeGreaterThanOrEqual(0);
        expect(cue.at, scene.id).toBeLessThan(scene.length);
      }
    expect(cuesOf(MASTER).length).toBeGreaterThan(200);
  });
});

describe("time", () => {
  const map = new TimeMap([
    [0, 0],
    [10, 10],
    [20, 0],
    [60, 10],
  ]);
  it("maps output frames to source frames, forwards and backwards", () => {
    expect([0, 5, 10, 15, 20, 40, 99].map((frame) => map.at(frame))).toEqual([
      0, 5, 10, 5, 0, 5, 10,
    ]);
    expect(rateLabel(map.rateAt(12))).toBe("Rewind");
    expect(rateLabel(map.rateAt(30))).toBe("25%");
    expect(rateLabel(map.rateAt(80))).toBe("Paused");
  });
  it("a press sounds each time it is shown going forward", () => {
    expect(map.passesOf(5)).toEqual([5, 40]);
    expect(map.outputOf(5, 20)).toBe(40);
  });
  it("chance is always the same chance", () =>
    expect([1, 2, 3].map(seeded)).toEqual([1, 2, 3].map(seeded)));
});
