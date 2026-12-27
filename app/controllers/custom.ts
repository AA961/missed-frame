import type { ControlDef, DeviceDef, GripDef, Slab } from "@/types/device";
import type { CustomLayout, CustomPart } from "@/types/lab";
import { isFinger } from "@/engine/hands/rig";
import { GAME_ACTIONS, type GameAction } from "@/engine/input/bindings";
import { arcade, control, panelAround, viewOf } from "./build";
import { leverGrips } from "./sticks";

const PANEL = 2.6;
const LEVER_HEIGHT = 4;

const PLAY: GripDef[] = [
  {
    id: "four",
    name: "One finger for each attack",
    note: "Thumb and ring finger take the lower row, so any two attacks can go down together.",
    confidence: "community",
    hands: {},
    fingers: {},
  },
  {
    id: "arcade",
    name: "Index, middle, thumb",
    note: "Index and middle finger on the upper row, thumb on the first lower button.",
    confidence: "community",
    hands: {},
    fingers: {},
  },
  {
    id: "two",
    name: "Two attack fingers",
    note: "Index and middle finger cover everything.",
    confidence: "community",
    hands: {},
    fingers: {},
  },
];

const toControl = (part: CustomPart): ControlDef => {
  const extra: Partial<ControlDef> = {
    w: part.size,
    d: part.size,
    shape: part.shape,
    name: part.label || undefined,
    code: part.code || undefined,
    tint: part.color || undefined,
    action: (GAME_ACTIONS as readonly string[]).includes(part.action)
      ? (part.action as GameAction)
      : undefined,
    finger: isFinger(part.finger) ? part.finger : undefined,
    group: String(part.group),
    turn: part.turn || undefined,
  };
  if (part.type === "lever")
    return control({
      id: part.id,
      kind: "lever",
      label: "",
      at: [part.x, PANEL + LEVER_HEIGHT, part.z],
      ...extra,
      w: 3.5,
      d: 3.5,
      h: 3.5,
      travel: 0,
      name: "Lever",
      action: undefined,
      shape: "round",
    });
  if (part.type === "dpad")
    return control({
      id: part.id,
      kind: "dpad",
      label: "",
      at: [part.x, PANEL + 0.34, part.z],
      ...extra,
      h: 0.5,
      travel: 0.1,
      name: "D-pad",
      action: undefined,
      shape: "cross",
    });
  if (part.shape === "bar") Object.assign(extra, { w: part.size * 2.2 });
  if (part.type === "key")
    return control({
      id: part.id,
      kind: "key",
      label: part.label,
      at: [part.x, PANEL + 0.9, part.z],
      ...extra,
      h: 0.9,
      travel: 0.4,
      shape: part.shape === "round" ? "square" : part.shape,
    });
  return arcade(part.id, part.label, part.x, part.z, PANEL, extra);
};

/** A device from the designer. It goes through exactly the same steps as the built-in ones. */
export const makeCustom = (layout: CustomLayout): DeviceDef => {
  const parts = layout.parts.length
    ? layout.parts
    : [
        {
          id: "b1",
          type: "button",
          x: 0,
          z: 0,
          size: 2.7,
          shape: "round",
          label: "",
          color: "",
          action: "1",
          code: "",
          finger: "",
          group: 0,
        } satisfies CustomPart,
      ];
  const controls = parts.map(toControl);
  const mover = controls.find(
    (item) => item.kind === "lever" || item.kind === "dpad",
  );
  const around = controls.map((item) =>
    item.kind === "lever" ? { ...item, w: 9, d: 9 } : item,
  );
  const body: Slab = panelAround(around, [2.6, 3.6, 2.6, 4], PANEL, 1.5);
  const isLever = mover?.kind === "lever";
  const hasKeys = parts.every((part) => part.code !== "");
  return {
    id: layout.id,
    name: layout.name,
    family: "custom",
    body: { kind: "slabs", slabs: [body] },
    controls,
    mover: mover?.id ?? null,
    ...(isLever
      ? {
          lever: {
            top: "ball" as const,
            gate: "square" as const,
            throw: 1.55,
            height: LEVER_HEIGHT,
            pivot: 3.2,
          },
        }
      : {}),
    grips: isLever
      ? leverGrips("ball", mover.at)
      : mover
        ? PLAY.map((grip) => ({
            ...grip,
            fingers: { [mover.id]: "left-thumb" as const },
          }))
        : PLAY,
    live: hasKeys ? "keyboard" : "setup",
    liveNote: hasKeys
      ? "Every part has its own key, so it plays from the keyboard."
      : "Connect a controller and run the setup, or give every part a key.",
    view: viewOf(body, 1.04),
    deck: PANEL,
    isCustom: true,
  };
};

