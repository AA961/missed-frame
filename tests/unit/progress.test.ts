import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import type { AttemptRecord, RepResult } from "@/types/result";
import {
  byDay,
  drillFor,
  filterAttempts,
  median,
  mistakeCounts,
  recommend,
  summarise,
  syncHistogram,
} from "@/engine/analytics/analytics";
import { ChallengeRun, EnduranceRun, PlanRun } from "@/engine/session/goals";
import { TrainingDatabase } from "@/engine/storage/database";
import { CHALLENGES } from "@/techniques/challenges";
import { baseRouteId } from "@/techniques/library";

const attempt = (over: Partial<AttemptRecord> = {}): AttemptRecord => ({
  at: Date.now(),
  techniqueId: "kbd",
  routeId: "main",
  character: "kazuya",
  side: "p1",
  mode: "rhythm",
  speedClass: "untimed",
  speed: 1,
  isOk: true,
  verdict: "correct",
  frames: 17,
  ms: 283,
  ...over,
});
const rep = (isOk: boolean, t = 0): RepResult => ({
  isOk,
  verdict: isOk ? "correct" : "miss",
  segments: [],
  t,
  startT: t,
  frames: 17,
  routeId: "main",
});
const challenge = (id: string) => CHALLENGES.find((item) => item.id === id)!;

describe("statistics", () => {
  it("says nothing about nothing", () => {
    expect(summarise([])).toMatchObject({
      attempts: 0,
      accuracy: null,
      averageFrames: null,
      spread: null,
    });
    expect(recommend([], String, String)).toEqual([]);
  });

  it("counts streaks, accuracy and lengths from clean reps", () => {
    const list = [
      attempt({ frames: 20 }),
      attempt({ frames: 16 }),
      attempt({ isOk: false, code: "overlap", frames: 90 }),
      attempt({ frames: 18 }),
    ];
    expect(summarise(list)).toMatchObject({
      attempts: 4,
      successes: 3,
      accuracy: 0.75,
      bestStreak: 2,
      currentStreak: 1,
      medianFrames: 18,
      fastestFrames: 16,
      averageFrames: 18,
    });
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });

  it("keeps sides and timing settings apart", () => {
    const list = [
      attempt(),
      attempt({ side: "p2" }),
      attempt({ speedClass: "full" }),
      attempt({ speedClass: "slow" }),
    ];
    expect(filterAttempts(list, { side: "p2" })).toHaveLength(1);
    expect(filterAttempts(list, { speedClass: "full" })).toHaveLength(1);
  });

  it("groups mistakes, days and punch timing", () => {
    const list = [
      attempt({ isOk: false, code: "overlap" }),
      attempt({ isOk: false, code: "overlap" }),
      attempt({ isOk: false, code: "extraKey" }),
      attempt({ sync: 0 }),
      attempt({ sync: 14 }),
    ];
    expect(mistakeCounts(list)[0]).toEqual({
      code: "overlap",
      count: 2,
      share: 2 / 3,
    });
    const days = byDay(list, {}, 7, Date.now());
    expect([days.length, days[6].attempts, days[0].attempts]).toEqual([
      7, 5, 0,
    ]);
    const bins = syncHistogram(list);
    expect([
      bins.find((bin) => bin.sync === 0)?.count,
      bins.find((bin) => bin.sync === 6)?.count,
    ]).toEqual([1, 1]);
  });

  it("recommends the weak side and the most common mistake", () => {
    const list = [
      ...Array.from({ length: 20 }, () => attempt()),
      ...Array.from({ length: 20 }, (_, index) =>
        attempt({
          side: "p2",
          ...(index % 2 ? { isOk: false, code: "overlap" as const } : {}),
        }),
      ),
    ];
    const found = recommend(list, String, String);
    expect(found.find((item) => item.id === "side-kbd")?.action).toMatchObject({
      side: "p2",
    });
    expect(found.find((item) => item.id === "mistake-kbd")?.action).toEqual(
      drillFor("overlap", "kbd"),
    );
  });
});

describe("goals", () => {
  it("wins a streak only with clean reps in a row", () => {
    const run = new ChallengeRun(challenge("kbd5"), "p1");
    run.begin(0);
    [true, true, true, false, true, true, true, true].forEach((isOk) =>
      run.rep(rep(isOk), "p1"),
    );
    expect([run.state, run.score]).toEqual(["running", 4]);
    run.rep(rep(true), "p1");
    expect(run.state).toBe("won");
  });

  it("loses a no-mistake run on the first slip, and a timed run when time is up", () => {
    const strict = new ChallengeRun(challenge("kbd30s"), "p1");
    strict.begin(0);
    strict.rep(rep(false), "p1");
    expect(strict.state).toBe("lost");
    const timed = new ChallengeRun(challenge("kbdMost"), "p1");
    timed.begin(0);
    for (let index = 0; index < 20; index++) timed.rep(rep(true), "p1");
    timed.tick(9_900, 0);
    expect(timed.state).toBe("running");
    timed.tick(10_000, 0);
    expect(timed.state).toBe("won");
  });

  it("asks for the other side when one is done", () => {
    const run = new ChallengeRun(challenge("kbdSides"), "p2");
    run.begin(0);
    for (let index = 0; index < 10; index++) run.rep(rep(true), "p2");
    expect([run.state, run.wantedSide]).toEqual(["running", "p1"]);
    for (let index = 0; index < 10; index++) run.rep(rep(true), "p1");
    expect(run.state).toBe("won");
  });

  it("compares the start of an endurance set with its end", () => {
    const run = new EnduranceRun(60, 0);
    for (let second = 0; second < 60; second++)
      run.rep(rep(second < 40, second * 1000));
    run.tick(60_000);
    expect(run.isOver).toBe(true);
    expect(run.status.note).toContain("fell 100 points");
  });

  it("walks through a plan by reps, time and rest", () => {
    const run = new PlanRun(
      {
        id: "x",
        name: "X",
        summary: "",
        blocks: [
          { techniqueId: "kbd", mode: "rhythm", reps: 2 },
          { techniqueId: "kbd", mode: "rhythm", seconds: 5, isRest: true },
        ],
      },
      0,
    );
    expect([
      run.rep(rep(true)),
      run.rep(rep(false)),
      run.rep(rep(true)),
    ]).toEqual([false, false, true]);
    run.next(1000);
    expect([run.rep(rep(true)), run.tick(5000), run.tick(6000)]).toEqual([
      false,
      false,
      true,
    ]);
    run.next(6000);
    expect(run.isOver).toBe(true);
  });
});

describe("storage", () => {
  it("keeps attempts, replays and practice time in the browser", async () => {
    const database = new TrainingDatabase();
    expect(await database.connect()).toBe(true);
    await database.putMany("attempts", [attempt(), attempt({ side: "p2" })]);
    await database.put("practice", { day: "2026-01-02", seconds: 90 });
    const again = new TrainingDatabase();
    await again.connect();
    expect((await again.all("attempts")).map((item) => item.side)).toEqual([
      "p1",
      "p2",
    ]);
    expect(await again.all("practice")).toEqual([
      { day: "2026-01-02", seconds: 90 },
    ]);
    await again.clear("attempts");
    expect(await again.all("attempts")).toEqual([]);
  });

  it("folds route variants together", () => {
    expect(baseRouteId("main~2")).toBe("main");
  });
});
