import type { ControlDef, DeviceDef, FingerMap } from "@/types/device";
import type { GameAction } from "@/engine/input/bindings";
import { KEY } from "@/controllers/build";
import {
  fingerId,
  nameOf,
  sideOf,
  type FingerId,
  type FingerName,
  type HandSide,
} from "./rig";

/** Which control performs an action. */
export type Controls = Partial<Record<GameAction, ControlDef>>;

const INWARD: Record<HandSide, FingerName[]> = {
  left: ["ring", "middle", "index"],
  right: ["index", "middle", "ring"],
};
const byX = (a: ControlDef, b: ControlDef): number => a.at[0] - b.at[0];
const middleX = (items: ControlDef[]): number =>
  items.reduce((sum, item) => sum + item.at[0], 0) / Math.max(1, items.length);
const present = (items: (ControlDef | undefined)[]): ControlDef[] =>
  items.filter((item): item is ControlDef => item !== undefined);

/** Finger that types a key, by its column on the keyboard. */
const TYPING: Record<string, FingerId> = (() => {
  const map: Record<string, FingerId> = {};
  const add = (finger: FingerId, codes: string): void =>
    codes.split(" ").forEach((code) => (map[code] = finger));
  add(
    "left-little",
    "Digit1 KeyQ KeyZ Tab CapsLock ShiftLeft ControlLeft Backquote Escape",
  );
  add("left-ring", "Digit2 KeyW KeyA KeyX");
  add("left-middle", "Digit3 KeyE KeyS KeyC");
  add("left-index", "Digit4 Digit5 KeyR KeyT KeyD KeyF KeyG KeyV KeyB");
  add("left-thumb", "Space AltLeft");
  add(
    "right-index",
    "Digit6 Digit7 KeyY KeyU KeyH KeyJ KeyN KeyM ArrowLeft Numpad7 Numpad4 Numpad1",
  );
  add(
    "right-middle",
    "Digit8 KeyI KeyK Comma ArrowUp ArrowDown Numpad8 Numpad5 Numpad2",
  );
  add(
    "right-ring",
    "Digit9 KeyO KeyL Period ArrowRight Numpad9 Numpad6 Numpad3 NumpadDecimal",
  );
  add(
    "right-little",
    "Digit0 KeyP Semicolon Slash Quote BracketLeft BracketRight Minus Equal Backspace Enter ShiftRight NumpadAdd NumpadEnter",
  );
  add("right-thumb", "AltRight Numpad0");
  return map;
})();

export interface AssignmentInput {
  device: DeviceDef;
  gripId: string;
  controls: Controls;
}

const assignMovement = (
  { controls }: AssignmentInput,
  side: HandSide,
  map: FingerMap,
): void => {
  const row = present([controls.left, controls.down, controls.right]).sort(byX);
  row.forEach(
    (item, index) =>
      (map[item.id] = fingerId(
        side,
        INWARD[side][index + (row.length < 3 ? 1 : 0)] ?? "index",
      )),
  );
  const { up, down } = controls;
  if (!up || map[up.id]) return;
  const anchor = down ?? row[Math.floor(row.length / 2)];
  const isBelow =
    up.kind !== "key"
      ? up.at[2] > anchor.at[2] + 1.5
      : up.id === "Space" || up.at[2] > anchor.at[2] + KEY * 1.4;
  if (isBelow) {
    map[up.id] = fingerId(side, "thumb");
    return;
  }
  const nearest = row.length
    ? row.reduce((best, item) =>
        Math.abs(item.at[0] - up.at[0]) < Math.abs(best.at[0] - up.at[0])
          ? item
          : best,
      )
    : null;
  // W sits between A and S. The middle finger reaches it, because the ring finger must stay on back.
  map[up.id] =
    down && Math.abs(down.at[0] - up.at[0]) < KEY * 1.3
      ? map[down.id]
      : nearest
        ? map[nearest.id]
        : fingerId(side, "middle");
};

/** The four attacks as a two by two block or a row. */
const assignAttacks = (
  { controls, gripId, device }: AssignmentInput,
  side: HandSide,
  map: FingerMap,
): void => {
  const attacks = present([
    controls["1"],
    controls["2"],
    controls["3"],
    controls["4"],
  ]);
  if (attacks.length === 0) return;
  const depth =
    Math.max(...attacks.map((item) => item.at[2])) -
    Math.min(...attacks.map((item) => item.at[2]));
  const isRow = depth < KEY * 0.7;
  const order: FingerName[] =
    side === "right"
      ? ["index", "middle", "ring", "little"]
      : ["little", "ring", "middle", "index"];
  if (isRow && attacks.length === 4) {
    const row = [...attacks].sort(byX);
    const pairs: FingerName[] =
      side === "right"
        ? ["index", "index", "middle", "middle"]
        : ["middle", "middle", "index", "index"];
    row.forEach(
      (item, index) =>
        (map[item.id] = fingerId(
          side,
          gripId === "two" ? pairs[index] : order[index],
        )),
    );
    return;
  }
  const isTyping = gripId === "typing" && device.family === "keyboard";
  const halfX = middleX(attacks);
  const halfZ =
    attacks.reduce((sum, item) => sum + item.at[2], 0) / attacks.length;
  for (const item of attacks) {
    const isInner = side === "right" ? item.at[0] < halfX : item.at[0] > halfX;
    const isNear = item.at[2] > halfZ;
    const typed = isTyping && item.code ? TYPING[item.code] : undefined;
    if (typed && sideOf(typed) === side) map[item.id] = typed;
    else if (gripId === "four")
      map[item.id] = fingerId(
        side,
        isNear ? (isInner ? "thumb" : "ring") : isInner ? "index" : "middle",
      );
    else if (gripId === "arcade")
      map[item.id] = fingerId(
        side,
        isNear && isInner ? "thumb" : isInner ? "index" : "middle",
      );
    else map[item.id] = fingerId(side, isInner ? "index" : "middle");
  }
};

