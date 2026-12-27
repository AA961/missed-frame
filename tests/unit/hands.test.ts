import { describe, expect, it } from "vitest";
import {
  BIT,
  DIRECTION_BITS,
  inputsIn,
  type InputMask,
  type RelInput,
} from "@/types/input";
import type { DeviceDef } from "@/types/device";
import { defaultProfiles } from "@/engine/input/bindings";
import { STARTERS, makeCustom } from "@/controllers/custom";
import { DEVICE_IDS, deviceById } from "@/controllers/registry";
import { buildSetup, type LabSetup } from "@/controllers/setup";
import {
  buildReference,
  canHoldOpposites,
  controlOfInput,
  hasBothDirections,
  missingControls,
  routeForDevice,
  type Execution,
} from "@/engine/execution/execution";
import { HandPlan } from "@/engine/hands/motionPlan";
import { LiveHands } from "@/engine/hands/liveHands";
import { readPath } from "@/engine/hands/pathTrack";
import { FINGERS, RIG, nameOf, sideOf } from "@/engine/hands/rig";
import { FRAME_MS } from "@/engine/timing/constants";
import { TECHNIQUES, routesFor, techniqueById } from "@/techniques/library";

const bindings = defaultProfiles()[0].bindings;
const LEVER = { threshold: 0.5, throw: 1, returnFrames: 2.2, tension: 0.5 };
const setupOf = (
  device: DeviceDef,
  more: Partial<Parameters<typeof buildSetup>[0]> = {},
): LabSetup =>
  buildSetup({ device, bindings, side: "p1", socd: "neutral", ...more });
const planOf = (
  setup: LabSetup,
  execution: Execution,
  handSize = 1,
): HandPlan =>
  new HandPlan({
    device: setup.device,
    execution,
    controls: setup.controls,
    fingers: setup.fingers,
    grip: setup.grip,
    handSize,
    lever: LEVER,
  });
const play = (setup: LabSetup, techniqueId: string, routeId?: string) => {
  const technique = techniqueById(techniqueId)!;
  const routes = routesFor(technique, technique.characters[0]);
  const { route, reason } = routeForDevice(
    routes,
    routes.find((item) => item.id === routeId) ?? routes[0],
    setup.device,
    setup.socd,
  );
  const execution = buildReference({
    ...setup,
    route,
    reps: route.loop.length ? 3 : 1,
  });
  return { route, reason, execution, plan: planOf(setup, execution) };
};

/** Reads the inputs back from the picture: how deep the buttons are and where the lever points. */
const maskOnScreen = (
  setup: LabSetup,
  plan: HandPlan,
  frame: number,
): InputMask => {
  const { depth, lean } = plan.goalsAt(frame);
  const down = new Set(
    Object.entries(depth)
      .filter(([, value]) => value >= 0.5 - 1e-9)
      .map(([id]) => id),
  );
  let mask = 0;
  for (const input of [
    "up",
    "down",
    "back",
    "fwd",
    "1",
    "2",
    "3",
    "4",
  ] as RelInput[]) {
    const control = controlOfInput(setup, input);
    if (control && control !== setup.device.mover && down.has(control))
      mask |= BIT[input];
  }
  // Some boxes have one button for two attacks.
  for (const [action, control] of Object.entries(setup.controls)) {
    if (action.includes("+") && control && down.has(control.id))
      for (const input of action.split("+")) mask |= BIT[input as RelInput];
  }
  if (!setup.device.mover) return mask;
  const { x, y } = readPath(lean, LEVER.threshold);
  const forward = setup.side === "p1" ? 1 : -1;
  return (
    mask |
    (x === forward ? BIT.fwd : x === -forward ? BIT.back : 0) |
    (y === 1 ? BIT.up : y === -1 ? BIT.down : 0)
  );
};

const devices = [
  ...DEVICE_IDS.map((id) => deviceById(id)),
  ...STARTERS.map((item) =>
    makeCustom({
      id: `custom-${item.id}`,
      name: item.name,
      parts: item.make(),
    }),
  ),
];

