import { describe, expect, it } from "vitest";
import {
  describeMove,
  explain,
  praise,
  type CoachContext,
} from "@/engine/coaching/explain";
import { defaultProfiles, namePadCodes } from "@/engine/input/bindings";
import { deviceById } from "@/controllers/registry";
import {
  buildSetup,
  moverOf,
  padCodes,
  padLabels,
  withPadCodes,
} from "@/controllers/setup";
import { makeLabels } from "@/composables/useLabels";
import { notesFor, possibleRoutes, techniqueById } from "@/techniques/library";
import { run, type RunOutput } from "./helpers";

/** Beats of one thumb on a d-pad: roll to down-back, back, let go, press again. */
const OPEN = "+b@0 -b@4 +b@7";
const round = (at: number): string =>
  `+d@${at} -d@${at + 3} -b@${at + 6} +b@${at + 8}`;
const pad = (text: string, options = {}): RunOutput =>
  run(text, {
    technique: "kbd",
    route: "trad",
    options: { overlapMs: 35, ...options },
  });

const kbd = techniqueById("kbd")!;
const trad = kbd.routes.find((route) => route.id === "trad")!;
const KEYS = defaultProfiles()[0].bindings;
const dualsense = buildSetup({
  device: deviceById("ps-dual"),
  bindings: KEYS,
  side: "p1",
  socd: "neutral",
});
namePadCodes(padLabels(dualsense));
const thumb: CoachContext = {
  bindings: withPadCodes(KEYS, padCodes(dualsense)),
  side: "p1",
  technique: kbd,
  mover: "thumb",
};

describe("Korean backdash with one thumb", () => {
  it("counts every round of the roll", () => {
    const { oks, codes } = pad(
      `${OPEN} ${round(18)} ${round(37)} ${round(56)}`,
    );
    expect([oks, codes]).toEqual([3, []]);
  });
  it("counts at full speed with timing checks", () => {
    const quick = (at: number): string =>
      `+d@${at} -d@${at + 2} -b@${at + 4} +b@${at + 6}`;
    const { oks, codes } = pad(`${OPEN} ${quick(18)} ${quick(35)}`, {
      isTimed: true,
      overlapMs: 0,
    });
    expect([oks, codes]).toEqual([2, []]);
  });
  it("lets a thumb lift straight from the corner, but says that back was not there", () => {
    const { reps } = pad(`${OPEN} +d@18 -d-b@22 +b@25`);
    expect(reps.map((rep) => [rep.isOk, rep.skippedMask])).toEqual([[true, 4]]);
    expect(praise(reps[0], thumb).what).toMatch(
      /back \(←\) was shorter than one game frame/,
    );
  });
  it("does not let that pass when timing is checked, because the game never sees back", () => {
    expect(
      pad(`${OPEN} +d@18 -d-b@20 +b@22 +d@33`, { isTimed: true, overlapMs: 0 })
        .oks,
    ).toBe(0);
  });
  it.each([
    ["a hair before down", "-b@22 -d@23.5"],
    ["a hair after down", "-d@22 -b@23"],
  ])("takes a lift with back %s", (_, lift) => {
    expect(pad(`${OPEN} +d@18 ${lift} +b@26`).oks).toBe(1);
  });
  it("explains a missing neutral", () => {
    const { codes, signals } = pad(`${OPEN} +d@18 -d@21 +d@32`);
    expect(codes).toEqual(["extraKey"]);
    const mistake = signals.flatMap((signal) =>
      signal.type === "mistake" ? [signal.mistake] : [],
    )[0];
    expect(explain(mistake, thumb)).toEqual({
      title: "Let go first",
      what: "Your thumb went to ↙ without letting go in between.",
      fix: "Let go of ← for a moment. Then press again.",
    });
  });
  it("goes on after a slip when the next round is right", () => {
    // The second round has no neutral. The third one is clean, so the fourth counts again.
    const { oks, codes } = pad(
      `${OPEN} ${round(18)} +d@37 -d@40 +d@50 -d@53 -b@56 +b@58 ${round(70)} ${round(89)}`,
    );
    expect(codes).toHaveLength(1);
    expect(oks).toBe(3);
  });
  it("takes a new double tap right after a slip", () => {
    const { oks, codes } = pad(
      `${OPEN} +d@18 -d@21 +d@32 -d-b@36 +b@45 -b@49 +b@53 ${round(65)}`,
    );
    expect([oks, codes]).toEqual([1, ["extraKey"]]);
  });
  it("asks for the opening again after a long pause", () => {
    const { group } = pad(`${OPEN} +d@18 -d@21 +d@32 -d-b@36 +b@120`);
    expect([group.lead.phase, group.lead.index]).toEqual(["running", 0]);
  });
  it("never invents a clean round", () => {
    expect(pad(`${OPEN} +d@18 -d@21 +d@32 -d@35 +d@46 -d@49 +d@60`).oks).toBe(
      0,
    );
  });
});

describe("words for one thumb", () => {
  it.each([
    [0, 4, "Press ←"],
    [4, 6, "Roll to ↙"],
    [6, 4, "Roll to ←"],
    [4, 0, "Let go of ←"],
    [2, 10, "Roll to ↘"],
    [2, 42, "Roll to ↘ and press △ together"],
    [0, 32, "Press △"],
    [10, 42, "Press △"],
    [4, 4, "Hold ←"],
  ])("from %i to %i", (from, to, text) => {
    expect(describeMove(from, to, thumb)).toBe(text);
  });
  it("mirrors on the right side", () => {
    expect(describeMove(4, 6, { ...thumb, side: "p2" })).toBe("Roll to ↘");
  });
  it("speaks of a lever on a stick", () => {
    expect([
      describeMove(4, 6, { ...thumb, mover: "lever" }),
      describeMove(4, 0, { ...thumb, mover: "lever" }),
    ]).toEqual(["Move to ↙", "Let the lever go to the middle"]);
  });
  it("keeps the words for keys", () => {
    expect(describeMove(4, 6, { bindings: KEYS, side: "p1" })).toBe(
      "Press S. Keep A held",
    );
  });
  it("knows which devices have one mover", () => {
    expect(
      ["ps-dual", "keyboard-tkl", "leverless-standard"].map((id) =>
        moverOf(deviceById(id)),
      ),
    ).toEqual(["thumb", null, null]);
  });
  it("writes a diagonal as one place", () => {
    const labels = makeLabels({
      bindings: thumb.bindings,
      side: "p1",
      notation: "keys",
      mover: "thumb",
    });
    expect([
      labels.state(6),
      labels.state(0),
      labels.state(42),
      labels.rest,
    ]).toEqual(["↙", "let go", "↘ + △", "let go"]);
  });
});

describe("advice for each method", () => {
  it("tells nobody to hold back when the method releases it", () => {
    const { tips, mistakes } = notesFor(kbd, trad);
    expect(tips[0]).toMatch(/Let go of back once in every round/);
    expect(tips.join(" ")).not.toMatch(/never moves|held/);
    expect(mistakes[0]).toMatch(/Holding back the whole time/);
  });
  it("keeps the advice for a held back", () => {
    expect(notesFor(kbd, kbd.routes[0]).tips[0]).toMatch(/Back never moves/);
  });
  it("leaves out what a d-pad cannot do", () => {
    expect(possibleRoutes(kbd.routes, false).map((route) => route.id)).toEqual([
      "trad",
      "step",
    ]);
    expect(possibleRoutes(kbd.routes)).toHaveLength(3);
  });
});
