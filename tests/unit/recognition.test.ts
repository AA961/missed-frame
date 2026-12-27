import { describe, expect, it } from "vitest";
import { FRAME_MS } from "@/engine/timing/constants";
import { ReferenceTimeline } from "@/engine/recognition/reference";
import { TECHNIQUES, routesFor } from "@/techniques/library";
import { perfectEvents, run, runEvents, script } from "./helpers";

// Keep back held: b, n, b, then db, b, b+f, b
const OPEN = "+b@0 -b@4 +b@7";
const LOOP_1 = "+d@18 -d@20 +f@22 -f@24";
const LOOP_2 = "+d@35 -d@37 +f@39 -f@41";

describe("every playable technique accepts its own reference input", () => {
  const cases = TECHNIQUES.flatMap((technique) =>
    technique.characters.flatMap((character) =>
      routesFor(technique, character).map((route) => ({
        technique,
        character,
        route,
      })),
    ),
  );
  it.each(
    cases.map(
      (item) =>
        [
          `${item.technique.id}/${item.route.id} as ${item.character}`,
          item,
        ] as const,
    ),
  )("%s", (_, { technique, character, route }) => {
    const reps = 3;
    const events = perfectEvents(technique.id, route.id, character, reps);
    for (const isTimed of [true, false]) {
      const result = runEvents(events, {
        technique: technique.id,
        route: route.id,
        character,
        options: { isTimed, tolerance: 0 },
      });
      expect(result.codes).toEqual([]);
      expect(result.oks).toBeGreaterThanOrEqual(reps);
    }
  });
});

describe("Korean backdash, back held", () => {
  const kbd = { technique: "kbd", route: "socd" };
  it("counts one rep per cancel", () => {
    const result = run(`${OPEN} ${LOOP_1} ${LOOP_2}`, kbd);
    expect(result.oks).toBe(2);
    expect(result.codes).toEqual([]);
  });
  it("measures the cancel frame", () => {
    const result = run(`${OPEN} ${LOOP_1}`, {
      ...kbd,
      options: { isTimed: true },
    });
    expect(result.reps[0].cancelFrame).toBe(12);
    expect(result.reps[0].verdict).toBe("perfect");
  });
  it("needs the opening double tap", () => {
    const result = run("+b@0 +d@10 -d@12 +f@14 -f@16", kbd);
    expect(result.oks).toBe(0);
    expect(result.codes[0]).toBe("extraKey");
  });
  it("ends the chain when back is released, and S and D alone cannot revive it", () => {
    const result = run(
      `${OPEN} ${LOOP_1} -b@30 +d@40 -d@42 +f@44 -f@46 +d@50 -d@52`,
      kbd,
    );
    expect(result.oks).toBe(1);
    expect(result.codes[0]).toBe("wrongStart");
    expect(result.signals.some((signal) => signal.type === "chainEnd")).toBe(
      true,
    );
  });
  it("counts letting go of back in the middle of a cancel as a mistake", () => {
    expect(run(`${OPEN} +d@18 -d@20 -b@22`, kbd).codes).toEqual([
      "releasedAnchor",
    ]);
    expect(run(`${OPEN} -b@12`, kbd).codes).toEqual(["releasedAnchor"]);
  });
  it("starts again after a new double tap", () => {
    const result = run(
      `${OPEN} ${LOOP_1} -b@30 +b@60 -b@64 +b@67 +d@78 -d@80 +f@82 -f@84`,
      kbd,
    );
    expect(result.oks).toBe(2);
  });
  it("names a down and forward overlap", () => {
    const result = run(`${OPEN} +d@18 +f@20 -d@23 -f@25`, kbd);
    expect(result.codes).toEqual(["overlap"]);
    const mistake = result.reps[0].mistake;
    expect(mistake?.input).toBe("fwd");
    expect(mistake?.expectedRelease).toEqual(["down"]);
  });
  it("carries on after an overlap while back is still held", () => {
    const result = run(`${OPEN} +d@18 +f@20 -d@23 -f@25 ${LOOP_2}`, kbd);
    expect(result.codes).toEqual(["overlap"]);
    expect(result.oks).toBe(1);
  });
  it("lets a short overlap through when the allowance permits it, and reports it", () => {
    const result = run(`${OPEN} +d@18 +f@20 -d@21 -f@23`, {
      ...kbd,
      options: { overlapMs: 35 },
    });
    expect(result.oks).toBe(1);
    expect(result.reps[0].overlapMs).toBeGreaterThan(15);
  });
  it("spots a missing neutral when down is tapped twice", () => {
    const result = run(`${OPEN} +d@18 -d@20 +d@22`, kbd);
    expect(result.codes).toEqual(["extraKey"]);
  });
  it("flags an early and a late cancel only with timing on", () => {
    const early = `${OPEN} +d@12 -d@14 +f@16 -f@18`;
    const late = `${OPEN} +d@28 -d@30 +f@32 -f@34`;
    expect(run(early, { ...kbd, options: { isTimed: true } }).codes).toEqual([
      "timingEarly",
    ]);
    expect(run(late, { ...kbd, options: { isTimed: true } }).codes).toEqual([
      "timingLate",
    ]);
    expect(
      run(early, { ...kbd, options: { isTimed: true } }).reps[0].mistake
        ?.deltaFrames,
    ).toBe(-5);
    expect(run(early, kbd).oks).toBe(1);
    expect(run(late, kbd).oks).toBe(1);
  });
  it("accepts very long pauses with timing off", () => {
    const result = run("+b@0 -b@90 +b@400 +d@900 -d@1400 +f@1900 -f@2500", kbd);
    expect(result.oks).toBe(1);
  });
  it("recognises a snap tap keyboard", () => {
    const release = 22 * FRAME_MS;
    const events = [
      ...script(`${OPEN} +d@18 -d@20`),
      { t: release, input: "back" as const, isDown: false, code: "b" },
      { t: release + 1, input: "fwd" as const, isDown: true, code: "f" },
    ];
    expect(runEvents(events, kbd).codes).toEqual(["snapTap"]);
  });
  it("stops when every key is released", () => {
    const result = run(`${OPEN} ${LOOP_1} -b@30`, kbd);
    expect(result.group.lead.phase).toBe("idle");
  });
});

