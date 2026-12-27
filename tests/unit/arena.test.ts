import { describe, expect, it } from "vitest";
import { FighterActor } from "@/engine/simulation/fighterActor";
import { InputFeed } from "@/engine/simulation/inputFeed";
import { ReferenceTimeline } from "@/engine/recognition/reference";
import { POSES } from "@/engine/simulation/poses";
import {
  jointsOf,
  POSE_SIZE,
  solveBody,
  type Joint,
} from "@/engine/simulation/skeleton";
import { buildReplay, ReplayPlayer } from "@/engine/replay/replay";
import {
  AVATAR_IDS,
  AVATARS,
  cleanFighter,
  defaultFighter,
} from "@/render/avatars";
import { figureShapes } from "@/render/figureShapes";
import { FrameMeter } from "@/render/frameStats";
import {
  AUTO_STEPS,
  AutoQuality,
  cleanGraphics,
  defaultGraphics,
  planGraphics,
  QUALITIES,
  ratioFor,
} from "@/render/graphics";
import { colourByMeaning, MEANING } from "@/render/lab/meaning";
import {
  CAMERA_IDS,
  cleanCamera,
  defaultCamera,
  frameView,
  sideStep,
} from "@/render/view";
import { projectStage } from "@/render/fighter/lens";
import { LEFT_COLOR, RIGHT_COLOR } from "@/render/fighter/outfits";
import { cleanDisplay, defaultDisplay } from "@/stores/displaySettings";
import { defaultSettings, parseSettings } from "@/stores/settings";
import { applyPreset, PRESET_IDS } from "@/stores/trainingPresets";
import { TECHNIQUES } from "@/techniques/library";
import type { FingerId } from "@/engine/hands/rig";
import { recordAttempt } from "./helpers";

/** Every technique of the library, played perfectly, frame by frame. */
const playAll = (
  use: (actor: FighterActor, frame: number, name: string) => void,
): void => {
  for (const technique of TECHNIQUES) {
    const [route] = technique.routes;
    const timeline = new ReferenceTimeline(route, route.loop.length ? 3 : 1);
    const feed = new InputFeed("neutral", false);
    const actor = new FighterActor({
      character: technique.characters[0],
      isTimed: false,
      limits: null,
    });
    for (let frame = 0; frame < timeline.length + 30; frame++) {
      for (const event of timeline.events)
        if (event.frame === frame) feed.apply(event.input, event.isDown);
      const { changes, presses } = feed.take();
      actor.step(changes, presses);
      use(actor, frame, technique.id);
    }
  }
};

describe("the drawn fighters", () => {
  it("have a whole pose in every frame of every technique", () => {
    playAll((actor, frame, name) => {
      const { pose } = actor.view();
      if (pose.length !== POSE_SIZE || !pose.every(Number.isFinite))
        throw new Error(`${name} ${frame}`);
      const joints = Object.values(jointsOf(solveBody(pose)));
      if (!joints.flat().every(Number.isFinite))
        throw new Error(`${name} ${frame}: a joint is nowhere`);
    });
  });
  it.each(AVATAR_IDS)(
    "%s can be drawn on both sides, and stands on the floor",
    (id) => {
      for (const face of [1, -1] as const) {
        const shapes = figureShapes({
          pose: POSES.stand,
          look: AVATARS[id].colors[0].look,
          x: 100,
          y: 400,
          scale: 200,
          face,
        });
        expect(shapes.length).toBeGreaterThan(15);
        const words = shapes.map((shape) => shape.d).join("");
        expect(words).not.toMatch(/NaN|undefined|Infinity/);
        const heights = [...words.matchAll(/[ML]-?[\d.]+ (-?[\d.]+)/g)].map(
          (match) => Number(match[1]),
        );
        expect(Math.max(...heights)).toBeLessThan(400);
        expect(Math.min(...heights)).toBeGreaterThan(0);
      }
    },
  );
  it("colour the limb that attacks: left is blue, right is red", () => {
    const colours = (hasMarks: boolean): string[] =>
      figureShapes({
        pose: POSES.straight,
        look: AVATARS.zaid.colors[0].look,
        x: 0,
        y: 0,
        scale: 100,
        face: 1,
        action: "punchR",
        actionFrame: 10,
        hasMarks,
      }).map((shape) => shape.color);
    expect(colours(true)).toContain(RIGHT_COLOR);
    expect(colours(true)).not.toContain(LEFT_COLOR);
    expect(colours(false)).not.toContain(RIGHT_COLOR);
  });
});

