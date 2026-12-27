import { codeLabel } from "@/engine/input/bindings";
import type { ControlDef, DeviceDef, GripDef } from "@/types/device";
import { KEY, boundsOf, control, panelAround } from "./build";

export type KeyboardSize =
  "full" | "tkl" | "75" | "65" | "60" | "laptop" | "numpad" | "split";

/** A key as [code, x, row, width, depth], in key units. */
type Spot = [
  code: string,
  x: number,
  row: number,
  width?: number,
  depth?: number,
];

const run = (codes: string[], x: number, row: number): Spot[] =>
  codes.map((code, index) => [code, x + index, row]);
const letters = (text: string): string[] =>
  [...text].map((letter) => `Key${letter}`);
const digits = [..."1234567890"].map((digit) => `Digit${digit}`);

const MAIN: Spot[] = [
  ["Backquote", 0, 1],
  ...run([...digits, "Minus", "Equal"], 1, 1),
  ["Backspace", 13, 1, 2],
  ["Tab", 0, 2, 1.5],
  ...run([...letters("QWERTYUIOP"), "BracketLeft", "BracketRight"], 1.5, 2),
  ["Backslash", 13.5, 2, 1.5],
  ["CapsLock", 0, 3, 1.75],
  ...run([...letters("ASDFGHJKL"), "Semicolon", "Quote"], 1.75, 3),
  ["Enter", 12.75, 3, 2.25],
  ["ShiftLeft", 0, 4, 2.25],
  ...run([...letters("ZXCVBNM"), "Comma", "Period", "Slash"], 2.25, 4),
];
const LONG_SHIFT: Spot[] = [["ShiftRight", 12.25, 4, 2.75]];
const SHORT_SHIFT: Spot[] = [
  ["ShiftRight", 12.25, 4, 1.75],
  ["ArrowUp", 14, 4],
  ["ArrowLeft", 13, 5],
  ["ArrowDown", 14, 5],
  ["ArrowRight", 15, 5],
];
const BOTTOM: Spot[] = [
  ["ControlLeft", 0, 5, 1.25],
  ["MetaLeft", 1.25, 5, 1.25],
  ["AltLeft", 2.5, 5, 1.25],
  ["Space", 3.75, 5, 6.25],
];
const BOTTOM_LONG: Spot[] = [
  ...BOTTOM,
  ["AltRight", 10, 5, 1.25],
  ["MetaRight", 11.25, 5, 1.25],
  ["ContextMenu", 12.5, 5, 1.25],
  ["ControlRight", 13.75, 5, 1.25],
];
const BOTTOM_SHORT: Spot[] = [
  ...BOTTOM,
  ["AltRight", 10, 5],
  ["MetaRight", 11, 5],
  ["ControlRight", 12, 5],
];
const functionRow = (row: number): Spot[] => [
  ["Escape", 0, row],
  ...run(["F1", "F2", "F3", "F4"], 2, row),
  ...run(["F5", "F6", "F7", "F8"], 6.5, row),
  ...run(["F9", "F10", "F11", "F12"], 11, row),
];
const ARROWS: Spot[] = [
  ["ArrowUp", 16.25, 4],
  ["ArrowLeft", 15.25, 5],
  ["ArrowDown", 16.25, 5],
  ["ArrowRight", 17.25, 5],
];
const NAVIGATION: Spot[] = [
  ...run(["Insert", "Home", "PageUp"], 15.25, 1),
  ...run(["Delete", "End", "PageDown"], 15.25, 2),
];
const numpad = (x: number): Spot[] => [
  ...run(["NumLock", "NumpadDivide", "NumpadMultiply", "NumpadSubtract"], x, 1),
  ...run(["Numpad7", "Numpad8", "Numpad9"], x, 2),
  ["NumpadAdd", x + 3, 2, 1, 2],
  ...run(["Numpad4", "Numpad5", "Numpad6"], x, 3),
  ...run(["Numpad1", "Numpad2", "Numpad3"], x, 4),
  ["NumpadEnter", x + 3, 4, 1, 2],
  ["Numpad0", x, 5, 2],
  ["NumpadDecimal", x + 2, 5],
];
const compactFunctions = (last: string[]): Spot[] => [
  ...run(
    [
      "Escape",
      ...Array.from({ length: 12 }, (_, index) => `F${index + 1}`),
      ...last,
    ],
    0,
    0,
  ),
];
const LAPTOP: Spot[] = [
  ...compactFunctions(["Delete"]).map(([code, x, row]): Spot => [
    code,
    x * (15 / 14),
    row,
    15 / 14,
  ]),
  ...MAIN,
  ["ShiftRight", 12.25, 4, 2.75],
  ["ControlLeft", 0, 5, 1.25],
  ["MetaLeft", 1.25, 5, 1.25],
  ["AltLeft", 2.5, 5, 1.25],
  ["Space", 3.75, 5, 5.75],
  ["AltRight", 9.5, 5, 1.25],
  ["ControlRight", 10.75, 5, 1.25],
  ["ArrowLeft", 12, 5],
  ["ArrowUp", 13, 5, 1, 0.5],
  ["ArrowDown", 13, 5.5, 1, 0.5],
  ["ArrowRight", 14, 5],
];
/** Two halves with a gap in the middle, so the wrists stay straight. */
const SPLIT_GAP = 5;
const isRightHalf = ([code, x, row]: Spot): boolean =>
  code === "Space" ? false : x >= [0, 7, 6.5, 6.75, 7.25, 9][Math.floor(row)];
