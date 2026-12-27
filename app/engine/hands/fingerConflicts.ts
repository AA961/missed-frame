import {
  inputsIn,
  isAttack,
  type InputMask,
  type RelInput,
} from "@/types/input";
import type { Route } from "@/types/technique";
import type { ControlDef, FingerMap } from "@/types/device";
import { controlName, type LabSetup } from "@/controllers/setup";
import { controlOfInput } from "@/engine/execution/execution";
import { fingerName } from "./fingerAssignment";
import { FINGER_NAMES, fingerId, nameOf, sideOf, type FingerId } from "./rig";

export interface FingerConflict {
  kind: "together" | "jump" | "stretch" | "crossed" | "free";
  /** Together cannot be played at all. The others are only harder. */
  isBlocking: boolean;
  text: string;
  controls: string[];
  /** A change that solves it, when there is a clear one. */
  fix: { control: string; finger: FingerId; text: string } | null;
}

/** Farthest a neighbouring finger comfortably reaches from the middle of its hand, in centimetres. */
const REACH = 7.2;
const QUICK_FRAMES = 2;

const gapOf = (a: ControlDef, b: ControlDef): number =>
  Math.hypot(a.at[0] - b.at[0], a.at[2] - b.at[2]);
const inwardOf = (finger: FingerId): number =>
  (sideOf(finger) === "left" ? 1 : -1) *
  (4 - FINGER_NAMES.indexOf(nameOf(finger)));

/** The free finger of the same hand that sits best on a control. */
const freeFinger = (
  setup: LabSetup,
  control: ControlDef,
  taken: ReadonlySet<FingerId>,
  wish: FingerId,
): FingerId | null => {
  const side = sideOf(wish);
  const start = FINGER_NAMES.indexOf(nameOf(wish));
  const near = [start - 1, start + 1, start - 2, start + 2]
    .map((index) => FINGER_NAMES[index])
    .filter((name) => name !== undefined && name !== "thumb");
  const isLow = Object.entries(setup.fingers).every(([id, finger]) => {
    const other = setup.device.controls.find((item) => item.id === id);
    return (
      !other ||
      sideOf(finger) !== side ||
      other.id === control.id ||
      other.at[2] < control.at[2] - 1
    );
  });
  const list = [...(isLow ? (["thumb"] as const) : []), ...near];
  return (
    list
      .map((name) => fingerId(side, name))
      .find((finger) => !taken.has(finger)) ?? null
  );
};