describe.each(devices.map((device) => [device.id, device] as const))(
  "hands on %s",
  (_, device) => {
    it.each(["p1", "p2"] as const)(
      "show exactly the inputs of every technique as %s",
      (side) => {
        const setup = setupOf(device, { side });
        for (const technique of TECHNIQUES) {
          const { execution, plan, route } = play(setup, technique.id);
          const isBlocked = missingControls(setup, route).length > 0;
          expect(isBlocked, `${technique.id} has a button missing`).toBe(false);
          for (const step of execution.steps) {
            const frame = (step.frame + step.end) / 2;
            // The game itself turns opposite directions into neutral, but both keys are down.
            expect(
              maskOnScreen(setup, plan, frame),
              `${technique.id} frame ${frame}`,
            ).toBe(step.mask);
          }
        }
      },
    );

    it("touches every button it presses, with joints a real hand can have", () => {
      for (const grip of device.grips) {
        const setup = setupOf(device, { gripId: grip.id });
        for (const technique of TECHNIQUES) {
          const { execution, plan } = play(setup, technique.id);
          if (setup.device.mover && !setup.device.lever) {
            const thumb = setup.fingers[setup.device.mover];
            for (const step of execution.steps)
              expect(
                plan.poseAt((step.frame + step.end) / 2).fingers[thumb]!.miss,
                `${grip.id} ${technique.id}: ${thumb} on the d-pad`,
              ).toBeLessThan(0.45);
          }
          for (const press of execution.presses) {
            if (!press.finger)
              throw new Error(
                `${technique.id}: no finger for ${press.control}`,
              );
            const pose = plan.poseAt((press.start + press.end) / 2);
            const view = pose.fingers[press.finger]!;
            // One finger that has two buttons at once is reported as a conflict and can only be on one of them.
            const isShared = execution.presses.some(
              (other) =>
                other !== press &&
                other.finger === press.finger &&
                other.start < press.end &&
                other.end > press.start,
            );
            if (!isShared)
              expect(
                view.miss,
                `${grip.id} ${technique.id}: ${press.finger} on ${press.control}`,
              ).toBeLessThan(0.45);
            const angles =
              pose.hands[sideOf(press.finger)]!.angles[nameOf(press.finger)];
            const { limits } = RIG[nameOf(press.finger)];
            if (nameOf(press.finger) !== "thumb") {
              expect(angles[1]).toBeGreaterThanOrEqual(
                limits.knuckle[0] - 1e-6,
              );
              expect(angles[1]).toBeLessThanOrEqual(limits.knuckle[1] + 1e-6);
              expect(angles[2]).toBeGreaterThanOrEqual(limits.middle[0] - 1e-6);
            }
          }
        }
      }
    });
  },
);

describe("timing of the picture", () => {
  const setup = setupOf(deviceById("keyboard-tkl"));

  it("crosses the switch point on the exact frame of the press and the release", () => {
    const { execution, plan } = play(setup, "kbd");
    for (const press of execution.presses) {
      const depth = (frame: number): number =>
        plan.goalsAt(frame).depth[press.control] ?? 0;
      expect(depth(press.start - 0.02)).toBeLessThan(0.5);
      expect(depth(press.start + 0.02)).toBeGreaterThanOrEqual(0.5);
      if (press.end >= execution.frames) continue;
      expect(depth(press.end - 0.02)).toBeGreaterThanOrEqual(0.5);
      expect(depth(press.end + 0.02)).toBeLessThan(0.5);
    }
  });

  it("gives the same hands for a frame however it was reached", () => {
    const { plan } = play(setup, "ewgf");
    const direct = JSON.stringify(plan.poseAt(17.25));
    for (let frame = 0; frame < 60; frame += 0.7) plan.poseAt(frame);
    expect(JSON.stringify(plan.poseAt(17.25))).toBe(direct);
  });

  it("moves without jumps, even a hundredth of a frame at a time", () => {
    for (const id of ["kbd", "ewgf", "wavedash"]) {
      const { execution, plan } = play(setup, id);
      let before = plan.poseAt(0);
      for (
        let frame = 0.1;
        frame < Math.min(70, execution.frames);
        frame += 0.1
      ) {
        const pose = plan.poseAt(frame);
        for (const finger of FINGERS) {
          const [a, b] = [before.fingers[finger], pose.fingers[finger]];
          if (!a || !b) continue;
          expect(
            Math.hypot(
              a.tip[0] - b.tip[0],
              a.tip[1] - b.tip[1],
              a.tip[2] - b.tip[2],
            ),
            `${id} ${finger} at ${frame.toFixed(1)}`,
          ).toBeLessThan(1.6);
        }
        before = pose;
      }
    }
  });
});

