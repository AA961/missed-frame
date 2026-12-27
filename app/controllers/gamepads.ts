import type {
  ControlDef,
  DeviceDef,
  FingerMap,
  GripDef,
  HandGrip,
  PadStyle,
} from "@/types/device";
import type { GameAction } from "@/engine/input/bindings";
import type { HandSide } from "@/engine/hands/rig";
import type { Vec3 } from "@/engine/hands/math3";
import { PAD_HEIGHT, deckOf } from "@/render/lab/padShape";
import { control } from "./build";

const FRONT: Vec3 = [0, 0.38, -0.925];
const TRIGGER: Vec3 = [0, -0.1, -0.995];

interface PadInput {
  id: string;
  name: string;
  family: DeviceDef["family"];
  style: PadStyle;
  /** Names of left, top, bottom and right face button. */
  face: [string, string, string, string];
  shoulders: [string, string, string, string];
  layout: "even" | "offset" | "six";
  hasPaddles?: boolean;
  symbols?: Record<string, string>;
  note?: string;
}

const ids = { west: "west", north: "north", south: "south", east: "east" };

const makeControls = ({
  style,
  face,
  shoulders,
  layout,
  hasPaddles,
}: PadInput): ControlDef[] => {
  const deck = PAD_HEIGHT + deckOf(style);
  const dpad = (x: number, z: number, w = 2.75): ControlDef =>
    control({
      id: "dpad",
      kind: "dpad",
      shape: "cross",
      label: "",
      name: "D-pad",
      at: [x, deck + 0.34, z],
      w,
      d: w,
      h: 0.5,
      travel: 0.1,
    });
  const stick = (id: string, label: string, x: number, z: number): ControlDef =>
    control({
      id,
      kind: "stick",
      label: "",
      name: label,
      at: [x, deck + 1.0, z],
      w: 2.0,
      d: 2.0,
      h: 0.6,
      travel: 0.2,
    });
  const button = (
    id: string,
    label: string,
    x: number,
    z: number,
    action?: GameAction,
    w = 1.12,
  ): ControlDef =>
    control({
      id,
      kind: "face",
      label,
      at: [x, deck + 0.3, z],
      w,
      d: w,
      h: 0.34,
      travel: 0.2,
      action,
    });
  const menu = (id: string, name: string, x: number, z: number): ControlDef =>
    control({
      id,
      kind: "menu",
      shape: "square",
      label: "",
      name,
      at: [x, deck + 0.12, z],
      w: 0.9,
      d: 0.42,
      h: 0.16,
      travel: 0.1,
      isDecor: true,
    });
  const isSix = layout === "six";
  const [edge, front] = isSix ? [5.9, -4.35] : [5.35, -4.35];
  const rim = PAD_HEIGHT + (isSix ? 0.25 : 0.35);
  const shoulder = (
    id: string,
    label: string,
    x: number,
    action?: GameAction,
  ): ControlDef =>
    control({
      id,
      kind: "shoulder",
      shape: "square",
      label,
      at: [x, rim, front],
      normal: FRONT,
      w: 3.4,
      d: 1.3,
      h: 0.5,
      travel: 0.16,
      action,
    });
  const trigger = (
    id: string,
    label: string,
    x: number,
    action?: GameAction,
  ): ControlDef =>
    control({
      id,
      kind: "trigger",
      shape: "square",
      label,
      at: [x, rim - 1.65, front - 0.35],
      normal: TRIGGER,
      w: 2.7,
      d: 1.6,
      h: 0.9,
      travel: 0.45,
      action,
    });
  const [l1, r1, l2, r2] = shoulders;
  const front4 = [
    shoulder("l1", l1, -edge),
    shoulder("r1", r1, edge, "heat"),
    trigger("l2", l2, -edge),
    trigger("r2", r2, edge, "rage"),
  ];
  const [west, north, south, east] = face;
  if (isSix) {
    const [bx, bz] = [3.2, -1.1];
    return [
      dpad(-4.9, -0.7, 3.3),
      button("west", west, bx, bz, "1", 1.75),
      button("north", north, bx + 2.15, bz - 0.55, "2", 1.75),
      button("r1top", r1, bx + 4.3, bz - 0.35, "heat", 1.75),
      button("south", south, bx + 0.25, bz + 2.3, "3", 1.75),
      button("east", east, bx + 2.4, bz + 1.75, "4", 1.75),
      button("r2top", r2, bx + 4.5, bz + 1.95, "rage", 1.75),
      shoulder("l1", l1, -edge),
      shoulder("r3", layoutShoulder(shoulders), edge),
      menu("select", "Select", -1.4, -2.6),
      menu("start", "Start", 0.6, -2.6),
    ];
  }
  const [cx, cz, gap] = [5.15, -1.45, 1.26];
  const faces = [
    button(ids.west, west, cx - gap, cz, "1"),
    button(ids.north, north, cx, cz - gap, "2"),
    button(ids.south, south, cx, cz + gap, "3"),
    button(ids.east, east, cx + gap, cz, "4"),
  ];
  const movers =
    layout === "even"
      ? [dpad(-5.15, -1.45), stick("leftStick", "Left stick", -2.55, 1.45)]
      : [stick("leftStick", "Left stick", -5.1, -1.45), dpad(-2.6, 1.3, 2.55)];
  const paddles = hasPaddles
    ? (
        [
          ["p1", 2.6, 1.2],
          ["p2", 3.1, 2.6],
          ["p3", -2.6, 1.2],
          ["p4", -3.1, 2.6],
        ] as const
      ).map(([id, x, z]) =>
        control({
          id,
          kind: "paddle",
          shape: "square",
          label: id.toUpperCase(),
          name: `Rear paddle ${id.slice(1)}`,
          at: [x, PAD_HEIGHT - 2.15, z],
          normal: [0, -1, 0.12],
          w: 2.6,
          d: 0.85,
          h: 0.3,
          travel: 0.2,
        }),
      )
    : [];
  return [
    ...movers,
    stick("rightStick", "Right stick", 2.55, layout === "even" ? 1.45 : 1.3),
    ...faces,
    ...front4,
    ...paddles,
    menu("select", "Select", -1.35, -3.0),
    menu("start", "Start", 1.35, -3.0),
  ];
};
const layoutShoulder = ([, , l2]: PadInput["shoulders"]): string => l2;

