import type { Attack, RelInput, Side } from "@/types/input";

export const MOVE_ACTIONS = ["up", "down", "left", "right"] as const;
export const ATTACK_ACTIONS = ["1", "2", "3", "4"] as const;
export const COMBO_ACTIONS = [
  "1+2",
  "3+4",
  "1+3",
  "2+4",
  "1+4",
  "2+3",
  "1+2+3",
  "1+2+4",
  "1+3+4",
  "2+3+4",
  "1+2+3+4",
] as const;
export const SPECIAL_ACTIONS = ["heat", "rage"] as const;
export const APP_ACTIONS = [
  "toggleRun",
  "restart",
  "resetPosition",
  "switchSide",
  "toggleTiming",
  "replayLast",
  "replayPause",
  "prevInput",
  "nextInput",
  "prevFrame",
  "nextFrame",
  "replayStart",
  "replayEnd",
  "toggleMetronome",
  "toggleGuide",
  "fullscreen",
  "openSettings",
  "exit",
] as const;

export type MoveAction = (typeof MOVE_ACTIONS)[number];
export type ComboAction = (typeof COMBO_ACTIONS)[number];
export type GameAction =
  MoveAction | Attack | ComboAction | (typeof SPECIAL_ACTIONS)[number];
export type AppAction = (typeof APP_ACTIONS)[number];
export type ActionId = GameAction | AppAction;

/** Physical keys (KeyboardEvent.code) for every action. App shortcuts may use "Shift+Code". */
export type Bindings = Record<ActionId, string[]>;

export interface ControlProfile {
  id: string;
  name: string;
  bindings: Bindings;
}

export const GAME_ACTIONS: readonly GameAction[] = [
  ...MOVE_ACTIONS,
  ...ATTACK_ACTIONS,
  ...COMBO_ACTIONS,
  ...SPECIAL_ACTIONS,
];
const GAME_ACTION_SET = new Set<string>(GAME_ACTIONS);
export const isGameAction = (action: ActionId): action is GameAction =>
  GAME_ACTION_SET.has(action);

export const ACTION_NAMES: Record<ActionId, string> = {
  up: "Up",
  down: "Down",
  left: "Left",
  right: "Right",
  "1": "Left Punch (1)",
  "2": "Right Punch (2)",
  "3": "Left Kick (3)",
  "4": "Right Kick (4)",
  "1+2": "1+2",
  "3+4": "3+4",
  "1+3": "1+3",
  "2+4": "2+4",
  "1+4": "1+4",
  "2+3": "2+3",
  "1+2+3": "1+2+3",
  "1+2+4": "1+2+4",
  "1+3+4": "1+3+4",
  "2+3+4": "2+3+4",
  "1+2+3+4": "1+2+3+4",
  heat: "Heat",
  rage: "Rage Art",
  toggleRun: "Start or stop",
  restart: "Restart attempt",
  resetPosition: "Reset position",
  switchSide: "Switch side",
  toggleTiming: "Timing checks",
  replayLast: "Replay last attempt",
  replayPause: "Pause replay",
  prevInput: "Previous input",
  nextInput: "Next input",
  prevFrame: "Previous frame",
  nextFrame: "Next frame",
  replayStart: "Replay start",
  replayEnd: "Replay end",
  toggleMetronome: "Metronome",
  toggleGuide: "Guidance",
  fullscreen: "Fullscreen",
  openSettings: "Open settings",
  exit: "Exit replay or close",
};

const shortcuts: Record<AppAction, string[]> = {
  toggleRun: ["Space"],
  restart: ["KeyR"],
  resetPosition: ["Backspace"],
  switchSide: ["Tab"],
  toggleTiming: ["KeyT"],
  replayLast: ["KeyP"],
  replayPause: ["Space"],
  prevInput: ["ArrowLeft"],
  nextInput: ["ArrowRight"],
  prevFrame: ["Shift+ArrowLeft"],
  nextFrame: ["Shift+ArrowRight"],
  replayStart: ["Home"],
  replayEnd: ["End"],
  toggleMetronome: ["KeyM"],
  toggleGuide: ["KeyG"],
  fullscreen: ["KeyF"],
  openSettings: ["Comma"],
  exit: ["Escape"],
};

const layout = (
  move: [string, string, string, string],
  attacks: [string, string, string, string],
): Bindings => {
  const combos = Object.fromEntries(
    COMBO_ACTIONS.map((id) => [id, [] as string[]]),
  ) as Record<ComboAction, string[]>;
  return {
    up: [move[0]],
    left: [move[1]],
    down: [move[2]],
    right: [move[3]],
    "1": [attacks[0]],
    "2": [attacks[1]],
    "3": [attacks[2]],
    "4": [attacks[3]],
    ...combos,
    heat: [],
    rage: [],
    ...structuredClone(shortcuts),
  };
};

const UIJK: [string, string, string, string] = ["KeyU", "KeyI", "KeyJ", "KeyK"];
const WASD: [string, string, string, string] = ["KeyW", "KeyA", "KeyS", "KeyD"];

