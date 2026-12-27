import type { Side, SocdMode } from "@/types/input";
import type {
  ActionMap,
  ControlDef,
  DeviceDef,
  FingerMap,
  GripDef,
  Mover,
} from "@/types/device";
import {
  ATTACK_ACTIONS,
  COMBO_ACTIONS,
  GAME_ACTIONS,
  MOVE_ACTIONS,
  type Bindings,
  type GameAction,
} from "@/engine/input/bindings";
import { PAD_CODE, type Setup } from "@/engine/execution/execution";
import { assignFingers, type Controls } from "@/engine/hands/fingerAssignment";

export interface SetupInput {
  device: DeviceDef;
  bindings: Bindings;
  side: Side;
  socd: SocdMode;
  gripId?: string;
  /** Changes to the usual button map of this device. */
  actions?: ActionMap;
  /** Changes to the usual fingers. */
  fingers?: FingerMap;
}

/** Everything that decides how a technique is played by hand: device, buttons, fingers and grip. */
export interface LabSetup extends Setup {
  grip: GripDef;
  /** Actions that have no control here, such as numpad attacks on a small keyboard. */
  missing: GameAction[];
}

/** The control for every action. Keyboards follow the key bindings, all others their own map. */
export const controlsFor = (
  device: DeviceDef,
  bindings: Bindings,
  actions: ActionMap = {},
): Controls => {
  const controls: Controls = {};
  for (const action of GAME_ACTIONS) {
    const own =
      device.live === "keyboard"
        ? bindings[action]
            .map((code) => device.controls.find((item) => item.code === code))
            .find((item) => item !== undefined)
        : actions[action] !== undefined
          ? device.controls.find((item) => item.id === actions[action])
          : device.controls.find(
              (item) =>
                item.action === action &&
                !Object.values(actions).includes(item.id),
            );
    if (own) controls[action] = own;
  }
  return controls;
};

const SHORT_ACTION: Partial<Record<GameAction, string>> = {
  heat: "Heat",
  rage: "Rage",
  left: "←",
  right: "→",
  up: "↑",
  down: "↓",
};

/** Arcade buttons carry no print, so they show what they do. */
const withLabels = (device: DeviceDef, controls: Controls): DeviceDef => {
  const names = new Map<string, string>();
  for (const [action, item] of Object.entries(controls) as [
    GameAction,
    ControlDef,
  ][])
    if (!item.label) names.set(item.id, SHORT_ACTION[action] ?? action);
  if (!names.size) return device;
  return {
    ...device,
    controls: device.controls.map((item) =>
      names.has(item.id) ? { ...item, label: names.get(item.id)! } : item,
    ),
  };
};

/** What gives all directions on this device. Null when every direction has a key of its own. */
export const moverOf = (device: DeviceDef): Mover | null =>
  device.mover === null ? null : device.lever ? "lever" : "thumb";

export const gripOf = (device: DeviceDef, gripId?: string): GripDef =>
  device.grips.find((item) => item.id === gripId) ?? device.grips[0];

export const buildSetup = (input: SetupInput): LabSetup => {
  const { device, bindings, side, socd, gripId, actions, fingers } = input;
  const plain = controlsFor(device, bindings, actions);
  const named = withLabels(device, plain);
  const controls =
    named === device
      ? plain
      : (Object.fromEntries(
          Object.entries(plain).map(([action, item]) => [
            action,
            named.controls.find((other) => other.id === item!.id),
          ]),
        ) as Controls);
  const grip = gripOf(named, gripId);
  const map = {
    ...assignFingers({ device: named, gripId: grip.id, controls }),
    ...fingers,
  };
  const needed: GameAction[] = [
    ...(device.mover ? [] : MOVE_ACTIONS),
    ...ATTACK_ACTIONS,
  ];
  return {
    device: named,
    controls,
    fingers: map,
    side,
    socd,
    grip,
    missing: needed.filter((action) => !controls[action]),
  };
};

/** Codes a connected controller sends, for every action it has. */
export const padCodes = (
  setup: Pick<LabSetup, "device" | "controls">,
): Partial<Record<GameAction, string>> => {
  const codes: Partial<Record<GameAction, string>> = {};
  for (const action of GAME_ACTIONS) {
    const item = setup.controls[action];
    if (item) codes[action] = PAD_CODE + item.id;
  }
  if (setup.device.mover)
    for (const action of MOVE_ACTIONS) codes[action] = PAD_CODE + action;
  return codes;
};

/** Key bindings plus the buttons of the connected controller. The controller comes first while it is the one in use. */
export const withPadCodes = (
  bindings: Bindings,
  codes: Partial<Record<GameAction, string>>,
): Bindings => {
  const next = { ...bindings };
  for (const [action, code] of Object.entries(codes) as [GameAction, string][])
    next[action] = [code, ...bindings[action]];
  return next;
};

/** What a player would call a control in a sentence. */
export const controlName = (item: ControlDef | undefined): string =>
  item ? item.label || item.name || item.id : "";

/** Names for `pad/` codes, so hints talk about the buttons that are really in the hands. */
export const padLabels = (
  setup: Pick<LabSetup, "device" | "controls">,
): Record<string, string> => {
  const labels: Record<string, string> = {
    [`${PAD_CODE}left`]: "←",
    [`${PAD_CODE}right`]: "→",
    [`${PAD_CODE}up`]: "↑",
    [`${PAD_CODE}down`]: "↓",
  };
  for (const item of setup.device.controls)
    labels[PAD_CODE + item.id] = controlName(item);
  return labels;
};

export const isComboAction = (action: GameAction): boolean =>
  (COMBO_ACTIONS as readonly string[]).includes(action);