/** Fingers that wrap around the grip of a pad. */
const WRAP: NonNullable<HandGrip["curled"]> = {
  index: [4, 32, 46],
  middle: [0, 58, 78],
  ring: [-2, 64, 88],
  little: [-6, 64, 88],
};

const hold = (
  [x, y, z, yaw, pitch, roll]: Hold,
  thumbHome: Vec3,
): HandGrip => ({
  wrist: [x, PAD_HEIGHT + y, z],
  angles: { yaw, pitch, roll },
  curled: WRAP,
  elbow: [-9, -9, 20],
  thumbHome,
});
const middleOf = (controls: ControlDef[]): Vec3 =>
  [0, 1, 2].map(
    (axis) =>
      controls.reduce((sum, item) => sum + item.at[axis], 0) / controls.length,
  ) as Vec3;

type Hold = [
  x: number,
  y: number,
  z: number,
  yaw: number,
  pitch: number,
  roll: number,
];
/**
 * Wrist and palm angles of the left hand for each shell. The six-button pads get a second set for the wider right side.
 * Found by a search that keeps the palm on the plastic while thumb, index and middle finger reach all their buttons.
 */
const HOLDS: Record<PadStyle, [left: Hold, right?: Hold]> = {
  dual: [[-10.63, -1.27, 8.52, 2.2, 11.8, 64.6]],
  dualClassic: [[-10.15, -0.91, 8.58, 2.5, 15.9, 48]],
  offset: [[-10.51, -1.44, 8.56, 2.2, 15.7, 56.5]],
  offsetPaddles: [[-10.51, -1.44, 8.56, 2.2, 15.7, 56.5]],
  nintendo: [[-10.36, -1.48, 8.71, 2.1, 15.8, 56.3]],
  generic: [[-9.95, -0.68, 8.77, 2.2, 15.2, 46.6]],
  six: [
    [-10.48, 0.23, 9.08, 2.2, 11.9, 44.8],
    [-10.5, -0.15, 9.9, 2.3, 11.7, 49.7],
  ],
  fight: [
    [-11.28, -0.51, 8.48, 2.9, 14.5, 49.9],
    [-10.66, 0.07, 9.95, 2.2, 13.4, 45.2],
  ],
};