describe("Korean backdash by hand", () => {
  it.each([
    ["p1", "KeyA", "KeyD"],
    ["p2", "KeyD", "KeyA"],
  ] as const)(
    "keeps back held on %s while down and forward take turns",
    (side, back, forward) => {
      const setup = setupOf(deviceById("keyboard-tkl"), { side });
      const { execution } = play(setup, "kbd");
      const of = (id: string) =>
        execution.presses.filter((press) => press.control === id);
      const held = of(back).at(-1)!;
      expect(held.end).toBeGreaterThanOrEqual(of(forward).at(-1)!.end);
      const downs = of("KeyS").filter((press) => press.start > held.start);
      const forwards = of(forward).filter((press) => press.start > held.start);
      expect(downs.length).toBeGreaterThanOrEqual(3);
      expect(forwards.length).toBe(downs.length);
      downs.forEach((press, index) => {
        expect(press.end).toBeLessThanOrEqual(forwards[index].start);
        if (downs[index + 1])
          expect(forwards[index].end).toBeLessThanOrEqual(
            downs[index + 1].start,
          );
      });
    },
  );

  it("is never shown with opposite directions on a pad, a lever or another SOCD setting", () => {
    for (const id of [
      "ps-dual",
      "xb-standard",
      "stick-viewlix",
      "stick-korean",
      "nintendo",
      "touch",
    ]) {
      const { route, reason } = play(setupOf(deviceById(id)), "kbd");
      expect(hasBothDirections(route), id).toBe(false);
      expect(reason).toBe("opposites");
    }
    for (const socd of ["last", "first"] as const) {
      const { route, reason } = play(
        setupOf(deviceById("leverless-standard"), { socd }),
        "kbd",
      );
      expect(hasBothDirections(route)).toBe(false);
      expect(reason).toBe("socd");
    }
    expect(canHoldOpposites(deviceById("leverless-standard"), "neutral")).toBe(
      true,
    );
    expect(
      hasBothDirections(
        play(setupOf(deviceById("leverless-standard")), "kbd").route,
      ),
    ).toBe(true);
  });
});

describe("electrics by hand", () => {
  it.each([
    "keyboard-tkl",
    "ps-dual",
    "stick-viewlix",
    "leverless-standard",
    "mixbox-wasd",
  ])("both hands arrive on the same frame on %s", (id) => {
    const setup = setupOf(deviceById(id));
    const { execution, plan } = play(setup, "ewgf");
    const punch = execution.presses.find((press) =>
      press.inputs.includes("2"),
    )!;
    expect(maskOnScreen(setup, plan, punch.start + 0.05)).toBe(
      BIT.down | BIT.fwd | BIT["2"],
    );
    expect(
      maskOnScreen(setup, plan, punch.start - 0.05) & (BIT["2"] | BIT.fwd),
    ).toBe(0);
  });
});

describe("own keys and fingers", () => {
  it("moves the hands to other keys at once", () => {
    const own = structuredClone(bindings);
    Object.assign(own, {
      left: ["KeyJ"],
      down: ["KeyK"],
      right: ["KeyL"],
      "1": ["KeyA"],
      "2": ["KeyS"],
      "3": ["KeyZ"],
      "4": ["KeyX"],
    });
    const setup = setupOf(deviceById("keyboard-tkl"), { bindings: own });
    const { execution } = play(setup, "ewgf");
    expect(new Set(execution.presses.map((press) => press.control))).toEqual(
      new Set(["KeyL", "KeyK", "KeyS"]),
    );
    expect(
      execution.presses.every(
        (press) =>
          sideOf(press.finger!) ===
          (press.control === "KeyS" ? "left" : "right"),
      ),
    ).toBe(true);
  });

  it("uses the finger the player chose", () => {
    const setup = setupOf(deviceById("keyboard-tkl"), {
      fingers: { KeyS: "left-index" },
    });
    expect(
      play(setup, "kbd")
        .execution.presses.filter((press) => press.control === "KeyS")
        .every((press) => press.finger === "left-index"),
    ).toBe(true);
  });
});

describe("live hands", () => {
  const setup = setupOf(deviceById("keyboard-tkl"));
  const base = play(setup, "kbd").plan;
  it("push a key down after a press, keep it down, and let go after the release", () => {
    const hands = new LiveHands(setup, base, LEVER);
    const at = (from: number, to: number) => {
      let pose = hands.poseAt(from);
      for (let now = from; now <= to; now += FRAME_MS) pose = hands.poseAt(now);
      return pose;
    };
    at(1000, 1100);
    hands.input({ t: 1100, input: "down", isDown: true, code: "KeyS" });
    expect(at(1100, 1200).depth.KeyS).toBeGreaterThan(0.9);
    expect(at(1200, 4000).depth.KeyS).toBeGreaterThan(0.9);
    hands.input({ t: 4000, input: "down", isDown: false, code: "KeyS" });
    expect(at(4000, 4200).depth.KeyS ?? 0).toBeLessThan(0.05);
  });

  it("never show a key that was not pressed", () => {
    const hands = new LiveHands(setup, base, LEVER);
    for (let index = 0; index < 90; index++) {
      const t = 1000 + index * 40;
      hands.input({
        t,
        input: index % 4 < 2 ? "down" : "fwd",
        isDown: index % 2 === 0,
        code: index % 4 < 2 ? "KeyS" : "KeyD",
      });
      expect(
        Object.keys(hands.poseAt(t + 20).depth).every(
          (id) => id === "KeyS" || id === "KeyD",
        ),
      ).toBe(true);
    }
  });
});

it("directions are the only thing a lever adds", () =>
  expect(inputsIn(DIRECTION_BITS)).toEqual(["up", "back", "down", "fwd"]));
