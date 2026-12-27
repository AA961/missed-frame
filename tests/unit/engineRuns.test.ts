import { describe, expect, it } from "vitest";
import { runEverything, type EngineRun } from "../fixtures/engineRuns";
import before from "../fixtures/engine-runs.json";

/** The Vue + Vite version and this one get the same key presses at the same moments. Nothing they work out may differ. */
describe("the engine still answers as it did before the Nuxt migration", () => {
  const expected = before as Record<string, EngineRun>;
  const now = runEverything();
  it("plays the same techniques, routes and characters", () => {
    expect(Object.keys(now)).toEqual(Object.keys(expected));
  });
  it("gives the same repetitions, mistakes, movement, sounds, recordings and replays", () => {
    const changed = Object.keys(expected).filter(
      (name) => JSON.stringify(now[name]) !== JSON.stringify(expected[name]),
    );
    expect(changed).toEqual([]);
  });
});