describe("walking", () => {
  /** One foot carries the body: the share of the way that it slides over the floor. */
  const slideOf = (
    move: (actor: FighterActor, frame: number) => void,
    stride: number,
  ): number => {
    const actor = new FighterActor({
      character: "kazuya",
      isTimed: false,
      limits: null,
    });
    actor.animator.stride = stride;
    let [moved, slid] = [0, 0];
    let last: { joints: Record<Joint, readonly number[]>; x: number } | null =
      null;
    for (let frame = 0; frame < 150; frame++) {
      move(actor, frame);
      const { pose, x } = actor.view();
      const joints = jointsOf(solveBody(pose));
      if (last && Math.abs(x - last.x) > 0.005) {
        moved += Math.abs(x - last.x);
        slid += Math.min(
          ...(["toesL", "toesR"] as const).map((name) =>
            Math.abs(joints[name][0] + x - last!.joints[name][0] - last!.x),
          ),
        );
      }
      last = { joints, x };
    }
    expect(moved).toBeGreaterThan(1.5);
    return slid / moved;
  };
  it("forward keeps the standing foot on its place", () => {
    expect(
      slideOf((actor, frame) => actor.step(frame === 0 ? ["f"] : [], []), 1),
    ).toBeLessThan(0.15);
  });
  it.each([1, -1])("after someone keeps it there too, way %i", (way) => {
    expect(
      slideOf(
        (actor, frame) => actor.follow(way * Math.min(frame, 90) * 0.03),
        1.5,
      ),
    ).toBeLessThan(0.2);
  });
});

describe("cameras", () => {
  const size = { width: 1200, height: 600, ratio: 1 };
  it.each(CAMERA_IDS)("%s shows the fighter", (id) => {
    const { lens } = frameView({ ...defaultCamera(), id }, size, 1, 26, 0, 1);
    const [x, y] = projectStage(0, id === "feet" ? 0.3 : 1.2, 0, lens);
    expect(x).toBeGreaterThan(100);
    expect(x).toBeLessThan(1100);
    expect(y).toBeGreaterThan(0);
    expect(y).toBeLessThan(600);
  });
  it("looks the same for both sides", () => {
    for (const id of ["angle", "front"] as const) {
      const [one, two] = ([1, -1] as const).map((facing) =>
        projectStage(
          0.8 * facing,
          1,
          0,
          frameView({ ...defaultCamera(), id }, size, 1, 26, 0, facing).lens,
        ),
      );
      expect(one[0] - 600).toBeCloseTo(600 - two[0], 1);
      expect(one[1]).toBeCloseTo(two[1], 1);
    }
  });
  it("step aside for a small view in a corner, and keep both fighters in the picture", () => {
    // Eight metres are to be seen and a third of them is covered, so the middle of the rest is a sixth of eight away.
    expect(sideStep(1 / 3, 4, 1, 0, -0.8, 0.8)).toBeCloseTo(4 / 3);
    expect(sideStep(1 / 3, 4, -1, 0, -0.8, 0.8)).toBeCloseTo(-4 / 3);
    expect(sideStep(-1 / 3, 4, 1, 0, -0.8, 0.8)).toBeCloseTo(-4 / 3);
    expect(sideStep(0, 4, 1, 0, -0.8, 0.8)).toBe(0);
    expect(sideStep(1 / 3, 1.8, 1, 0, -0.8, 0.8)).toBeCloseTo(0.3);
    expect(Math.abs(sideStep(1 / 3, 1, 1, 0, -0.8, 0.8))).toBe(0);
  });
  it("never accept a broken place", () => {
    expect(
      cleanCamera({
        id: "moon" as never,
        yaw: Number.NaN,
        pitch: 900,
        zoom: -4,
      }),
    ).toEqual({ id: "side", yaw: 28, pitch: 62, zoom: 0.6 });
  });
});