describe("Korean backdash, traditional", () => {
  it("releases and presses back again", () => {
    expect(
      run(`${OPEN} +d@18 -d@20 -b@22 +b@24 +d@35 -d@37 -b@39 +b@41`, {
        technique: "kbd",
        route: "trad",
      }).oks,
    ).toBe(2);
  });
});

describe("wavedash", () => {
  const wave = { technique: "wavedash", route: "full" };
  const cycle = (at: number): string =>
    `+f@${at} -f@${at + 3} +d@${at + 5} +f@${at + 7} -d@${at + 12} -f@${at + 15}`;
  it("counts consecutive waves", () => {
    const result = run(`${cycle(0)} ${cycle(18)} ${cycle(36)}`, wave);
    expect(result.oks).toBe(3);
    expect(result.codes).toEqual([]);
  });
  it.each([
    ["missing neutral", "+f@0 +d@5 +f@9", "overlap"],
    ["missing down", "+f@0 -f@3 +f@6", "extraKey"],
    ["missing diagonal", "+f@0 -f@3 +d@5 -d@8 +f@9", "missingDiagonal"],
    ["wrong release order", "+f@0 -f@3 +d@5 +f@7 -f@12 -d@20", "releasedEarly"],
  ])("%s", (_, text, code) => {
    const result = run(text, wave);
    expect(result.oks).toBe(0);
    expect(result.codes[0]).toBe(code);
  });
  it("missing cancel forward", () => {
    const together = "+f@0 -f@3 +d@5 +f@7 -d-f@12";
    expect(
      run(together, { ...wave, options: { isTimed: true } }).reps[0].isOk,
    ).toBe(false);
    expect(run(together, wave).reps[0].skippedMask).toBe(8);
  });
  it("starts a new chain after a pause", () => {
    const result = run(
      "+f@0 -f@3 +d@5 +f@7 -d@12 -f@14 +f@60 -f@63 +d@65 +f@67",
      { technique: "wavedash", route: "short" },
    );
    expect(result.codes).toEqual([]);
    expect(result.oks).toBe(2);
  });
});

