import { describe, expect, it } from "vitest";
import { BIT } from "@/types/input";
import type { LaneBar } from "@/engine/session/lane";
import { noteOf } from "@/engine/audio/soundEngine";
import { notationOf } from "@/engine/input/direction";
import { anchorOf, chipsOf } from "@/render/stepLane";
import { techniqueById } from "@/techniques/library";

const { fwd, back, down } = BIT;

describe("the notation of the game", () => {
  it("writes directions, neutral and attacks", () => {
    expect(
      [fwd, down, back, down | fwd, down | back, 0].map(notationOf),
    ).toEqual(["f", "d", "b", "d/f", "d/b", "N"]);
    expect(
      [BIT["2"], down | fwd | BIT["2"], BIT["1"] | BIT["2"]].map(notationOf),
    ).toEqual(["2", "d/f+2", "1+2"]);
  });
  it("writes the electric as f, N, d, d/f+2", () => {
    expect(
      techniqueById("ewgf")!.routes[0].opening.map((step) =>
        notationOf(step.mask),
      ),
    ).toEqual(["f", "N", "d", "d/f+2"]);
  });
});

describe("the notes", () => {
  it("are one thump for the accent, low for down, and high for neutral", () => {
    expect([
      noteOf(back, true),
      noteOf(down, false),
      noteOf(fwd, false),
      noteOf(0, false),
    ]).toEqual(["thump", "low", "middle", "high"]);
  });
});

describe("the rhythm lane", () => {
  const bar = (
    input: LaneBar["input"],
    from: number,
    to: number | null,
  ): LaneBar => ({ input, from, to, isWrong: false }) as LaneBar;
  it("knows what stays held through the loop", () => {
    const [socd] = techniqueById("kbd")!.routes.filter(
      (route) => route.id === "socd",
    );
    expect(anchorOf(socd)).toBe(back);
    expect(anchorOf(techniqueById("ewgf")!.routes[0])).toBe(0);
  });
  it("draws keys that are down together as one press", () => {
    const chips = chipsOf(
      [bar("down", 0, 10), bar("fwd", 4, 10), bar("2", 4.2, 10)],
      12,
    );
    expect(chips.map((chip) => chip.mask)).toEqual([
      down,
      down | fwd | BIT["2"],
    ]);
  });
  it("lets a key that is still down reach to now", () => {
    expect(chipsOf([bar("fwd", 2, null)], 9)).toMatchObject([
      { from: 2, to: 9, mask: fwd },
    ]);
  });
});