export const defaultProfiles = (): ControlProfile[] => [
  { id: "mine", name: "My Tekken 8 layout", bindings: layout(WASD, UIJK) },
  { id: "wasd", name: "WASD", bindings: layout(WASD, UIJK) },
  {
    id: "arrows",
    name: "Arrow keys",
    bindings: layout(
      ["ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight"],
      ["KeyA", "KeyS", "KeyZ", "KeyX"],
    ),
  },
  {
    id: "numpad",
    name: "External keyboard, numpad attacks",
    bindings: layout(WASD, ["Numpad4", "Numpad5", "Numpad1", "Numpad2"]),
  },
  {
    id: "leverless",
    name: "Leverless layout",
    bindings: layout(["Space", "KeyA", "KeyS", "KeyD"], UIJK),
  },
];

export interface BindingConflict {
  code: string;
  action: ActionId;
}

/** Gameplay keys clash with each other. App shortcuts only clash with other shortcuts. */
export const findConflict = (
  bindings: Bindings,
  action: ActionId,
  code: string,
): BindingConflict | null => {
  const isGame = isGameAction(action);
  for (const [other, codes] of Object.entries(bindings) as [
    ActionId,
    string[],
  ][]) {
    if (
      other === action ||
      isGameAction(other) !== isGame ||
      !codes.includes(code)
    )
      continue;
    const isReplayPair =
      [action, other].includes("replayPause") &&
      [action, other].includes("toggleRun");
    if (!isReplayPair) return { code, action: other };
  }
  return null;
};

export type ConflictChoice = "swap" | "replace";

export const assignBinding = (
  bindings: Bindings,
  action: ActionId,
  code: string,
  slot: number,
  choice?: ConflictChoice,
): Bindings => {
  const next = Object.fromEntries(
    Object.entries(bindings).map(([id, codes]) => [id, [...codes]]),
  ) as Bindings;
  const conflict = findConflict(bindings, action, code);
  const previous = next[action][slot];
  if (conflict) {
    const others = next[conflict.action].filter((item) => item !== code);
    next[conflict.action] =
      choice === "swap" && previous ? [...others, previous] : others;
  }
  const codes = next[action].filter(
    (item, index) => item !== code || index === slot,
  );
  codes[Math.min(slot, codes.length)] = code;
  next[action] = codes;
  return next;
};

/** Which attacks or directions an action holds down. */
const PARTS: Record<GameAction, readonly (MoveAction | Attack)[]> =
  Object.fromEntries(
    GAME_ACTIONS.map((action) => {
      if (action === "heat") return [action, []];
      if (action === "rage") return [action, []];
      return [
        action,
        (MOVE_ACTIONS as readonly string[]).includes(action)
          ? [action]
          : action.split("+"),
      ];
    }),
  ) as unknown as Record<GameAction, readonly (MoveAction | Attack)[]>;

export const partsOf = (action: GameAction): readonly (MoveAction | Attack)[] =>
  PARTS[action];

export const toRelative = (part: MoveAction | Attack, side: Side): RelInput => {
  if (part === "left") return side === "p1" ? "back" : "fwd";
  if (part === "right") return side === "p1" ? "fwd" : "back";
  return part;
};

export const toAbsolute = (
  input: RelInput,
  side: Side,
): MoveAction | Attack => {
  if (input === "back") return side === "p1" ? "left" : "right";
  if (input === "fwd") return side === "p1" ? "right" : "left";
  return input;
};

const CODE_LABELS: Record<string, string> = {
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
  Space: "Space",
  ShiftLeft: "L Shift",
  ShiftRight: "R Shift",
  ControlLeft: "L Ctrl",
  ControlRight: "R Ctrl",
  AltLeft: "L Alt",
  AltRight: "R Alt",
  Enter: "Enter",
  NumpadEnter: "Num Enter",
  Backspace: "Backspace",
  Tab: "Tab",
  Escape: "Esc",
  CapsLock: "Caps",
  Comma: ",",
  Period: ".",
  Slash: "/",
  Semicolon: ";",
  Quote: "'",
  BracketLeft: "[",
  BracketRight: "]",
  Backslash: "\\",
  Minus: "-",
  Equal: "=",
  Backquote: "`",
  NumpadAdd: "Num +",
  NumpadSubtract: "Num -",
  NumpadMultiply: "Num *",
  NumpadDivide: "Num /",
  NumpadDecimal: "Num .",
};

/** Names of the buttons on the controller in use, by code. The lab fills this in. */
let padNames: Readonly<Record<string, string>> = {};
export const namePadCodes = (names: Readonly<Record<string, string>>): void => {
  padNames = names;
};

export const codeLabel = (code: string): string => {
  if (!code) return "Not set";
  if (code.startsWith("pad/")) return padNames[code] ?? code.slice(4);
  if (code.startsWith("Shift+")) return `Shift ${codeLabel(code.slice(6))}`;
  if (CODE_LABELS[code]) return CODE_LABELS[code];
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  if (code.startsWith("Numpad")) return `Num ${code.slice(6)}`;
  return code;
};

/** Label of the key that plays an input on this side, falling back to its notation. */
export const keyFor = (
  bindings: Bindings,
  input: RelInput,
  side: Side,
): string => {
  const code = bindings[toAbsolute(input, side)][0];
  return code ? codeLabel(code) : input.toUpperCase();
};