/** Which hand works the directions, judged by where the keys are. */
export const movementSide = (controls: Controls): HandSide => {
  const move = present([
    controls.left,
    controls.down,
    controls.right,
    controls.up,
  ]);
  const attack = present([
    controls["1"],
    controls["2"],
    controls["3"],
    controls["4"],
  ]);
  if (!move.length) return "left";
  return !attack.length || middleX(move) <= middleX(attack) ? "left" : "right";
};
const otherSide = (side: HandSide): HandSide =>
  side === "left" ? "right" : "left";

/** Combined buttons and extras go to the free finger that is closest. */
const assignRest = (
  { controls, device }: AssignmentInput,
  side: HandSide,
  map: FingerMap,
): void => {
  const rest = Object.values(controls).filter((item) => item && !map[item.id]);
  for (const item of rest) {
    const typed =
      device.family === "keyboard" && item.code ? TYPING[item.code] : undefined;
    if (typed) {
      map[item.id] = typed;
      continue;
    }
    const taken = Object.entries(map).flatMap(([id, finger]) => {
      const other = device.controls.find((entry) => entry.id === id);
      return other ? [{ finger, at: other.at }] : [];
    });
    const near = taken
      .filter(({ finger }) => sideOf(finger) === side)
      .sort(
        (a, b) =>
          Math.hypot(a.at[0] - item.at[0], a.at[2] - item.at[2]) -
          Math.hypot(b.at[0] - item.at[0], b.at[2] - item.at[2]),
      );
    const isBeyond =
      near.length > 0 &&
      Math.abs(item.at[0]) >
        Math.max(...near.map(({ at }) => Math.abs(at[0]))) + 0.5;
    map[item.id] = isBeyond
      ? fingerId(side, "ring")
      : (near[0]?.finger ?? fingerId(side, "index"));
  }
};

/** The finger for every control in use, from the grip and the current bindings. */
export const assignFingers = (input: AssignmentInput): FingerMap => {
  const grip =
    input.device.grips.find((item) => item.id === input.gripId) ??
    input.device.grips[0];
  const map: FingerMap = { ...grip?.fingers };
  for (const item of input.device.controls)
    if (item.finger) map[item.id] = item.finger;
  if (input.device.body.kind === "pad" || input.device.mover) {
    // Pads and sticks: the grip already says who works what. Only gaps are filled.
    if (input.device.isCustom || input.device.family === "stick") {
      const auto: FingerMap = {};
      // Lever grips only say what the left hand does.
      const gripId = input.device.grips.some((item) => item.id === "four")
        ? input.gripId
        : input.device.isCustom
          ? "four"
          : "arcade";
      assignAttacks({ ...input, gripId }, "right", auto);
      for (const [id, finger] of Object.entries(auto)) map[id] ??= finger;
    }
    assignRest(input, "right", map);
    return map;
  }
  const side = movementSide(input.controls);
  const auto: FingerMap = {};
  assignMovement(input, side, auto);
  assignAttacks(input, otherSide(side), auto);
  const merged = { ...auto, ...map };
  assignRest(input, otherSide(side), merged);
  return merged;
};

export const FINGER_LABELS: Record<FingerName, string> = {
  thumb: "thumb",
  index: "index finger",
  middle: "middle finger",
  ring: "ring finger",
  little: "little finger",
};
export const FINGER_SHORT: Record<FingerName, string> = {
  thumb: "Thumb",
  index: "Index",
  middle: "Middle",
  ring: "Ring",
  little: "Little",
};
export const fingerName = (finger: FingerId, hasSide = true): string =>
  `${hasSide ? `${sideOf(finger)} ` : ""}${FINGER_LABELS[nameOf(finger)]}`;
/** Anatomical numbers, L1 is the left thumb. Never to be confused with the shoulder buttons of a pad. */
export const fingerNumber = (finger: FingerId): string =>
  `${sideOf(finger) === "left" ? "L" : "R"}${["thumb", "index", "middle", "ring", "little"].indexOf(nameOf(finger)) + 1}`;
/** One colour for each finger, the same on every device. */
export const FINGER_COLORS: Record<FingerName, string> = {
  thumb: "#f2c230",
  index: "#28c3e0",
  middle: "#4cc66a",
  ring: "#a57bf0",
  little: "#f58a3c",
};