const SPLIT: Spot[] = [
  ...MAIN,
  ...LONG_SHIFT,
  ["ControlLeft", 0, 5, 1.25],
  ["MetaLeft", 1.25, 5, 1.25],
  ["AltLeft", 2.5, 5, 1.25],
  ["Space", 3.75, 5, 3],
  ["Enter2", 7.25, 5, 2.75],
  ["AltRight", 10, 5, 1.25],
  ["MetaRight", 11.25, 5, 1.25],
  ["ContextMenu", 12.5, 5, 1.25],
  ["ControlRight", 13.75, 5, 1.25],
].map((spot): Spot =>
  isRightHalf(spot as Spot) || spot[0] === "Enter2"
    ? [
        spot[0] as string,
        (spot[1] as number) + SPLIT_GAP,
        spot[2] as number,
        spot[3] as number,
      ]
    : (spot as Spot),
);

const LAYOUTS: Record<KeyboardSize, { name: string; spots: Spot[] }> = {
  full: {
    name: "Full-size keyboard",
    spots: [
      ...functionRow(-0.25),
      ...MAIN,
      ...LONG_SHIFT,
      ...BOTTOM_LONG,
      ...NAVIGATION,
      ...ARROWS,
      ...numpad(18.5),
    ],
  },
  tkl: {
    name: "Tenkeyless keyboard (TKL)",
    spots: [
      ...functionRow(-0.25),
      ...MAIN,
      ...LONG_SHIFT,
      ...BOTTOM_LONG,
      ...NAVIGATION,
      ...ARROWS,
    ],
  },
  "75": {
    name: "75% keyboard",
    spots: [
      ...compactFunctions(["PrintScreen", "Insert", "Delete"]),
      ...MAIN,
      ...SHORT_SHIFT,
      ...BOTTOM_SHORT,
      ["Home", 15, 1],
      ["PageUp", 15, 2],
      ["PageDown", 15, 3],
      ["End", 15, 4],
    ],
  },
  "65": {
    name: "65% keyboard",
    spots: [
      ...MAIN,
      ...SHORT_SHIFT,
      ...BOTTOM_SHORT,
      ["Delete", 15, 1],
      ["Home", 15, 2],
      ["PageUp", 15, 3],
      ["PageDown", 15, 4],
    ],
  },
  "60": {
    name: "60% keyboard",
    spots: [...MAIN, ...LONG_SHIFT, ...BOTTOM_LONG],
  },
  laptop: { name: "Laptop keyboard", spots: LAPTOP },
  numpad: {
    name: "Laptop with an external numpad",
    spots: [...LAPTOP, ...numpad(17.5)],
  },
  split: { name: "Split keyboard", spots: SPLIT },
};

const SHORT: Record<string, string> = {
  Backspace: "⌫",
  Tab: "Tab",
  CapsLock: "Caps",
  Enter: "Enter",
  ShiftLeft: "Shift",
  ShiftRight: "Shift",
  ControlLeft: "Ctrl",
  ControlRight: "Ctrl",
  AltLeft: "Alt",
  AltRight: "Alt",
  MetaLeft: "Win",
  MetaRight: "Win",
  ContextMenu: "Menu",
  Escape: "Esc",
  PageUp: "PgUp",
  PageDown: "PgDn",
  Insert: "Ins",
  Delete: "Del",
  PrintScreen: "PrtSc",
  NumLock: "Num",
  NumpadEnter: "Enter",
  Space: "",
  Enter2: "",
};
const capLabel = (code: string): string =>
  SHORT[code] ?? codeLabel(code).replace(/^Num /, "");

