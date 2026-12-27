import { describe, expect, it } from "vitest";
import { giveBack, lend, stillLent } from "@/stores/loans";
import { defaultSettings } from "@/stores/settings";
import { CHARACTERS } from "@/types/technique";
import { TECHNIQUES } from "@/techniques/library";
import {
  characterBySlug,
  findTechnique,
  slugOf,
  slugOfCharacter,
  techniqueBySlug,
  TECHNIQUE_SLUGS,
} from "@/techniques/slugs";
import { writeGuide } from "@/techniques/guide";
import { MENU, PAGE_ROUTES, pageOfPath } from "@/utilities/pages";
import { isEmptyLink, readLink } from "@/utilities/deepLink";

describe("addresses of the trainer", () => {
  it("leads from every page to its address and back", () => {
    for (const [id, path] of Object.entries(PAGE_ROUTES))
      expect([pageOfPath(path), pageOfPath(`${path}/`)]).toEqual([id, id]);
    expect(MENU.every((item) => item.id in PAGE_ROUTES)).toBe(true);
  });
  it("is no trainer page on public addresses", () => {
    for (const path of [
      "/",
      "/techniques/korean-backdash",
      "/characters",
      "/characters/kazuya",
      "/practice/more",
    ])
      expect(pageOfPath(path)).toBeNull();
  });
});

describe("technique and character addresses", () => {
  it("gives every technique its own address", () => {
    expect(new Set(TECHNIQUE_SLUGS).size).toBe(TECHNIQUES.length);
    for (const item of TECHNIQUES)
      expect(techniqueBySlug(slugOf(item))).toBe(item);
    for (const id of CHARACTERS)
      expect(characterBySlug(slugOfCharacter(id))).toBe(id);
  });
  it("has the addresses people expect", () => {
    for (const slug of [
      "korean-backdash",
      "forward-dash",
      "wavedash",
      "crouch-dash",
      "wind-god-fist",
      "electric-wind-god-fist",
      "perfect-electric",
      "dash-block",
    ])
      expect(techniqueBySlug(slug), slug).toBeDefined();
  });
  it("finds ids and short names", () => {
    expect(findTechnique("KBD")?.id).toBe("kbd");
    expect(findTechnique("sidestep")?.id).toBe("sidestepUp");
    expect(findTechnique("")).toBeUndefined();
  });
  it("writes a guide for every technique without inventing anything", () => {
    for (const technique of TECHNIQUES) {
      const guide = writeGuide(technique);
      expect(guide.methods.length, technique.id).toBeGreaterThan(0);
      expect(guide.pad.method.steps.length, technique.id).toBeGreaterThan(0);
      expect(guide.related.some((item) => item.id === technique.id)).toBe(
        false,
      );
      for (const method of guide.methods)
        expect(technique.routes).toContain(method.route);
    }
  });
  it("does not tell a thumb to hold left and right together", () => {
    const guide = writeGuide(findTechnique("kbd")!);
    expect(guide.methods[0].route.needsNeutralSocd).toBe(true);
    expect(guide.pad.method.route.needsNeutralSocd).toBeFalsy();
  });
});

describe("links into the trainer", () => {
  it("reads what fits", () => {
    const link = readLink(
      {
        technique: "ewgf",
        character: "reina",
        side: "P2",
        mode: "rhythm",
        speed: "50",
        timing: "on",
        device: "leverless",
      },
      "kazuya",
    );
    expect({ ...link, technique: link.technique?.id }).toEqual({
      technique: "ewgf",
      character: "reina",
      side: "p2",
      mode: "rhythm",
      speed: 0.5,
      isTimed: true,
      deviceId: "leverless-standard",
    });
  });
  it("leaves out everything it does not know", () => {
    expect(
      isEmptyLink(
        readLink(
          {
            technique: "nope",
            character: "x",
            side: "p3",
            mode: "custom",
            speed: "9999",
            timing: "1",
            device: "<script>",
            method: "full",
            other: "1",
          },
          "kazuya",
        ),
      ),
    ).toBe(true);
    expect(
      isEmptyLink(
        readLink({ speed: "-5", side: null, technique: ["", "kbd"] }, "kazuya"),
      ),
    ).toBe(true);
  });
  it("picks a character who has the technique", () => {
    expect(readLink({ technique: "mist-step" }, "reina").character).toBe(
      "kazuya",
    );
    expect(
      readLink({ technique: "mist-step", character: "jin" }, "reina").character,
    ).toBe("kazuya");
    expect(readLink({ technique: "kbd" }, "reina").character).toBeUndefined();
  });
  it("only takes a method the character has", () => {
    expect(
      readLink({ technique: "ewgf", method: "slide" }, "kazuya").routeId,
    ).toBe("slide");
    expect(
      readLink({ technique: "ewgf", method: "slide" }, "jin").routeId,
    ).toBeUndefined();
  });
});

describe("choices that came with a link", () => {
  const change = (state: ReturnType<typeof defaultSettings>) => (): void => {
    Object.assign(state, { techniqueId: "ewgf", side: "p2", speed: 0.5 });
    state.routes.ewgf = "mist";
  };
  it("are not saved", () => {
    const state = defaultSettings();
    const before = structuredClone(state);
    const loans = lend(state, [], change(state));
    expect(state.techniqueId).toBe("ewgf");
    expect(giveBack(state, loans)).toEqual(before);
  });
  it("become the player's own once changed", () => {
    const state = defaultSettings();
    const loans = lend(state, [], change(state));
    state.speed = 0.8;
    const left = stillLent(state, loans);
    expect(left.some((loan) => loan.key === "speed")).toBe(false);
    expect(giveBack(state, left)).toMatchObject({
      speed: 0.8,
      techniqueId: "kbd",
      side: "p1",
    });
  });
  it("remember the first own choice through a second link", () => {
    const state = defaultSettings();
    const first = lend(state, [], change(state));
    const second = lend(state, first, () => {
      state.techniqueId = "wavedash";
      state.side = "p1";
    });
    expect(giveBack(state, second)).toMatchObject({
      techniqueId: "kbd",
      side: "p1",
      speed: 0.6,
      routes: {},
    });
  });
  it("leave other settings alone", () => {
    const state = defaultSettings();
    const loans = lend(state, [], change(state));
    state.theme = "gold";
    expect(giveBack(state, loans).theme).toBe("gold");
  });
});