/** Problems between a finger plan and one technique. An empty list means it can be played as planned. */
export const findConflicts = (
  setup: LabSetup,
  route: Route,
): FingerConflict[] => {
  const found = new Map<string, FingerConflict>();
  const { fingers, device } = setup;
  const steps = [
    ...route.opening,
    ...route.loop,
    ...(route.loop.length ? [route.loop[0]] : []),
  ];
  const controlFor = (input: RelInput): ControlDef | undefined => {
    const id = controlOfInput(setup, input);
    return device.controls.find((item) => item.id === id);
  };
  const partsOf = (mask: InputMask): ControlDef[] =>
    [...new Set(inputsIn(mask).map(controlFor))].filter(
      (item): item is ControlDef => item !== undefined,
    );
  const used = new Set(steps.flatMap((step) => partsOf(step.mask)));
  const taken = new Set(
    [...used].flatMap((item) => (fingers[item.id] ? [fingers[item.id]] : [])),
  );

  for (const item of used) {
    if (fingers[item.id] || item.kind === "lever") continue;
    found.set(`free/${item.id}`, {
      kind: "free",
      isBlocking: true,
      text: `No finger is set for ${controlName(item)}.`,
      controls: [item.id],
      fix: null,
    });
  }
  steps.forEach((step, index) => {
    const parts = partsOf(step.mask);
    parts.forEach((a, place) =>
      parts.slice(place + 1).forEach((b) => {
        const finger = fingers[a.id];
        if (!finger || finger !== fingers[b.id]) return;
        const key = `together/${[a.id, b.id].sort().join()}`;
        if (found.has(key)) return;
        // The attack moves away, because the direction usually has its natural finger already.
        const moved =
          isAttackControl(setup, a) && !isAttackControl(setup, b) ? a : b;
        const other = freeFinger(setup, moved, taken, finger);
        found.set(key, {
          kind: "together",
          isBlocking: true,
          controls: [a.id, b.id],
          text: `Your ${fingerName(finger)} would have to press ${controlName(a)} and ${controlName(b)} at the same time.`,
          fix: other
            ? {
                control: moved.id,
                finger: other,
                text: `Use your ${fingerName(other)} for ${controlName(moved)}.`,
              }
            : null,
        });
      }),
    );
    const next = steps[index + 1];
    if (!next) return;
    for (const a of parts) {
      for (const b of partsOf(next.mask)) {
        const finger = fingers[a.id];
        const isJump =
          a !== b &&
          finger &&
          finger === fingers[b.id] &&
          !parts.includes(b) &&
          !partsOf(next.mask).includes(a) &&
          step.min <= QUICK_FRAMES;
        if (!isJump || found.has(`jump/${a.id}/${b.id}`)) continue;
        const other = freeFinger(setup, b, taken, finger);
        found.set(`jump/${a.id}/${b.id}`, {
          kind: "jump",
          isBlocking: false,
          controls: [a.id, b.id],
          text: `Your ${fingerName(finger)} has to jump from ${controlName(a)} to ${controlName(b)} within a frame or two.`,
          fix: other
            ? {
                control: b.id,
                finger: other,
                text: `Use your ${fingerName(other)} for ${controlName(b)}.`,
              }
            : null,
        });
      }
    }
  });
  // Fingers of one hand should lie in the same order as their buttons.
  const list = [...used].filter(
    (item) =>
      fingers[item.id] &&
      nameOf(fingers[item.id]) !== "thumb" &&
      item.kind !== "dpad" &&
      item.kind !== "stick",
  );
  list.forEach((a, place) =>
    list.slice(place + 1).forEach((b) => {
      const [first, second] = [fingers[a.id], fingers[b.id]];
      if (sideOf(first) !== sideOf(second) || first === second) return;
      const [left, right] = a.at[0] <= b.at[0] ? [a, b] : [b, a];
      if (
        Math.abs(a.at[2] - b.at[2]) < 1.2 &&
        inwardOf(fingers[left.id]) * 1 > inwardOf(fingers[right.id]) &&
        right.at[0] - left.at[0] > 1
      ) {
        found.set(`crossed/${a.id}/${b.id}`, {
          kind: "crossed",
          isBlocking: false,
          controls: [a.id, b.id],
          text: `Your ${fingerName(fingers[left.id])} and ${fingerName(fingers[right.id], false)} would cross on ${controlName(left)} and ${controlName(right)}.`,
          fix: {
            control: left.id,
            finger: fingers[right.id],
            text: `Swap the two fingers.`,
          },
        });
      }
      if (gapOf(a, b) > REACH * 1.6 && device.body.kind !== "pad") {
        found.set(`stretch/${a.id}/${b.id}`, {
          kind: "stretch",
          isBlocking: false,
          controls: [a.id, b.id],
          text: `${controlName(a)} and ${controlName(b)} are ${gapOf(a, b).toFixed(0)} cm apart. That is far for one hand.`,
          fix: null,
        });
      }
    }),
  );
  return [...found.values()].sort(
    (a, b) => Number(b.isBlocking) - Number(a.isBlocking),
  );
};

const isAttackControl = (setup: LabSetup, item: ControlDef): boolean =>
  Object.entries(setup.controls).some(
    ([action, other]) => other?.id === item.id && isAttack(action as RelInput),
  );

/** Applies a suggestion. A swap exchanges the two fingers. */
export const applyFix = (
  fingers: FingerMap,
  conflict: FingerConflict,
): FingerMap => {
  if (!conflict.fix) return fingers;
  const { control, finger } = conflict.fix;
  const other = conflict.controls.find((id) => id !== control);
  return conflict.kind === "crossed" && other
    ? { ...fingers, [control]: finger, [other]: fingers[control] }
    : { ...fingers, [control]: finger };
};