const part = (
  id: string,
  x: number,
  z: number,
  action: string,
  more: Partial<CustomPart> = {},
): CustomPart => ({
  id,
  type: "button",
  x,
  z,
  size: 2.6,
  shape: "round",
  label: "",
  color: "",
  action,
  code: "",
  finger: "",
  group: 0,
  ...more,
});

type KeyRow = readonly (readonly [
  action: string,
  code: string,
  label: string,
  x: number,
  z: number,
])[];
const keyRow = (
  row: KeyRow,
  x: number,
  group: number,
  size: number,
  hasCode: boolean,
): CustomPart[] =>
  row.map(([action, code, label, dx, dz]) =>
    part(isNaN(Number(action)) ? action : `a${action}`, x + dx, dz, action, {
      type: "key",
      shape: "square",
      size,
      code: hasCode ? code : "",
      label,
      group,
    }),
  );

/** Starting points for the designer. */
export const STARTERS: {
  id: string;
  name: string;
  make: () => CustomPart[];
}[] = [
  {
    id: "leverless",
    name: "Leverless",
    make: () => [
      part("left", -10, 0, "left", { label: "←", group: 1 }),
      part("down", -7, -0.2, "down", { label: "↓", group: 1 }),
      part("right", -4.2, 1.2, "right", { label: "→", group: 1 }),
      part("up", -2.2, 7, "up", { label: "↑", group: 1, size: 3 }),
      part("p1", 0.6, -0.6, "1", { group: 2 }),
      part("p2", 3.6, -1.8, "2", { group: 2 }),
      part("k3", 0.4, 2.4, "3", { group: 2 }),
      part("k4", 3.4, 1.2, "4", { group: 2 }),
    ],
  },
  {
    id: "stick",
    name: "Stick and buttons",
    make: () => [
      part("lever", -10, 1, "", { type: "lever", group: 1 }),
      part("p1", -1, 0.4, "1", { group: 2 }),
      part("p2", 2, -1, "2", { group: 2 }),
      part("k3", -1.4, 3.6, "3", { group: 2 }),
      part("k4", 1.6, 2.2, "4", { group: 2 }),
    ],
  },
  {
    id: "mixbox",
    name: "Mixbox",
    make: () => [
      ...keyRow(
        [
          ["up", "KeyW", "↑", 0.5, -2.4],
          ["left", "KeyA", "←", -1.9, 0],
          ["down", "KeyS", "↓", 0.5, 0],
          ["right", "KeyD", "→", 2.9, 0],
        ],
        -9,
        1,
        2.2,
        false,
      ),
      part("p1", 0.6, -0.6, "1", { group: 2 }),
      part("p2", 3.6, -1.8, "2", { group: 2 }),
      part("k3", 0.4, 2.4, "3", { group: 2 }),
      part("k4", 3.4, 1.2, "4", { group: 2 }),
    ],
  },
  {
    id: "fightpad",
    name: "Fightpad",
    make: () => [
      part("dpad", -7, 0, "", {
        type: "dpad",
        shape: "square",
        size: 3.2,
        group: 1,
      }),
      ...(["1", "2", "heat", "3", "4", "rage"] as const).map((action, index) =>
        part(
          `b${index + 1}`,
          4 + (index % 3) * 2.2,
          index < 3 ? -1.1 : 1.1,
          action,
          { size: 1.75, group: 2 },
        ),
      ),
    ],
  },
  {
    id: "split",
    name: "Split keyboard",
    make: () => [
      ...keyRow(
        [
          ["up", "KeyW", "W", 0.5, -1.9],
          ["left", "KeyA", "A", -1.4, 0],
          ["down", "KeyS", "S", 0.5, 0],
          ["right", "KeyD", "D", 2.4, 0],
        ],
        -13,
        1,
        1.8,
        true,
      ),
      ...keyRow(
        [
          ["1", "KeyU", "U", 0, -1.9],
          ["2", "KeyI", "I", 1.9, -1.9],
          ["3", "KeyJ", "J", 0.4, 0],
          ["4", "KeyK", "K", 2.3, 0],
        ],
        11,
        2,
        1.8,
        true,
      ),
    ],
  },
  {
    id: "keys",
    name: "Small keyboard",
    make: () => [
      ...keyRow(
        [
          ["up", "KeyW", "W", 0.5, -1.9],
          ["left", "KeyA", "A", -1.4, 0],
          ["down", "KeyS", "S", 0.5, 0],
          ["right", "KeyD", "D", 2.4, 0],
        ],
        -8,
        1,
        1.8,
        true,
      ),
      ...keyRow(
        [
          ["1", "KeyU", "U", 0, -1.9],
          ["2", "KeyI", "I", 1.9, -1.9],
          ["3", "KeyJ", "J", 0.4, 0],
          ["4", "KeyK", "K", 2.3, 0],
        ],
        2,
        2,
        1.8,
        true,
      ),
    ],
  },
];

