import { describe, expect, it } from "vitest";
import {
  assignBinding,
  defaultProfiles,
  findConflict,
  keyFor,
  toAbsolute,
  type Bindings,
} from "@/engine/input/bindings";
import { InputRouter } from "@/engine/input/inputRouter";
import { parseSettings, defaultSettings } from "@/stores/settings";

const profile = (id: string): Bindings =>
  structuredClone(defaultProfiles().find((item) => item.id === id)!.bindings);
const press = (router: InputRouter, code: string, t = 0): string[] =>
  router.keyDown(code, t).map((event) => event.input);

describe("key bindings", () => {
  it("maps the default layout on both sides", () => {
    const p1 = new InputRouter(profile("mine"), "p1");
    const p2 = new InputRouter(profile("mine"), "p2");
    expect([
      press(p1, "KeyA"),
      press(p1, "KeyD"),
      press(p1, "KeyS"),
      press(p1, "KeyI"),
    ]).toEqual([["back"], ["fwd"], ["down"], ["2"]]);
    expect([
      press(p2, "KeyA"),
      press(p2, "KeyD"),
      press(p2, "KeyS"),
      press(p2, "KeyI"),
    ]).toEqual([["fwd"], ["back"], ["down"], ["2"]]);
  });

  it.each([
    ["arrows", "ArrowLeft", "back"],
    ["arrows", "KeyS", "2"],
    ["numpad", "Numpad5", "2"],
    ["numpad", "KeyD", "fwd"],
    ["leverless", "Space", "up"],
  ])("reads the %s layout: %s is %s", (id, code, input) => {
    expect(press(new InputRouter(profile(id), "p1"), code)).toEqual([input]);
  });

  it("uses a changed key at once and forgets the old one", () => {
    const next = assignBinding(profile("mine"), "2", "KeyL", 0);
    const router = new InputRouter(next, "p1");
    expect(press(router, "KeyL")).toEqual(["2"]);
    expect(press(router, "KeyI")).toEqual([]);
    expect(keyFor(next, "2", "p1")).toBe("L");
  });

  it("finds conflicts and can swap or replace", () => {
    const bindings = profile("mine");
    expect(findConflict(bindings, "1", "KeyI")).toEqual({
      code: "KeyI",
      action: "2",
    });
    const swapped = assignBinding(bindings, "1", "KeyI", 0, "swap");
    expect([swapped["1"], swapped["2"]]).toEqual([["KeyI"], ["KeyU"]]);
    const replaced = assignBinding(bindings, "1", "KeyI", 0, "replace");
    expect([replaced["1"], replaced["2"]]).toEqual([["KeyI"], []]);
    expect([bindings["1"], bindings["2"]]).toEqual([["KeyU"], ["KeyI"]]);
  });

  it("does not treat a shortcut and a move on one key as a conflict", () => {
    expect(findConflict(profile("mine"), "up", "KeyT")).toBeNull();
  });

  it("presses every button of a combination key and releases them together", () => {
    const router = new InputRouter(
      assignBinding(profile("mine"), "1+2", "KeyO", 0),
      "p1",
    );
    expect(press(router, "KeyO")).toEqual(["1", "2"]);
    expect(
      router.keyUp("KeyO", 9).map((event) => [event.input, event.isDown]),
    ).toEqual([
      ["1", false],
      ["2", false],
    ]);
  });

  it("holds an input until the last of several keys is up", () => {
    const router = new InputRouter(
      assignBinding(profile("mine"), "down", "ArrowDown", 1),
      "p1",
    );
    expect(press(router, "KeyS")).toEqual(["down"]);
    expect(press(router, "ArrowDown")).toEqual([]);
    expect(router.keyUp("KeyS", 5)).toEqual([]);
    expect(router.keyUp("ArrowDown", 6).map((event) => event.input)).toEqual([
      "down",
    ]);
  });

  it("names screen directions for each side", () => {
    expect([toAbsolute("back", "p1"), toAbsolute("back", "p2")]).toEqual([
      "left",
      "right",
    ]);
  });
});

