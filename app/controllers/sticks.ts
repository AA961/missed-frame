import type {
  ControlDef,
  DeviceDef,
  GateType,
  GripDef,
  HandGrip,
  LeverTop,
  Slab,
} from "@/types/device";
import type { GameAction } from "@/engine/input/bindings";
import { reachWith } from "@/engine/hands/fingerSolver";
import { RIG, palmFrame, type FingerName } from "@/engine/hands/rig";
import {
  add,
  along,
  sub,
  toWorld,
  unit,
  type Vec3,
} from "@/engine/hands/math3";
import { arcade, control, panelAround, viewOf } from "./build";

/** Middle of the buttons in centimetres from the first one: columns away from the lever, rows toward the player. */
type Layout = [x: number, z: number][];
export const VIEWLIX: Layout = [
  [0, 0],
  [3.3, -1.85],
  [6.9, -1.85],
  [10.5, -1.85],
  [0, 3.85],
  [3.3, 2.0],
  [6.9, 2.0],
  [10.5, 2.0],
];
export const NOIR: Layout = [
  [0, 0],
  [3.25, -1.9],
  [6.85, -2.1],
  [10.45, -1.35],
  [-0.75, 3.75],
  [2.55, 1.85],
  [6.15, 1.65],
  [9.75, 2.4],
];
const ACTIONS: (GameAction | undefined)[] = [
  "1",
  "2",
  "heat",
  undefined,
  "3",
  "4",
  "rage",
  undefined,
];

export const attackButtons = (
  layout: Layout,
  x: number,
  z: number,
  panel: number,
  extra: Partial<ControlDef> = {},
): ControlDef[] =>
  layout.map(([dx, dz], index) =>
    arcade(
      `b${layout.length === 6 && index >= 3 ? index + 2 : index + 1}`,
      "",
      x + dx,
      z + dz,
      panel,
      {
        action:
          layout.length === 6 && index >= 3
            ? ACTIONS[index + 1]
            : ACTIONS[index],
        name: `Button ${index + 1}`,
        group: "attack",
        ...extra,
      },
    ),
  );

const PANEL = 5.4;
const LEVER_X = -11.2;
const LEVER_Z = 0.6;

interface StickInput {
  id: string;
  name: string;
  top: LeverTop;
  gate: GateType;
  layout: Layout;
  note?: string;
}

/** A left hand placed so that the top of the lever sits at one spot of the palm, given in palm space. */
const lever = (
  top: Vec3,
  inPalm: Vec3,
  angles: HandGrip["angles"],
  rest: Partial<HandGrip>,
  touch: (angle: number, y: number) => Contact,
  wishes: Partial<Record<FingerName, [angle: number, height: number]>>,
): HandGrip => {
  const wrist = sub(top, toWorld(palmFrame("left", [0, 0, 0], angles), inPalm));
  const palm = palmFrame("left", wrist, angles);
  // Every holding finger takes the spot nearest to the wish that it can really reach.
  const holds: HandGrip["holds"] = {};
  for (const [name, [angle, height]] of Object.entries(wishes) as [
    FingerName,
    [number, number],
  ][]) {
    let best = Infinity;
    for (let turn = -8; turn <= 8; turn++)
      for (let step = -5; step <= 5; step++) {
        const contact = touch(angle + turn * 0.16, height + step * 0.22);
        const { miss, angles: joints } = reachWith(
          name,
          palm,
          along(add(top, contact.at), contact.normal, RIG[name].radius * 0.92),
          1,
          contact.normal,
        );
        const cost =
          miss * 14 +
          Math.abs(turn) * 0.09 +
          Math.abs(step) * 0.09 +
          (name === "thumb" ? 0 : Math.max(0, -joints[1]) * 2);
        if (cost >= best) continue;
        best = cost;
        holds[name] = contact;
      }
  }
  return { wrist, angles, elbow: [-9, 0, 24], ...rest, holds };
};
interface Contact {
  at: Vec3;
  normal: Vec3;
}

