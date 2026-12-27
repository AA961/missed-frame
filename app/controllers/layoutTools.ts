import type { CustomLayout, CustomPart } from "@/types/lab";
import type { LabSetup } from "./setup";
import { controlName } from "./setup";
import { ATTACK_ACTIONS, codeLabel } from "@/engine/input/bindings";
import { fingerName } from "@/engine/hands/fingerAssignment";
import { reachWith } from "@/engine/hands/fingerSolver";
import type { HandPose } from "@/engine/hands/motionPlan";
import { isFinger, nameOf, type FingerId } from "@/engine/hands/rig";
import type { Vec3 } from "@/engine/hands/math3";

/** The table the designer draws on, in centimetres. */
export const TABLE = { left: -25, right: 25, back: -12, front: 14 };
export const GRID = 0.5;
/** Distance at which a part jumps in line with another one. */
const PULL = 0.4;

export const sizeOf = (part: CustomPart): [number, number] => {
  const [w, d] =
    part.type === "lever"
      ? [3.5, 3.5]
      : [part.shape === "bar" ? part.size * 2.2 : part.size, part.size];
  return Math.abs(Math.sin(((part.turn ?? 0) * Math.PI) / 180)) > 0.7
    ? [d, w]
    : [w, d];
};
const round = (value: number): number => Math.round(value * 100) / 100;
const within = (value: number, low: number, high: number): number =>
  Math.max(low, Math.min(high, value));

export interface Guides {
  x: number | null;
  z: number | null;
}

/** Pulls moved parts in line with the ones that stay, or onto the grid. Returns the shift that is really used. */
export const snapShift = (
  moved: readonly CustomPart[],
  others: readonly CustomPart[],
  shift: [number, number],
  options: { hasGrid: boolean; hasGuides: boolean },
): { shift: [number, number]; guides: Guides } => {
  const lead = moved[0];
  const guides: Guides = { x: null, z: null };
  if (!lead) return { shift, guides };
  const next: [number, number] = [...shift];
  for (const [axis, key] of [
    [0, "x"],
    [1, "z"],
  ] as const) {
    const wanted = lead[key] + shift[axis];
    const near = options.hasGuides
      ? others
          .map((item) => item[key])
          .sort((a, b) => Math.abs(a - wanted) - Math.abs(b - wanted))[0]
      : undefined;
    if (near !== undefined && Math.abs(near - wanted) < PULL) {
      next[axis] = near - lead[key];
      guides[key] = near;
    } else if (options.hasGrid)
      next[axis] = Math.round(wanted / GRID) * GRID - lead[key];
  }
  return { shift: next, guides };
};

export const moveParts = (
  parts: readonly CustomPart[],
  ids: ReadonlySet<string>,
  [dx, dz]: [number, number],
): CustomPart[] =>
  parts.map((item) =>
    ids.has(item.id)
      ? {
          ...item,
          x: round(within(item.x + dx, TABLE.left, TABLE.right)),
          z: round(within(item.z + dz, TABLE.back, TABLE.front)),
        }
      : item,
  );

const middleOf = (parts: readonly CustomPart[]): [number, number] => [
  (Math.min(...parts.map((item) => item.x)) +
    Math.max(...parts.map((item) => item.x))) /
    2,
  (Math.min(...parts.map((item) => item.z)) +
    Math.max(...parts.map((item) => item.z))) /
    2,
];

/** Opens or closes the gaps between the chosen parts. */
export const spreadParts = (
  parts: readonly CustomPart[],
  ids: ReadonlySet<string>,
  factor: number,
): CustomPart[] => {
  const chosen = parts.filter((item) => ids.has(item.id));
  if (chosen.length < 2) return [...parts];
  const [x, z] = middleOf(chosen);
  return parts.map((item) =>
    ids.has(item.id)
      ? {
          ...item,
          x: round(within(x + (item.x - x) * factor, TABLE.left, TABLE.right)),
          z: round(within(z + (item.z - z) * factor, TABLE.back, TABLE.front)),
        }
      : item,
  );
};

/** Turns the chosen parts together around their middle, clockwise as seen from above. */
export const turnParts = (
  parts: readonly CustomPart[],
  ids: ReadonlySet<string>,
  degrees: number,
): CustomPart[] => {
  const chosen = parts.filter((item) => ids.has(item.id));
  if (!chosen.length) return [...parts];
  const [x, z] = middleOf(chosen);
  const [sin, cos] = [
    Math.sin((degrees * Math.PI) / 180),
    Math.cos((degrees * Math.PI) / 180),
  ];
  const wrap = (angle: number): number =>
    ((((angle + 180) % 360) + 360) % 360) - 180;
  return parts.map((item) =>
    ids.has(item.id)
      ? {
          ...item,
          x: round(
            within(
              x + (item.x - x) * cos - (item.z - z) * sin,
              TABLE.left,
              TABLE.right,
            ),
          ),
          z: round(
            within(
              z + (item.x - x) * sin + (item.z - z) * cos,
              TABLE.back,
              TABLE.front,
            ),
          ),
          turn: wrap((item.turn ?? 0) - degrees),
        }
      : item,
  );
};

