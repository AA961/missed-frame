import type { ControlDef, DeviceDef, GripDef, Slab } from "@/types/device";
import { arcade, panelAround, viewOf } from "./build";
import { keyboardKeys } from "./keyboard";
import { NOIR, VIEWLIX, attackButtons } from "./sticks";

const PANEL = 2.6;
const SMALL = { w: 2.15, d: 2.15 };

const PLAY: GripDef[] = [
  {
    id: "arcade",
    name: "Index, middle, thumb",
    note: "Index and middle finger on the punches, thumb on the left kick, middle drops to the right kick.",
    confidence: "community",
    hands: {},
    fingers: {},
  },
  {
    id: "four",
    name: "One finger for each attack",
    note: "Thumb and ring finger take the kicks, so any two attacks can go down together.",
    confidence: "community",
    hands: {},
    fingers: {},
  },
  {
    id: "two",
    name: "Two attack fingers",
    note: "Index and middle finger cover both rows.",
    confidence: "community",
    hands: {},
    fingers: {},
  },
];
/** The right hand takes forward as well, so forward and the punch come from one hand. First player side only. */
const REACH: GripDef = {
  id: "reach",
  name: "Reach across for electrics",
  confidence: "verified",
  hands: {},
  note: "Hit Box teaches this for the first player side: the right index finger presses forward and the right ring finger presses the punch, while the left middle finger holds down. On the other side use the normal grip.",
  fingers: { right: "right-index", b2: "right-ring", b1: "right-middle" },
};

interface LeverlessInput {
  id: string;
  name: string;
  layout: "standard" | "hitbox" | "extended" | "compact" | "split" | "thumb";
}

const movement = (x: number, z: number, small: boolean): ControlDef[] => {
  const size = small ? SMALL : { w: 2.25, d: 2.25 };
  const pitch = small ? 2.65 : 2.95;
  return [
    arcade("left", "←", x, z, PANEL, {
      ...size,
      action: "left",
      name: "Left",
      group: "move",
    }),
    arcade("down", "↓", x + pitch, z - 0.1, PANEL, {
      ...size,
      action: "down",
      name: "Down",
      group: "move",
    }),
    arcade("right", "→", x + pitch * 1.92, z + 1.35, PANEL, {
      ...size,
      action: "right",
      name: "Right",
      group: "move",
    }),
  ];
};

const makeLeverless = ({ id, name, layout }: LeverlessInput): DeviceDef => {
  const isCompact = layout === "compact";
  const x = isCompact ? -11 : -13.4;
  const move = movement(x, -0.4, isCompact);
  const gap = layout === "split" ? 8 : 0;
  const right = move[2].at[0];
  const attackX = right + 3.2 + gap;
  const attacks = attackButtons(
    layout === "hitbox" || layout === "thumb" ? NOIR : VIEWLIX,
    attackX,
    0.45,
    PANEL,
    isCompact ? SMALL : { w: 2.4, d: 2.4 },
  ).map((item) =>
    isCompact
      ? {
          ...item,
          at: [
            attackX + (item.at[0] - attackX) * 0.8,
            item.at[1],
            0.45 + (item.at[2] - 0.45) * 0.8,
          ] as ControlDef["at"],
        }
      : item,
  );
  const upAt: [number, number] = [right + 2.3, isCompact ? 6.0 : 7.2];
  const up = arcade("up", "↑", upAt[0], upAt[1], PANEL, {
    w: isCompact ? 2.4 : 2.8,
    d: isCompact ? 2.4 : 2.8,
    action: "up",
    name: "Up",
    group: "move",
  });
  const extra: ControlDef[] = [];
  if (layout === "extended") {
    extra.push(
      arcade("up2", "↑", move[1].at[0] + 0.5, -3.4, PANEL, {
        ...SMALL,
        name: "Second up button",
        group: "move",
      }),
      arcade("l3", "", attackX - 0.2, -4.4, PANEL, {
        w: 1.7,
        d: 1.7,
        name: "Extra button 1",
      }),
      arcade("r3", "", attackX + 2.6, -5.6, PANEL, {
        w: 1.7,
        d: 1.7,
        name: "Extra button 2",
      }),
    );
  }
  if (layout === "thumb") {
    extra.push(
      arcade("t1", "", upAt[0] - 3.1, upAt[1] + 0.5, PANEL, {
        ...SMALL,
        name: "Left thumb button",
        action: "1+2",
        finger: "left-thumb",
      }),
      arcade("t2", "", upAt[0] + 3.1, upAt[1] + 0.3, PANEL, {
        ...SMALL,
        name: "Right thumb button",
        action: "3+4",
        finger: "right-thumb",
      }),
    );
  }
  const all = [...move, up, ...attacks, ...extra];
  let slabs: Slab[];
  if (layout === "split") {
    const halves = [[...move, up], [...attacks]];
    slabs = halves.map((half) =>
      panelAround(half, [2.4, 4, 2.4, 3], PANEL, 1.4),
    );
  } else
    slabs = [
      panelAround(
        all,
        isCompact ? [2, 3, 2, 2] : [3.4, 4.6, 3.6, 3],
        PANEL,
        1.5,
      ),
    ];
  const wide =
    slabs.length > 1
      ? {
          ...slabs[0],
          x: 0.5,
          w: slabs[1].x + slabs[1].w / 2 - slabs[0].x + slabs[0].w / 2,
        }
      : slabs[0];
  return {
    id,
    name,
    family: "leverless",
    body: { kind: "slabs", slabs },
    controls: all,
    mover: null,
    grips: layout === "split" ? [...PLAY] : [...PLAY, REACH],
    live: "gamepad",
    liveNote:
      "Shows up as a gamepad or as a keyboard. Its own chip often cleans opposite directions before the browser sees them, so test that in the setup.",
    view: viewOf(wide, 1.02),
    deck: PANEL,
  };
};