/** The same for the claw: the index finger bends over the top while the thumb keeps the two lower buttons. */
const CLAWS: Record<PadInput["layout"], Hold> = {
  even: [-10.99, -0.96, 9.24, 8.7, 16, 51.2],
  offset: [-10.81, -0.76, 8.9, 9.4, 16, 50.4],
  six: [-12.39, -1.32, 7.99, 12.1, 15.9, 66.4],
};

const mirror = (grip: HandGrip): HandGrip => ({
  ...grip,
  wrist: [-grip.wrist[0], grip.wrist[1], grip.wrist[2]],
  elbow: grip.elbow && [-grip.elbow[0], grip.elbow[1], grip.elbow[2]],
  thumbHome: grip.thumbHome && [
    -grip.thumbHome[0],
    grip.thumbHome[1],
    grip.thumbHome[2],
  ],
});

/** A hand around a pad-sized body, for devices that are held the same way. `home` is where the thumb rests. */
export const padHold = (side: HandSide, place: Hold, home: Vec3): HandGrip =>
  side === "left"
    ? hold(place, home)
    : mirror(hold(place, [-home[0], home[1], home[2]]));

const makeGrips = (input: PadInput): GripDef[] => {
  const controls = makeControls(input);
  const [leftHold, rightHold = leftHold] = HOLDS[input.style];
  const left = hold(
    leftHold,
    middleOf(controls.filter((item) => item.kind === "dpad")),
  );
  const right = mirror(
    hold(
      rightHold,
      middleOf(controls.filter((item) => item.kind === "face")).map(
        (value, axis) => (axis === 0 ? -value : value),
      ) as Vec3,
    ),
  );
  const mover = "dpad";
  const base: FingerMap = {
    [mover]: "left-thumb",
    leftStick: "left-thumb",
    rightStick: "right-thumb",
    west: "right-thumb",
    north: "right-thumb",
    south: "right-thumb",
    east: "right-thumb",
    l1: "left-index",
    l2: "left-middle",
    r1: "right-index",
    r2: "right-middle",
    r1top: "right-thumb",
    r2top: "right-thumb",
    r3: "right-index",
    p1: "right-ring",
    p2: "right-little",
    p3: "left-ring",
    p4: "left-little",
  };
  const thumbPair = middleOf(
    controls.filter((item) => item.id === "south" || item.id === "east"),
  );
  const claw: HandGrip = {
    ...mirror(
      hold(CLAWS[input.layout], [-thumbPair[0], thumbPair[1], thumbPair[2]]),
    ),
    curled: { ...WRAP, middle: [2, 50, 64] },
  };
  return [
    {
      id: "standard",
      name: "Standard grip",
      note: "Thumbs on the d-pad and the four buttons. Index fingers on the shoulder buttons, middle fingers on the triggers.",
      confidence: "verified",
      hands: { left, right },
      fingers: base,
    },
    {
      id: "claw",
      name: "Claw grip",
      note: "The right index finger comes over the top and takes the two upper buttons. The thumb keeps the lower two, so any pair can go down together.",
      confidence: "community",
      hands: { left, right: claw },
      fingers: {
        ...base,
        north: "right-index",
        west: "right-index",
        r1: "right-middle",
      },
    },
    {
      id: "table",
      name: "On a table or lap",
      note: "The pad lies flat. The right hand plays the buttons from above with two fingers, like an arcade panel.",
      confidence: "community",
      // No fixed placement for the right hand: it rests on the flat face like on a panel.
      hands: { left },
      fingers: {
        ...base,
        west: "right-index",
        south: "right-index",
        north: "right-middle",
        east: "right-middle",
        r1top: "right-ring",
        r2top: "right-ring",
      },
    },
  ];
};