/** The whole layout the other way round, for playing with the hands swapped. Left stays left. */
export const mirrorParts = (parts: readonly CustomPart[]): CustomPart[] => {
  const swap = (finger: string): string =>
    isFinger(finger)
      ? finger.startsWith("left")
        ? finger.replace("left", "right")
        : finger.replace("right", "left")
      : finger;
  const mirrored = parts.map((item) => ({
    ...item,
    x: round(-item.x),
    turn: item.turn ? -item.turn : 0,
    finger: swap(item.finger),
  }));
  const [left, right] = [
    mirrored.find((item) => item.action === "left"),
    mirrored.find((item) => item.action === "right"),
  ];
  if (left && right)
    [left.x, right.x, left.z, right.z] = [right.x, left.x, right.z, left.z];
  return mirrored;
};

export interface LayoutProblem {
  id: string;
  parts: string[];
  text: string;
  isBlocking: boolean;
}

/** Everything about a layout that makes it hard or impossible to play, whatever the technique is. */
export const layoutProblems = (
  layout: CustomLayout,
  setup: LabSetup,
): LayoutProblem[] => {
  const problems: LayoutProblem[] = [];
  const nameFor = (part: CustomPart): string =>
    controlName(setup.device.controls.find((item) => item.id === part.id)) ||
    part.label ||
    part.id;
  const { parts } = layout;
  parts.forEach((a, index) =>
    parts.slice(index + 1).forEach((b) => {
      const [[aw, ad], [bw, bd]] = [sizeOf(a), sizeOf(b)];
      const both = [a.id, b.id];
      const isRound = a.shape === "round" && b.shape === "round";
      const isOver = isRound
        ? Math.hypot(a.x - b.x, a.z - b.z) < (aw + bw) / 2 - 0.05
        : Math.abs(a.x - b.x) < (aw + bw) / 2 - 0.05 &&
          Math.abs(a.z - b.z) < (ad + bd) / 2 - 0.05;
      if (isOver)
        problems.push({
          id: `over/${both.join()}`,
          parts: both,
          isBlocking: true,
          text: `${nameFor(a)} and ${nameFor(b)} lie on top of each other.`,
        });
      if (a.action && a.action === b.action)
        problems.push({
          id: `twice/${both.join()}`,
          parts: both,
          isBlocking: false,
          text: `Two parts do the same thing (${a.action}). The hands use the first one.`,
        });
      if (a.code && a.code === b.code)
        problems.push({
          id: `key/${both.join()}`,
          parts: both,
          isBlocking: true,
          text: `${codeLabel(a.code)} is set for two parts.`,
        });
    }),
  );
  // Any two attacks may be needed together, and so may a direction with an attack.
  const list = Object.entries(setup.controls).flatMap(([action, item]) =>
    item && !action.includes("+") && !["heat", "rage"].includes(action)
      ? [{ action, item, finger: setup.fingers[item.id] }]
      : [],
  );
  list.forEach((a, index) =>
    list.slice(index + 1).forEach((b) => {
      if (!a.finger || a.finger !== b.finger || a.item.id === b.item.id) return;
      const isAttack = [a, b].map(({ action }) =>
        (ATTACK_ACTIONS as readonly string[]).includes(action),
      );
      const isNeeded =
        (isAttack[0] && isAttack[1]) ||
        isAttack[0] !== isAttack[1] ||
        ![a.action, b.action].every((action) =>
          ["up", "down"].includes(action),
        );
      const isDiagonal =
        !isAttack[0] &&
        !isAttack[1] &&
        [a.action, b.action].some((action) => action === "up");
      if (isNeeded && !isDiagonal)
        problems.push({
          id: `finger/${[a.item.id, b.item.id].join()}`,
          parts: [a.item.id, b.item.id],
          isBlocking: true,
          text: `Your ${fingerName(a.finger as FingerId)} works ${controlName(a.item)} and ${controlName(b.item)}, so they cannot go down together.`,
        });
    }),
  );
  if (setup.missing.length)
    problems.push({
      id: `missing/${setup.missing.join()}`,
      parts: [],
      isBlocking: true,
      text: `Nothing is set for ${setup.missing.map((action) => ({ left: "left", right: "right", up: "up", down: "down" })[action as "up"] ?? `attack ${action}`).join(", ")}.`,
    });
  return problems.sort((a, b) => Number(b.isBlocking) - Number(a.isBlocking));
};

const DIRECTIONS = 40;
const FAR = 12;
const MISS = 0.18;

/** Outline of the area a fingertip reaches on the panel while the palm rests. */
export const reachOutline = (
  hand: HandPose,
  finger: FingerId,
  height: number,
): [number, number][] => {
  const name = nameOf(finger);
  const home = hand.joints[name][3];
  const canReach = (x: number, z: number): boolean =>
    reachWith(name, hand.palm, [x, height, z] as Vec3, hand.size).miss < MISS;
  // The resting tip is slightly curled in, so the search starts at a point that is surely inside.
  const from: [number, number] = [home[0], home[2]];
  return Array.from({ length: DIRECTIONS }, (_, index): [number, number] => {
    const angle = (index / DIRECTIONS) * Math.PI * 2;
    let [low, high] = [0, FAR];
    for (let i = 0; i < 9; i++) {
      const half = (low + high) / 2;
      if (
        canReach(
          from[0] + Math.cos(angle) * half,
          from[1] + Math.sin(angle) * half,
        )
      )
        low = half;
      else high = half;
    }
    return [
      round(from[0] + Math.cos(angle) * low),
      round(from[1] + Math.sin(angle) * low),
    ];
  });
};
