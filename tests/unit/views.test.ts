import { describe, expect, it } from "vitest";
import { NEXT_VIEWS, type PracticeViewId } from "@/stores/displaySettings";

const walk = (
  from: PracticeViewId,
  steps: number,
): (PracticeViewId | undefined)[] => {
  const seen: (PracticeViewId | undefined)[] = [from];
  for (let step = 0; step < steps; step++) {
    const last = seen.at(-1);
    seen.push(last && NEXT_VIEWS[last]);
  }
  return seen;
};

describe("the icon for the next view", () => {
  it("goes from the hands in a corner to both, to the fighter in a corner, and around again", () => {
    expect(walk("corner", 3)).toEqual([
      "corner",
      "both",
      "cornerFighter",
      "corner",
    ]);
  });
  it("changes between the two views that show only one of them", () => {
    expect(walk("character", 2)).toEqual(["character", "hands", "character"]);
  });
});