describe("saved settings", () => {
  it("survive a round trip", () => {
    const settings = defaultSettings();
    settings.profiles[0].bindings["2"] = ["KeyL", "Numpad5"];
    settings.side = "p2";
    settings.routes.kbd = "traditional";
    const restored = parseSettings(JSON.stringify(settings));
    expect(restored.profiles[0].bindings["2"]).toEqual(["KeyL", "Numpad5"]);
    expect([restored.side, restored.routes.kbd]).toEqual(["p2", "traditional"]);
  });

  it("fill gaps and drop values of the wrong kind", () => {
    const restored = parseSettings(
      JSON.stringify({
        version: 1,
        side: "p2",
        speed: "fast",
        sound: { master: 0.2 },
        profiles: [{ id: "x", name: "Old", bindings: { up: ["KeyE"] } }],
        profileId: "gone",
      }),
    );
    expect(restored.speed).toBe(defaultSettings().speed);
    expect(restored.sound).toEqual({ ...defaultSettings().sound, master: 0.2 });
    expect(restored.profileId).toBe("x");
    expect([
      restored.profiles[0].bindings.up,
      restored.profiles[0].bindings.down,
    ]).toEqual([["KeyE"], ["KeyS"]]);
  });

  it("upgrade a file without a version", () => {
    expect(parseSettings('{"side":"p2"}')).toMatchObject({
      version: 8,
      side: "p2",
    });
  });

  it("start with Korean backdash, no walls, automatic graphics and the hands in view", () => {
    const usual = defaultSettings();
    expect([
      usual.techniqueId,
      usual.stageMode,
      usual.arena.quality,
      usual.lab.hasPracticeHands,
    ]).toEqual(["kbd", "endless", "auto", true]);
  });

  it("move older settings to the new start once and keep everything else", () => {
    const old = {
      version: 1,
      side: "p2",
      techniqueId: "wavedash",
      stageMode: "walls",
      mode: "challenge",
      speed: 0.8,
      arena: { quality: "medium", stage: "rooftop" },
      lab: { hasPracticeHands: false, keyDeviceId: "keyboard-60" },
      bests: { a: 4 },
    };
    const next = parseSettings(JSON.stringify(old));
    expect([
      next.techniqueId,
      next.stageMode,
      next.mode,
      next.arena.quality,
      next.lab.hasPracticeHands,
    ]).toEqual(["kbd", "endless", "rhythm", "auto", true]);
    expect([
      next.side,
      next.speed,
      next.arena.stage,
      next.lab.keyDeviceId,
      next.bests.a,
    ]).toEqual(["p2", 0.8, "rooftop", "keyboard-60", 4]);
    // What the player picks from then on stays.
    Object.assign(next, { techniqueId: "wavedash", stageMode: "walls" });
    next.lab.hasPracticeHands = false;
    const again = parseSettings(JSON.stringify(next));
    expect([
      again.techniqueId,
      again.stageMode,
      again.lab.hasPracticeHands,
    ]).toEqual(["wavedash", "walls", false]);
  });

  it("give the old starting point up once, and keep every other choice", () => {
    const old = (arena: object) =>
      parseSettings(
        JSON.stringify({
          version: 2,
          side: "p2",
          techniqueId: "ewgf",
          routes: { ewgf: "any" },
          bests: { a: 4 },
          arena,
          profiles: [{ id: "mine", name: "Mine", bindings: { "2": ["KeyL"] } }],
        }),
      );
    const usual = old({
      stage: "dojo",
      quality: "high",
      hasShake: true,
      zoom: 1.2,
    });
    expect([
      usual.arena.stage,
      usual.arena.quality,
      usual.arena.hasShake,
      usual.arena.zoom,
      usual.arena.fighter.avatar,
    ]).toEqual(["dojo", "auto", false, 1.2, "zaid"]);
    expect([
      usual.side,
      usual.techniqueId,
      usual.routes.ewgf,
      usual.bests.a,
      usual.profiles[0].bindings["2"],
    ]).toEqual(["p2", "kbd", "any", 4, ["KeyL"]]);
    const own = old({ stage: "snow", quality: "low" });
    expect([own.arena.stage, own.arena.quality]).toEqual(["snow", "low"]);
    // Another stage can be chosen again afterwards.
    usual.arena.stage = "execution";
    expect(parseSettings(JSON.stringify(usual)).arena.stage).toBe("execution");
  });

  it("bring the look and the sounds of the first trainer once", () => {
    const old = {
      version: 3,
      side: "p2",
      theme: "graphite",
      layout: "advanced",
      hasInputHistory: true,
      sound: { master: 0.3, environment: 0.8, input: 0.1 },
      arena: {
        stage: "execution",
        hasTrails: true,
        fighter: { avatar: "sora", effects: "standard" },
      },
      lab: { hasControllerList: true, hand: { style: "mesh", size: 1.1 } },
    };
    const next = parseSettings(JSON.stringify(old));
    const usual = defaultSettings();
    expect([
      next.theme,
      next.layout,
      next.hasInputHistory,
      next.arena.stage,
      next.arena.hasTrails,
      next.arena.fighter.effects,
      next.lab.hasControllerList,
      next.lab.hand.style,
    ]).toEqual([
      "dojo",
      "advanced",
      false,
      "dojo",
      false,
      "minimal",
      true,
      "mesh",
    ]);
    expect(next.sound).toEqual({ ...usual.sound, master: 0.3 });
    expect([next.side, next.arena.fighter.avatar, next.lab.hand.size]).toEqual([
      "p2",
      "sora",
      1.1,
    ]);
    // Whatever is changed back afterwards stays.
    Object.assign(next, { theme: "graphite", layout: "focus" });
    const again = parseSettings(JSON.stringify(next));
    expect([again.theme, again.layout]).toEqual(["graphite", "focus"]);
    // A stage picked on purpose stays too.
    expect(
      parseSettings(JSON.stringify({ version: 3, arena: { stage: "snow" } }))
        .arena.stage,
    ).toBe("snow");
  });

  it("bring the see-through hands back once, and leave hands that were picked on purpose", () => {
    const old = (style: string) =>
      parseSettings(
        JSON.stringify({
          version: 4,
          side: "p2",
          theme: "graphite",
          layout: "advanced",
          lab: {
            hasControllerList: false,
            shownDeviceId: "ps-dual",
            overlay: { fingerNames: false, homes: true },
            hand: { style, size: 1.1 },
          },
        }),
      );
    const next = old("tan");
    expect([
      next.lab.hand.style,
      next.lab.overlay.fingerNames,
      next.lab.hasControllerList,
    ]).toEqual(["mesh", true, true]);
    expect([
      next.side,
      next.theme,
      next.layout,
      next.lab.shownDeviceId,
      next.lab.overlay.homes,
      next.lab.hand.size,
    ]).toEqual(["p2", "graphite", "advanced", "ps-dual", true, 1.1]);
    expect(old("gloveDark").lab.hand.style).toBe("gloveDark");
    next.lab.hand.style = "tan";
    next.lab.hasControllerList = false;
    const again = parseSettings(JSON.stringify(next));
    expect([again.lab.hand.style, again.lab.hasControllerList]).toEqual([
      "tan",
      false,
    ]);
  });

  it("show every control and the drawn fighters once", () => {
    const next = parseSettings(
      JSON.stringify({
        version: 5,
        side: "p2",
        theme: "gold",
        layout: "beginner",
        arena: {
          fighter: {
            avatar: "classic",
            partner: "zaid",
            reference: "classic",
            colors: { zaid: "night" },
          },
        },
      }),
    );
    const { avatar, partner, reference, colors } = next.arena.fighter;
    expect([
      next.side,
      next.theme,
      next.layout,
      avatar,
      partner,
      reference,
      colors.zaid,
    ]).toEqual(["p2", "gold", "advanced", "zaid", "zaid", "same", "night"]);
    next.arena.fighter.avatar = "classic";
    expect(parseSettings(JSON.stringify(next)).arena.fighter.avatar).toBe(
      "classic",
    );
    expect(
      parseSettings(JSON.stringify({ version: 6, layout: "beginner" })).layout,
    ).toBe("advanced");
  });

  it("open once on Korean backdash with the hands in a corner", () => {
    const next = parseSettings(
      JSON.stringify({
        version: 6,
        side: "p2",
        techniqueId: "ewgf",
        mode: "challenge",
        speed: 0.8,
        display: { view: "both", cornerSize: "large" },
        lab: { hasPracticeHands: false },
      }),
    );
    expect(next).toMatchObject({
      version: 8,
      side: "p2",
      techniqueId: "kbd",
      mode: "rhythm",
      speed: 0.8,
      display: { view: "corner", cornerSize: "large" },
      lab: { hasPracticeHands: true },
    });
    next.techniqueId = "wavedash";
    next.display.view = "cornerFighter";
    expect(parseSettings(JSON.stringify(next))).toMatchObject({
      techniqueId: "wavedash",
      display: { view: "cornerFighter" },
    });
  });

  it("bring the 3D hands back once, and keep the flat drawing for those who pick it later", () => {
    const next = parseSettings(
      JSON.stringify({
        version: 7,
        side: "p2",
        lab: {
          graphics: { quality: "flat", fps: 30 },
          hand: { style: "facet" },
        },
      }),
    );
    expect(next).toMatchObject({
      version: 8,
      side: "p2",
      lab: { graphics: { quality: "auto", fps: 30 }, hand: { style: "facet" } },
    });
    expect(
      parseSettings(
        JSON.stringify({ version: 7, lab: { graphics: { quality: "high" } } }),
      ).lab.graphics.quality,
    ).toBe("high");
    next.lab.graphics.quality = "flat";
    expect(parseSettings(JSON.stringify(next)).lab.graphics.quality).toBe(
      "flat",
    );
  });

  it("never keep a fighter, camera or view that cannot be drawn", () => {
    const settings = defaultSettings();
    Object.assign(settings.arena.fighter, {
      avatar: "nobody",
      partner: "classic",
      effects: "loud",
      colors: { zaid: "pink", sora: "jade", classic: "usual" },
    });
    Object.assign(settings.arena.camera, { id: "moon", pitch: 400 });
    Object.assign(settings.arena.graphics, { renderScale: 9, shadows: "huge" });
    Object.assign(settings.display, {
      view: "upside",
      split: 4,
      mistakeFrames: -3,
    });
    const { arena, display } = parseSettings(JSON.stringify(settings));
    expect([
      arena.fighter.avatar,
      arena.fighter.partner,
      arena.fighter.effects,
      arena.fighter.colors.zaid,
      arena.fighter.colors.sora,
    ]).toEqual(["zaid", "classic", "minimal", "ivory", "jade"]);
    expect([
      arena.camera.id,
      arena.camera.pitch,
      arena.graphics.renderScale,
      arena.graphics.shadows,
    ]).toEqual(["side", 62, 1, "auto"]);
    expect([display.view, display.split, display.mistakeFrames]).toEqual([
      "corner",
      0.75,
      1,
    ]);
  });

  it("forget a shown controller that no longer exists", () => {
    const settings = defaultSettings();
    settings.lab.shownDeviceId = "custom-gone";
    expect(parseSettings(JSON.stringify(settings)).lab.shownDeviceId).toBe("");
    settings.lab.shownDeviceId = "stick-korean";
    expect(parseSettings(JSON.stringify(settings)).lab.shownDeviceId).toBe(
      "stick-korean",
    );
  });
});