/** Ways to hold a lever whose top is at `middle`. */
export const leverGrips = (top: LeverTop, middle: Vec3): GripDef[] => {
  const r = top === "ball" ? 1.75 : 1.35;
  const low = top === "ball" ? 0 : -0.2;
  const at = (angle: number, wish: number): Contact => {
    const y = Math.max(-r * 0.8, Math.min(r * 0.97, wish));
    // Contact points lie on the round top, so fingers touch it from outside.
    const flat = Math.sqrt(
      Math.max(0.05, r * r - (y * y) / (top === "ball" ? 1 : 3)),
    );
    return {
      at: [Math.sin(angle) * flat, y + low, -Math.cos(angle) * flat],
      normal: unit([
        Math.sin(angle) * flat,
        y * (top === "ball" ? 1 : 0.3),
        -Math.cos(angle) * flat,
      ]),
    };
  };
  const palmGap = -(r + 1.15);
  const grips: GripDef[] = [
    {
      id: "wineglass",
      name: "Wine glass",
      confidence: "verified",
      fingers: {},
      note: "The palm turns up and the shaft passes between the middle and the ring finger. The little-finger side of the hand rests on the panel. Thumb, index and middle finger do the moving.",
      hands: {
        left: lever(
          middle,
          [-0.1, palmGap + 0.1, -9.7],
          { yaw: 48, pitch: 0, roll: 142 },
          {
            follow: 0.5,
            curled: {
              index: [2, 42, 66],
              middle: [2, 36, 62],
              ring: [-6, 24, 40],
              little: [-10, 30, 44],
            },
          },
          at,
          { thumb: [2.6, 1.0] },
        ),
      },
    },
    {
      id: "broomstick",
      name: "Broomstick",
      confidence: "verified",
      fingers: {},
      note: "The whole hand closes around the lever like a broom handle, with the thumb over the top. Wrist and forearm do the moving.",
      hands: {
        left: lever(
          middle,
          [0.9, palmGap, -8.6],
          { yaw: 40, pitch: 0, roll: 58 },
          {
            follow: 1,
            curled: {
              index: [4, 46, 70],
              middle: [0, 54, 74],
              ring: [-2, 62, 84],
              little: [-6, 60, 84],
            },
          },
          at,
          { thumb: [0.4, r * 0.86] },
        ),
      },
    },
    {
      id: "fingertip",
      name: "Fingertips",
      confidence: "verified",
      fingers: {},
      note: "The hand hovers above the top like a claw. Fingertips and thumb push and pull it, so the movements stay small.",
      hands: {
        left: lever(
          middle,
          [0.6, -4.6, -13.6],
          { yaw: 14, pitch: 14, roll: 8 },
          {
            follow: 0.45,
            curled: { ring: [-4, 44, 62], little: [-10, 38, 56] },
          },
          at,
          { thumb: [2.3, 0.35], index: [0.45, 0.75], middle: [-0.45, 0.7] },
        ),
      },
    },
    {
      id: "palm",
      name: "Palm on top",
      confidence: "community",
      fingers: {},
      note: "The palm sits on the top and the fingers hang around it. The hand leans in the direction it wants.",
      hands: {
        left: lever(
          middle,
          [0.2, palmGap - 0.1, -8.2],
          { yaw: 14, pitch: 4, roll: 6 },
          {
            follow: 1,
            curled: {
              index: [6, 40, 56],
              middle: [0, 42, 60],
              ring: [-4, 42, 58],
              little: [-10, 38, 52],
            },
          },
          at,
          { thumb: [2.0, -0.4] },
        ),
      },
    },
    {
      id: "korean",
      name: "Korean lever grip",
      confidence: "approximate",
      fingers: {},
      note: "Common with a bat top: thumb and index finger pinch the wide part, the other fingers wrap loosely below, and the edge of the hand rests on the panel. Players vary it a lot, so treat this one as a starting point.",
      hands: {
        left: lever(
          middle,
          [1.7, palmGap - 0.7, -10.2],
          { yaw: 40, pitch: 4, roll: 74 },
          {
            follow: 0.7,
            curled: {
              middle: [0, 46, 72],
              ring: [-2, 50, 78],
              little: [-5, 48, 78],
            },
          },
          at,
          { thumb: [2.7, 0.6], index: [0.6, 0.5] },
        ),
      },
    },
  ];
  return top === "bat" ? [grips[4], ...grips.slice(0, 4)] : grips;
};

const LIVE_NOTE =
  "Shows up as a gamepad. Sticks number their buttons differently, so run the setup once. The lever only reports on and off, never its real angle.";

const makeStick = ({ id, name, top, gate, layout }: StickInput): DeviceDef => {
  const height = top === "ball" ? 4.0 : 5.2;
  const buttons = attackButtons(layout, -2.2, -0.6, PANEL);
  const stick = control({
    id: "lever",
    kind: "lever",
    label: "",
    name: "Lever",
    at: [LEVER_X, PANEL + height, LEVER_Z],
    w: 3.5,
    d: 3.5,
    h: 3.5,
    travel: 0,
    tint: top === "ball" ? "#c23a44" : "#d8dde1",
  });
  const case_: Slab = {
    ...panelAround(
      [...buttons, { ...stick, w: 9, d: 9 }],
      [2.2, 5, 5.2, 6.5],
      PANEL,
      1.6,
    ),
    tone: "case",
  };
  const plate: Slab = {
    ...case_,
    w: case_.w - 2,
    d: case_.d - 2,
    from: PANEL - 0.02,
    to: PANEL + 0.06,
    radius: 1,
    tone: "plate",
  };
  return {
    id,
    name,
    family: "stick",
    body: { kind: "slabs", slabs: [case_, plate] },
    controls: [
      stick,
      ...buttons.map((item) => ({
        ...item,
        at: [item.at[0], item.at[1] + 0.06, item.at[2]] as ControlDef["at"],
      })),
    ],
    mover: "lever",
    lever: { top, gate, throw: 1.55, height, pivot: 3.2 },
    grips: leverGrips(top, stick.at),
    live: "gamepad",
    liveNote: LIVE_NOTE,
    view: {
      ...viewOf(case_, 1.06),
      target: [case_.x - 1, PANEL + 1, case_.z + 2.2],
    },
    deck: PANEL + 0.06,
  };
};

const SIX = (layout: Layout): Layout => [
  ...layout.slice(0, 3),
  ...layout.slice(4, 7),
];
export const STICKS: StickInput[] = [
  {
    id: "stick-viewlix",
    name: "Arcade stick, 8 buttons (Viewlix-style)",
    top: "ball",
    gate: "square",
    layout: VIEWLIX,
  },
  {
    id: "stick-noir",
    name: "Arcade stick, 8 buttons (Noir-style)",
    top: "ball",
    gate: "square",
    layout: NOIR,
  },
  {
    id: "stick-six",
    name: "Arcade stick, 6 buttons",
    top: "ball",
    gate: "square",
    layout: SIX(VIEWLIX),
  },
  {
    id: "stick-octagon",
    name: "Japanese lever, octagonal gate",
    top: "ball",
    gate: "octagon",
    layout: VIEWLIX,
  },
  {
    id: "stick-korean",
    name: "Korean lever, round gate",
    top: "bat",
    gate: "circle",
    layout: VIEWLIX,
  },
];
export const makeStickById = (id: string): DeviceDef =>
  makeStick(STICKS.find((item) => item.id === id)!);