const PRESETS: Pick<GripDef, "id" | "name" | "note" | "confidence">[] = [
  {
    id: "typing",
    name: "Typing fingers",
    note: "Every key gets the finger that types it. Ring, middle and index rest on left, down and right.",
    confidence: "verified",
  },
  {
    id: "four",
    name: "Four attack fingers",
    note: "Each attack has its own finger, so any two buttons can go down together.",
    confidence: "community",
  },
  {
    id: "two",
    name: "Two attack fingers",
    note: "Index and middle finger do all four attacks and move between the rows.",
    confidence: "community",
  },
  {
    id: "arcade",
    name: "Like an arcade stick",
    note: "Index and middle on the punches, thumb on the left kick, middle drops to the right kick.",
    confidence: "community",
  },
];

const isThin = (size: KeyboardSize): boolean =>
  size === "laptop" || size === "numpad";

export const makeKeyboard = (size: KeyboardSize): DeviceDef => {
  const { name, spots } = LAYOUTS[size];
  const thin = isThin(size);
  const top = thin ? 1.35 : 2.7;
  const middle = (Math.max(...spots.map(([, x, , w = 1]) => x + w)) / 2) * KEY;
  const controls: ControlDef[] = spots.map(([code, x, row, w = 1, d = 1]) =>
    control({
      id: code,
      code: code === "Enter2" ? undefined : code,
      kind: "key",
      shape: "square",
      label: capLabel(code),
      name: code === "Space" ? "Space" : undefined,
      // Rows further away sit a little higher, like the profile of real key caps.
      at: [
        (x + w / 2) * KEY - middle,
        top + (thin ? 0 : (3 - row) * 0.09),
        (row + d / 2 - 3.5) * KEY,
      ],
      w: w * KEY - 0.1,
      d: d * KEY - 0.1,
      h: thin ? 0.22 : 0.95,
      travel: thin ? 0.16 : 0.4,
      isDecor: code === "Enter2",
    }),
  );
  const plate = top - (thin ? 0.2 : 0.85);
  const groups =
    size === "split"
      ? [
          controls.filter((item) => item.at[0] < 0),
          controls.filter((item) => item.at[0] >= 0),
        ]
      : size === "numpad"
        ? [
            controls.filter((item) => !item.id.startsWith("Num")),
            controls.filter((item) => item.id.startsWith("Num")),
          ]
        : [controls];
  const slabs = groups.flatMap((group, index) => {
    const isLaptop = thin && index === 0;
    const around = panelAround(
      group,
      isLaptop ? [1.4, 1.2, 1.4, 9] : [0.6, 0.6, 0.6, 0.6],
      plate + (thin ? 0.12 : 0.35),
      isLaptop ? 1.4 : 0.8,
    );
    if (!isLaptop) return [around];
    return [
      around,
      {
        x: around.x,
        z: around.z + around.d / 2 - 4.7,
        w: 10.5,
        d: 6.4,
        from: around.to,
        to: around.to + 0.03,
        radius: 0.5,
        tone: "plate" as const,
      },
    ];
  });
  const { left, right } = boundsOf(controls);
  return {
    id: `keyboard-${size}`,
    name,
    family: "keyboard",
    body: { kind: "slabs", slabs },
    controls,
    mover: null,
    grips: PRESETS.map((preset) => ({ ...preset, hands: {}, fingers: {} })),
    live: "keyboard",
    liveNote: "Works at once. Every press is read from your keyboard.",
    view: {
      target: [0, top, 0.6],
      distance: Math.max(32, (right - left) * 0.98),
    },
    deck: top,
  };
};

/** Loose keys for devices that mix keys with other parts. `x` and `row` count in key units from the first key. */
export const keyboardKeys = (
  keys: { code: string; x: number; row: number }[],
  x: number,
  z: number,
  top: number,
): ControlDef[] =>
  keys.map((key) =>
    control({
      id: key.code,
      kind: "key",
      shape: "square",
      label: capLabel(key.code),
      at: [x + key.x * KEY, top, z + key.row * KEY],
      w: KEY - 0.1,
      d: KEY - 0.1,
      h: 0.9,
      travel: 0.4,
    }),
  );

export const KEYBOARD_SIZES = Object.keys(LAYOUTS) as KeyboardSize[];
