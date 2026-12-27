import { describe, expect, it } from "vitest";
import { TECHNIQUES, techniqueById } from "@/techniques/library";
import { CHALLENGES } from "@/techniques/challenges";
import { ELECTRIC_LEVELS, PROGRESSION, buildSession } from "@/techniques/plans";
import { parseSequence, SequenceError } from "@/techniques/parseSequence";
import { formatSequence, toDraft } from "@/techniques/formatSequence";
import { SOURCES, TIMING_FACTS } from "@/engine/timing/constants";
import { toTechnique } from "@/stores/settings";

describe("technique library", () => {
  it("has unique ids, a purpose and known sources", () => {
    expect(new Set(TECHNIQUES.map((item) => item.id)).size).toBe(
      TECHNIQUES.length,
    );
    for (const item of TECHNIQUES) {
      expect(item.purpose.length, item.id).toBeGreaterThan(5);
      for (const source of item.sources)
        expect(SOURCES[source], `${item.id}: ${source}`).toBeDefined();
    }
    for (const fact of TIMING_FACTS)
      expect(SOURCES[fact.source], fact.id).toBeDefined();
  });

  it("has every technique that plans and challenges point to", () => {
    const plans = [
      ...PROGRESSION,
      ...ELECTRIC_LEVELS,
      buildSession(15, true),
      buildSession(5, false),
    ];
    const ids = [
      ...plans.flatMap((plan) => plan.blocks.map((block) => block.techniqueId)),
      ...CHALLENGES.map((item) => item.techniqueId),
    ];
    for (const id of ids) if (id) expect(techniqueById(id), id).toBeDefined();
  });

  it.each([5, 10, 15, 20, 30, 42])(
    "builds a %i minute session of that length",
    (minutes) => {
      const total = buildSession(minutes, true).blocks.reduce(
        (sum, block) => sum + (block.seconds ?? 0),
        0,
      );
      expect(Math.abs(total - minutes * 60)).toBeLessThan(5);
    },
  );
});

describe("custom drills", () => {
  it.each(["", "n f", "f x", "f | b | d", "d", "f(9-2)", "f | b n b"])(
    'rejects "%s" with a reason',
    (text) => {
      expect(() => parseSequence(text)).toThrow(SequenceError);
    },
  );

  it("writes the visual draft back as the same sequence", () => {
    for (const technique of TECHNIQUES) {
      for (const route of technique.routes) {
        const text = formatSequence(toDraft(route.opening, route.loop));
        const again = parseSequence(text);
        const shape = (steps: typeof again.opening) =>
          steps.map((step) => [
            step.mask,
            step.minHold ?? 0,
            step.isOptional ?? false,
          ]);
        expect(shape(again.opening), `${technique.id}: ${text}`).toEqual(
          shape(route.opening),
        );
        expect(shape(again.loop), `${technique.id}: ${text}`).toEqual(
          shape(route.loop),
        );
      }
    }
  });

  it("turns a saved drill into a technique, or nothing when it is broken", () => {
    const drill = {
      id: "x",
      name: "Mine",
      lines: ["f n d df:2"],
      characters: ["kazuya" as const],
      purpose: "",
      electricButton: "2" as const,
    };
    expect(toTechnique(drill)).toMatchObject({
      id: "x",
      category: "custom",
      isCustom: true,
      electric: { button: "2" },
    });
    expect(toTechnique({ ...drill, lines: ["zzz"] })).toBeNull();
  });
});