describe("electrics", () => {
  const electric = {
    technique: "ewgf",
    route: "full",
    options: { isTimed: true },
  };
  const motion = "+f@0 -f@3 +d@5";
  const verdictOf = (text: string, setup = electric): string | undefined =>
    run(text, setup).reps[0]?.verdict;

  it("same frame is an electric", () =>
    expect(verdictOf(`${motion} +f+2@7`)).toBe("electric"));
  it("punch key first in the same frame is an electric", () =>
    expect(verdictOf(`${motion} +2@7.1 +f@7.6`)).toBe("electric"));
  it("forward key first in the same frame is an electric", () =>
    expect(verdictOf(`${motion} +f@7.1 +2@7.7`)).toBe("electric"));
  it("a few milliseconds across a frame boundary is not", () => {
    const events = [
      ...script(motion),
      { t: 8 * FRAME_MS - 2, input: "fwd" as const, isDown: true, code: "f" },
      { t: 8 * FRAME_MS + 1, input: "2" as const, isDown: true, code: "2" },
    ];
    const [rep] = runEvents(events, electric).reps;
    expect(rep.verdict).toBe("wgf");
    expect(rep.electric?.sync).toBe(1);
    expect(rep.electric?.syncMs).toBeCloseTo(3);
  });
  it("one frame early", () => {
    const [rep] = run(`${motion} +2@6 +f@7`, electric).reps;
    expect(rep.isOk).toBe(false);
    expect(rep.verdict).toBe("early");
    expect(rep.electric?.sync).toBe(-1);
    expect(rep.mistake?.code).toBe("attackEarly");
  });
  it.each([1, 2, 5])("%i frames late", (late) => {
    const [rep] = run(`${motion} +f@7 +2@${7 + late}`, electric).reps;
    expect(rep.isOk).toBe(false);
    expect(rep.verdict).toBe("wgf");
    expect(rep.electric?.sync).toBe(late);
    expect(rep.mistake?.code).toBe("attackLate");
  });
  it("a punch held from before does not count", () => {
    const result = run(`+2@0 +f@4 -f@7 +d@9 +f@11`, electric);
    expect(result.oks).toBe(0);
  });
  it("a punch during the motion is called early", () => {
    expect(run("+f@0 -f@3 +2@4", electric).codes).toEqual(["attackEarly"]);
  });
  it("missing diagonal", () =>
    expect(run(`${motion} -d@7 +f+2@8`, electric).codes[0]).toBe(
      "missingDiagonal",
    ));
  it("wrong punch", () =>
    expect(run(`${motion} +f+1@7`, electric).codes[0]).toBe("wrongAttack"));
  it("timing off gives correct motion, never an electric it did not earn", () => {
    const result = run(`${motion} +f@7 +2@12`, {
      technique: "ewgf",
      route: "full",
    });
    expect(result.oks).toBe(1);
    expect(result.reps[0].verdict).toBe("correct");
    expect(result.reps[0].electric?.sync).toBe(5);
  });
  it("Kazuya shortcut", () => {
    const [rep] = run("+f@0 -f@2 +d+f+2@4", {
      ...electric,
      route: "mist",
    }).reps;
    expect(rep.verdict).toBe("electric");
    expect(rep.electric?.route).toBe("f, n, df");
  });
  it("names the full motion when the shortcut has a down frame in it", () => {
    const [rep] = run("+f@0 -f@2 +d@4 +f+2@5", {
      ...electric,
      route: "mist",
    }).reps;
    expect(rep.electric?.route).toBe("f, n, d, df");
  });
  it("Jin has no shortcut on 2", () => {
    expect(
      TECHNIQUES.filter((item) => item.id === "ewgf")
        .flatMap((item) => routesFor(item, "jin"))
        .map((route) => route.id),
    ).toEqual(["full"]);
  });
});