const GAMEPAD_NOTE =
  "Works over USB or Bluetooth once you press a button on it. The browser reports it a little coarser than the game does.";

const makePad = (input: PadInput): DeviceDef => ({
  id: input.id,
  name: input.name,
  family: input.family,
  body: { kind: "pad", style: input.style },
  controls: makeControls(input),
  mover: "dpad",
  movers: input.layout === "six" ? ["dpad"] : ["dpad", "leftStick"],
  grips: makeGrips(input),
  live: "gamepad",
  liveNote: input.note ?? GAMEPAD_NOTE,
  view: { target: [0, PAD_HEIGHT + 0.4, 0.8], distance: 38 },
  deck: PAD_HEIGHT + deckOf(input.style),
});

const PS_FACE: PadInput["face"] = ["□", "△", "✕", "○"];
const PS_SHOULDERS: PadInput["shoulders"] = ["L1", "R1", "L2", "R2"];
const XB_FACE: PadInput["face"] = ["X", "Y", "A", "B"];
const XB_SHOULDERS: PadInput["shoulders"] = ["LB", "RB", "LT", "RT"];

export const PADS: PadInput[] = [
  {
    id: "ps-dual",
    name: "PlayStation-style pad",
    family: "playstation",
    style: "dual",
    face: PS_FACE,
    shoulders: PS_SHOULDERS,
    layout: "even",
  },
  {
    id: "ps-classic",
    name: "Older PlayStation-style pad",
    family: "playstation",
    style: "dualClassic",
    face: PS_FACE,
    shoulders: PS_SHOULDERS,
    layout: "even",
  },
  {
    id: "ps-fight",
    name: "PlayStation-style fighting pad",
    family: "playstation",
    style: "fight",
    face: PS_FACE,
    shoulders: PS_SHOULDERS,
    layout: "six",
  },
  {
    id: "ps-six",
    name: "Six-button pad, PlayStation symbols",
    family: "playstation",
    style: "six",
    face: PS_FACE,
    shoulders: PS_SHOULDERS,
    layout: "six",
  },
  {
    id: "xb-standard",
    name: "Xbox-style pad",
    family: "xbox",
    style: "offset",
    face: XB_FACE,
    shoulders: XB_SHOULDERS,
    layout: "offset",
  },
  {
    id: "xb-paddles",
    name: "Xbox-style pad with rear paddles",
    family: "xbox",
    style: "offsetPaddles",
    face: XB_FACE,
    shoulders: XB_SHOULDERS,
    layout: "offset",
    hasPaddles: true,
    note: "Browsers do not see most rear paddles as buttons of their own. They repeat the button that the pad itself assigned to them.",
  },
  {
    id: "xb-fight",
    name: "Xbox-style fighting pad",
    family: "xbox",
    style: "fight",
    face: XB_FACE,
    shoulders: XB_SHOULDERS,
    layout: "six",
  },
  {
    id: "xb-six",
    name: "Six-button pad, Xbox letters",
    family: "xbox",
    style: "six",
    face: XB_FACE,
    shoulders: XB_SHOULDERS,
    layout: "six",
  },
  {
    id: "nintendo",
    name: "Nintendo-style pad",
    family: "other",
    style: "nintendo",
    face: ["Y", "X", "B", "A"],
    shoulders: ["L", "R", "ZL", "ZR"],
    layout: "offset",
  },
  {
    id: "generic-usb",
    name: "Generic USB gamepad",
    family: "other",
    style: "generic",
    face: ["4", "1", "3", "2"],
    shoulders: ["L1", "R1", "L2", "R2"],
    layout: "even",
    note: "Generic pads number their buttons in any order. Run the setup once so every button is known.",
  },
  {
    id: "fightpad",
    name: "Fightpad",
    family: "other",
    style: "fight",
    face: ["X", "Y", "A", "B"],
    shoulders: ["L", "R", "ZL", "ZR"],
    layout: "six",
  },
];
export const makePadById = (id: string): DeviceDef =>
  makePad(PADS.find((item) => item.id === id)!);
