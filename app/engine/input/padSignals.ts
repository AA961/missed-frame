import type { PadProfile, PadSignal } from "@/types/lab";
import { padCodes, controlName, type LabSetup } from "@/controllers/setup";
import { PAD_CODE } from "@/engine/execution/execution";
import {
  ACTION_NAMES,
  GAME_ACTIONS,
  MOVE_ACTIONS,
  type GameAction,
} from "./bindings";
import { STANDARD_SIGNALS } from "./gamepadReader";

export interface SignalPart {
  /** Key in the profile: a control id, or a direction of a d-pad or lever. */
  key: string;
  action: GameAction;
  isDirection: boolean;
  /** What to ask for, such as "Square, attack 1". */
  name: string;
}

/** Buttons without print are named after what they do. */
const shortOf = (action: GameAction): string =>
  action === "heat" ? "Heat" : action === "rage" ? "Rage" : action;

/** Everything a real controller has to tell this app, in the order the setup asks for it. */
export const signalParts = (setup: LabSetup): SignalPart[] => {
  const codes = padCodes(setup);
  return GAME_ACTIONS.flatMap((action) => {
    const code = codes[action];
    if (!code) return [];
    const isDirection = (MOVE_ACTIONS as readonly string[]).includes(action);
    const control = setup.controls[action];
    return [
      {
        key: code.slice(PAD_CODE.length),
        action,
        isDirection,
        name:
          isDirection || !control || control.label === shortOf(action)
            ? ACTION_NAMES[action]
            : controlName(control),
      },
    ];
  });
};

/** Where the attacks of the standard layout sit by default in Tekken 8. */
const BY_ACTION: Partial<Record<GameAction, string>> = {
  left: "left",
  right: "right",
  up: "up",
  down: "down",
  "1": "west",
  "2": "north",
  "3": "south",
  "4": "east",
  heat: "r1",
  rage: "r2",
};

/** Button numbers for a controller that reports the standard layout. */
export const standardSignals = (setup: LabSetup): Record<string, PadSignal> => {
  const signals: Record<string, PadSignal> = {};
  // Buttons without a job are known as well, so giving them one later needs no new setup.
  for (const { id } of setup.device.controls)
    if (STANDARD_SIGNALS[id]) signals[id] = STANDARD_SIGNALS[id];
  for (const { key, action } of signalParts(setup)) {
    const place = STANDARD_SIGNALS[key] ? key : BY_ACTION[action];
    if (place && STANDARD_SIGNALS[place])
      signals[key] = STANDARD_SIGNALS[place];
  }
  return signals;
};

/** The same physical signals after another picture was chosen for the controller. */
export const moveSignals = (
  signals: Readonly<Record<string, PadSignal>>,
  from: LabSetup,
  to: LabSetup,
): Record<string, PadSignal> => {
  const byAction = new Map(
    signalParts(from).map((part) => [part.action, signals[part.key]]),
  );
  return Object.fromEntries(
    signalParts(to).flatMap((part) =>
      byAction.get(part.action) ? [[part.key, byAction.get(part.action)!]] : [],
    ),
  );
};

export const hasAllDirections = (
  profile: PadProfile,
  setup: LabSetup,
): boolean =>
  signalParts(setup)
    .filter((part) => part.isDirection)
    .every((part) => profile.signals[part.key] !== undefined);