describe("perfect electric", () => {
  const perfect = {
    technique: "pewgf",
    route: "mist",
    options: { isTimed: true },
  };
  it("needs one frame per step", () => {
    const [rep] = run("+f@0 -f@1 +d+f+2@2", perfect).reps;
    expect(rep.verdict).toBe("perfectElectric");
    expect(rep.electric?.startup).toBe(13);
  });
  it("an extra frame gives an electric that is not perfect", () => {
    const [rep] = run("+f@0 -f@2 +d+f+2@3", perfect).reps;
    expect(rep.isOk).toBe(false);
    expect(rep.verdict).toBe("electric");
    expect(rep.mistake).toMatchObject({
      code: "slowMotion",
      deltaFrames: 1,
      segmentMask: 8,
    });
  });
  it("perfect speed with a late punch", () => {
    const [rep] = run("+f@0 -f@1 +d+f@2 +2@3", perfect).reps;
    expect(rep.verdict).toBe("wgf");
    expect(rep.electric).toMatchObject({ motionFrames: 2, sync: 1 });
  });
  it("the full motion reaches i14 at best", () => {
    const [rep] = run("+f@0 -f@1 +d@2 +f+2@3", {
      ...perfect,
      route: "full",
    }).reps;
    expect(rep.verdict).toBe("perfectElectric");
    expect(rep.electric?.startup).toBe(14);
  });
});

describe("Wind God Fist", () => {
  const wgf = { technique: "wgf", options: { isTimed: true } };
  it("punch inside the crouch dash", () =>
    expect(run("+f@0 -f@3 +d@5 +f@7 +2@11", wgf).reps[0].verdict).toBe("wgf"));
  it("punch after the crouch dash is over fails", () => {
    const result = run("+f@0 -f@3 +d@5 +f@7 +2@30", wgf);
    expect(result.oks).toBe(0);
  });
  it("an electric still counts", () =>
    expect(run("+f@0 -f@3 +d@5 +f@7.1 +2@7.4", wgf).reps[0].verdict).toBe(
      "electric",
    ));
  it("the punch first in the same frame counts too", () =>
    expect(run("+f@0 -f@3 +d@5 +2@7.1 +f@7.4", wgf).reps[0].verdict).toBe(
      "electric",
    ));
});

describe("holds and learning mode", () => {
  it("a crouch must be held", () => {
    expect(run("+d@0 -d@5", { technique: "crouch" }).codes).toEqual([
      "holdTooShort",
    ]);
    expect(run("+d@0 -d@25", { technique: "crouch" }).oks).toBe(1);
  });
  it("a wrong first key is counted once", () => {
    expect(run("+d@0 -d@3 +f@6 -f@9", { technique: "kbd" }).codes).toEqual([
      "wrongStart",
      "wrongStart",
    ]);
    expect(run("+d+f@0 -d-f@3", { technique: "kbd" }).codes).toEqual([
      "wrongStart",
    ]);
  });
  it("learning mode lets the step be retried", () => {
    const result = run("+f@0 +u@4 -u@8 -f@12 +d@16 +f@20", {
      technique: "crouchDash",
      options: { shouldRetryStep: true },
    });
    expect(result.codes).toEqual(["extraKey"]);
    expect(result.oks).toBe(1);
  });
  it("key repeat and stopping add nothing", () => {
    const result = run("+b@0 -b@4 +b@7 -b@15", { technique: "backdash" });
    expect(result.reps).toHaveLength(1);
  });
});

describe("reference timeline", () => {
  it("mirrors the loop and keeps back held", () => {
    const route = TECHNIQUES.find((item) => item.id === "kbd")?.routes[0];
    if (!route) throw new Error("missing");
    const timeline = new ReferenceTimeline(route, 2);
    expect(timeline.cycle).toBe(17);
    expect(timeline.maskAt(8)).toBe(4);
    expect(
      timeline.events.filter((event) => event.input === "back"),
    ).toHaveLength(4);
  });
});