describe("graphics", () => {
  it("lets single choices win over every preset", () => {
    for (const quality of QUALITIES) {
      const plan = planGraphics(quality, {
        ...defaultGraphics(),
        renderScale: 0.5,
        scenery: "low",
        shadows: quality === "low" ? "auto" : "soft",
      });
      expect(plan).toMatchObject({
        scale: 0.5,
        hasSceneryDetail: false,
        shadows: quality === "low" ? "off" : "soft",
      });
    }
  });
  it("limits the pixels of a huge screen", () => {
    const plan = planGraphics("high", defaultGraphics());
    const ratio = ratioFor(plan, 3840, 2160, 2);
    expect(3840 * 2160 * ratio ** 2).toBeLessThanOrEqual(2_600_001);
  });
  it("Auto leaves things out one by one, brings them back late, and is calm at 60", () => {
    const auto = new AutoQuality();
    const feed = (gap: number, count: number): void => {
      for (let index = 0; index < count; index++) auto.note(gap);
    };
    feed(16.7, 5000);
    expect(auto.step).toBe(0);
    feed(24, 90);
    expect(auto.step).toBe(0);
    feed(24, 90);
    expect(auto.step).toBe(1);
    feed(24, 5000);
    expect(auto.step).toBe(AUTO_STEPS.length - 1);
    feed(16.7, 90 * 7);
    expect(auto.step).toBe(AUTO_STEPS.length - 1);
    feed(16.7, 90);
    expect(auto.step).toBe(AUTO_STEPS.length - 2);
    feed(120, 90 * 8);
    expect(planGraphics("auto", defaultGraphics(), auto.step).is3d).toBe(false);
    feed(5000, 200);
    expect(auto.step).toBe(AUTO_STEPS.length);
  });
  it("measures the share of late pictures", () => {
    const meter = new FrameMeter();
    let now = 5000;
    meter.tick(now);
    meter.reset();
    for (let index = 0; index < 100; index++)
      meter.tick((now += index % 20 === 0 ? 40 : 16.7));
    const times = meter.read();
    expect(times).toMatchObject({ count: 100, late: 0.05, long: 0 });
    expect(times.onTime).toBeCloseTo(0.95);
    expect(times.p99).toBeCloseTo(40);
  });
});

describe("colours of the hands", () => {
  const frame = {
    marks: new Map([["a", { color: "#123456", strength: 1 }]]),
    lights: new Map([["left-ring", { color: "#123456", strength: 1 }]]),
    tags: [
      { control: "i", text: "Press", color: "#fff", job: "press" as const },
    ],
    busy: new Set<FingerId>(["left-ring", "right-middle"]),
    attacks: new Set(["i"]),
    fingers: { a: "left-ring", i: "right-middle" } as Record<string, FingerId>,
  };
  it("say direction and next, and never call a wanted button pressed", () => {
    const { marks, lights } = colourByMeaning(frame, {
      colors: "meaning",
      emphasis: "active",
    });
    expect(marks.get("a")?.color).toBe(MEANING.direction);
    expect(marks.has("i")).toBe(false);
    expect(lights.get("left-ring")?.color).toBe(MEANING.direction);
    expect(lights.get("right-middle")?.color).toBe(MEANING.next);
  });
  it("keep wrong red, also when only mistakes are shown", () => {
    const wrong = {
      ...frame,
      marks: new Map([["a", { color: MEANING.wrong, strength: 1 }]]),
      lights: new Map([["left-ring", { color: MEANING.wrong, strength: 1 }]]),
    };
    const { lights } = colourByMeaning(wrong, {
      colors: "meaning",
      emphasis: "wrong",
    });
    expect([...lights]).toEqual([
      ["left-ring", { color: MEANING.wrong, strength: 1 }],
    ]);
    expect(
      colourByMeaning(frame, { colors: "meaning", emphasis: "wrong" }).lights
        .size,
    ).toBe(0);
  });
  it("show only the next finger when asked", () => {
    expect([
      ...colourByMeaning(frame, {
        colors: "meaning",
        emphasis: "next",
      }).lights.keys(),
    ]).toEqual(["right-middle"]);
  });
});