export const LEVERLESS: LeverlessInput[] = [
  {
    id: "leverless-standard",
    name: "Leverless controller",
    layout: "standard",
  },
  {
    id: "leverless-hitbox",
    name: "Leverless, Hit Box-style",
    layout: "hitbox",
  },
  { id: "leverless-extended", name: "Leverless, extended", layout: "extended" },
  { id: "leverless-compact", name: "Leverless, compact", layout: "compact" },
  { id: "leverless-split", name: "Leverless, split", layout: "split" },
  {
    id: "leverless-thumb",
    name: "Leverless with extra thumb buttons",
    layout: "thumb",
  },
];
export const makeLeverlessById = (id: string): DeviceDef =>
  makeLeverless(LEVERLESS.find((item) => item.id === id)!);

interface MixboxInput {
  id: string;
  name: string;
  keys: "wasd" | "arrows" | "esdf";
}
const MIX_KEYS: Record<
  MixboxInput["keys"],
  [string, string, number, number][]
> = {
  wasd: [
    ["up", "KeyW", 0.8, -1],
    ["left", "KeyA", 0, 0],
    ["down", "KeyS", 1, 0],
    ["right", "KeyD", 2, 0],
  ],
  arrows: [
    ["up", "ArrowUp", 1, -1],
    ["left", "ArrowLeft", 0, 0],
    ["down", "ArrowDown", 1, 0],
    ["right", "ArrowRight", 2, 0],
  ],
  esdf: [
    ["up", "Space", 2.6, 1.6],
    ["left", "KeyS", 0, 0],
    ["down", "KeyD", 1, 0],
    ["right", "KeyF", 2, 0],
  ],
};
const ARROW: Record<string, string> = {
  up: "↑",
  down: "↓",
  left: "←",
  right: "→",
};

const makeMixbox = ({ id, name, keys }: MixboxInput): DeviceDef => {
  const move = keyboardKeys(
    MIX_KEYS[keys].map(([, code, x, row]) => ({ code, x, row })),
    -13,
    -0.2,
    PANEL + 0.9,
  ).map((item, index) => {
    const action = MIX_KEYS[keys][index][0] as "up";
    return {
      ...item,
      id: action,
      code: undefined,
      label: ARROW[action],
      action,
      name: action[0].toUpperCase() + action.slice(1),
      group: "move",
    };
  });
  const attacks = attackButtons(VIEWLIX, -3.4, 0.4, PANEL, { w: 2.5, d: 2.5 });
  const body = panelAround(
    [...move, ...attacks],
    [3, 4.4, 3.4, 4.6],
    PANEL,
    1.4,
  );
  return {
    id,
    name,
    family: "mixbox",
    body: { kind: "slabs", slabs: [body] },
    controls: [...move, ...attacks],
    mover: null,
    grips: [...PLAY],
    live: "gamepad",
    liveNote:
      "Shows up as a gamepad or as a keyboard. Run the setup once if the buttons do not match.",
    view: viewOf(body, 1.02),
    deck: PANEL,
  };
};
export const MIXBOXES: MixboxInput[] = [
  { id: "mixbox-wasd", name: "Mixbox, WASD keys", keys: "wasd" },
  { id: "mixbox-arrows", name: "Mixbox, arrow keys", keys: "arrows" },
  { id: "mixbox-custom", name: "Mixbox, thumb jump", keys: "esdf" },
];
export const makeMixboxById = (id: string): DeviceDef =>
  makeMixbox(MIXBOXES.find((item) => item.id === id)!);