export const LIMIT = 40;
const clean = (
  value: unknown,
  low: number,
  high: number,
  fallback: number,
): number =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.max(low, Math.min(high, value))
    : fallback;
const text = (value: unknown, length = 12): string =>
  typeof value === "string" ? value.slice(0, length) : "";

/** Turns anything into a usable layout, or null when there is nothing to use. */
export const cleanLayout = (data: unknown, id: string): CustomLayout | null => {
  const source = data as {
    name?: unknown;
    parts?: unknown;
    accepted?: unknown;
  } | null;
  if (!source || !Array.isArray(source.parts) || source.parts.length === 0)
    return null;
  const seen = new Set<string>();
  const parts = (source.parts as Record<string, unknown>[])
    .slice(0, LIMIT)
    .filter((item) => typeof item === "object" && item !== null)
    .map((item, index): CustomPart => {
      const type =
        (["button", "key", "lever", "dpad"] as const).find(
          (kind) => kind === item.type,
        ) ?? "button";
      let partId = text(item.id, 20) || `part${index}`;
      if (seen.has(partId)) partId = `part${index}-${seen.size}`;
      seen.add(partId);
      return {
        id: partId,
        type,
        x: clean(item.x, -25, 25, 0),
        z: clean(item.z, -12, 14, 0),
        size: clean(item.size, 1, 8, 2.6),
        shape:
          (["round", "square", "bar"] as const).find(
            (shape) => shape === item.shape,
          ) ?? "round",
        label: text(item.label),
        color: /^#[0-9a-f]{6}$/i.test(text(item.color)) ? text(item.color) : "",
        action: text(item.action),
        code: text(item.code, 24),
        finger: text(item.finger),
        group: clean(item.group, 0, 9, 0),
        turn: clean(item.turn, -180, 180, 0),
      };
    });
  const accepted = Array.isArray(source.accepted)
    ? source.accepted
        .filter((item): item is string => typeof item === "string")
        .slice(0, 60)
    : [];
  return {
    id,
    name: text(source.name, 40) || "Imported layout",
    parts,
    ...(accepted.length ? { accepted } : {}),
  };
};

/** Reads a layout from a file and drops anything that is not a layout. */
export const parseLayout = (source: string): CustomLayout => {
  const data = JSON.parse(source) as {
    format?: string;
    layout?: unknown;
  } | null;
  const layout =
    data?.format === LAYOUT_FORMAT
      ? cleanLayout(data.layout, `custom-${Date.now().toString(36)}`)
      : null;
  if (!layout)
    throw new Error("This file is not a controller layout from this app.");
  return layout;
};
export const LAYOUT_FORMAT = "tekken-execution-lab/controller";
export const exportLayout = (layout: CustomLayout): string =>
  JSON.stringify(
    {
      format: LAYOUT_FORMAT,
      version: 1,
      layout: { name: layout.name, parts: layout.parts },
    },
    null,
    2,
  );