describe("training presets", () => {
  it("give back exactly what the player had", () => {
    const state = defaultSettings();
    Object.assign(state, {
      mode: "precision",
      isTimed: true,
      speed: 0.75,
      hasLane: false,
    });
    state.metronome.isOn = true;
    state.guide.hasGhost = false;
    const before = JSON.stringify(state);
    for (const id of PRESET_IDS.filter((item) => item !== "own"))
      applyPreset(state, id, (mode) => (state.mode = mode));
    expect(state).toMatchObject({
      mode: "precision",
      speed: 1,
      hasInstantReplay: true,
      preset: { id: "expert" },
    });
    // The way through a file must not lose it either.
    const loaded = parseSettings(JSON.stringify(state));
    applyPreset(loaded, "own", (mode) => (loaded.mode = mode));
    expect(JSON.parse(JSON.stringify(loaded))).toEqual(JSON.parse(before));
  });
  it("never touch keys, technique, side, fighter or graphics", () => {
    const state = defaultSettings();
    const kept = (): string =>
      JSON.stringify([
        state.profiles,
        state.techniqueId,
        state.routes,
        state.side,
        state.arena,
        state.socd,
        state.tolerance,
      ]);
    const before = kept();
    for (const id of PRESET_IDS)
      applyPreset(state, id, (mode) => (state.mode = mode));
    expect(kept()).toBe(before);
  });
});

describe("saved choices", () => {
  it("fall back to something that exists", () => {
    expect(
      cleanFighter({
        ...defaultFighter(),
        avatar: "x" as never,
        partner: "y" as never,
        reference: "z" as never,
        effects: "q" as never,
      }),
    ).toMatchObject({ avatar: "zaid", reference: "same" });
    expect(AVATAR_IDS.every((id) => AVATARS[id].colors.length > 0)).toBe(true);
    expect(
      cleanGraphics({
        ...defaultGraphics(),
        renderScale: 9,
        pixelRatio: Number.NaN,
        shadows: "x" as never,
      }),
    ).toMatchObject({ renderScale: 1, pixelRatio: 0, shadows: "auto" });
    expect(
      cleanDisplay({
        ...defaultDisplay(),
        split: 5,
        view: "x" as never,
        mistakeFrames: 900,
      }),
    ).toMatchObject({ split: 0.75, view: "corner", mistakeFrames: 30 });
  });
});

describe("the replay around a mistake", () => {
  it("repeats only those frames, without stopping, and leaves the recording alone", () => {
    const recording = recordAttempt();
    const before = JSON.stringify(recording);
    const player = new ReplayPlayer(buildReplay(recording));
    const [{ t }] = player.replay.mistakes;
    player.repeatMistake(0, 5);
    const reach = 5 * player.replay.frameMs;
    let laps = 0;
    for (let index = 0; index < 600; index++) {
      const from = player.t;
      expect(player.advance(16.7)).toBe(false);
      if (player.t < from) laps++;
      expect(player.t).toBeGreaterThanOrEqual(t - reach - 0.001);
      expect(player.t).toBeLessThanOrEqual(t + reach + 0.001);
    }
    expect(laps).toBeGreaterThan(3);
    player.stopRepeating();
    expect(player).toMatchObject({
      repeated: null,
      section: null,
      isLooping: false,
      isPlaying: false,
    });
    expect(JSON.stringify(recording)).toBe(before);
  });
  it("shows a whole frame while it is paused, and the same one however it was reached", () => {
    const player = new ReplayPlayer(buildReplay(recordAttempt()));
    player.seekFrame(30);
    const straight = JSON.stringify([player.position, player.frame.mine]);
    for (const frame of [80, 3, 55, 31]) player.seekFrame(frame);
    player.stepFrame(-1);
    expect(JSON.stringify([player.position, player.frame.mine])).toBe(straight);
    expect(Number.isInteger(player.position)).toBe(true);
  });
});
