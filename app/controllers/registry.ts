import {
  DEVICE_FAMILIES,
  type DeviceDef,
  type DeviceFamily,
} from "@/types/device";
import type { CustomLayout } from "@/types/lab";
import { makeCustom } from "./custom";
import { makeTouch } from "./touch";
import { PADS, makePadById } from "./gamepads";
import {
  LEVERLESS,
  MIXBOXES,
  makeLeverlessById,
  makeMixboxById,
} from "./leverless";
import { STICKS, makeStickById } from "./sticks";
import { KEYBOARD_SIZES, makeKeyboard } from "./keyboard";

const cache = new Map<string, DeviceDef>();
const makers = new Map<string, () => DeviceDef>([
  ...KEYBOARD_SIZES.map((size): [string, () => DeviceDef] => [
    `keyboard-${size}`,
    () => makeKeyboard(size),
  ]),
  ...PADS.map(({ id }): [string, () => DeviceDef] => [
    id,
    () => makePadById(id),
  ]),
  ...STICKS.map(({ id }): [string, () => DeviceDef] => [
    id,
    () => makeStickById(id),
  ]),
  ...LEVERLESS.map(({ id }): [string, () => DeviceDef] => [
    id,
    () => makeLeverlessById(id),
  ]),
  ...MIXBOXES.map(({ id }): [string, () => DeviceDef] => [
    id,
    () => makeMixboxById(id),
  ]),
  ["touch", makeTouch],
]);

export const DEFAULT_DEVICE = "keyboard-tkl";
export const CUSTOM_PREFIX = "custom-";
export const DEVICE_IDS: readonly string[] = [...makers.keys()];

/** A device by id. Layouts from the designer come from the settings, so they are passed in. */
export const deviceById = (
  id: string,
  layouts: readonly CustomLayout[] = [],
): DeviceDef => {
  if (id.startsWith(CUSTOM_PREFIX)) {
    const layout = layouts.find((item) => item.id === id);
    if (layout) return makeCustom(layout);
  }
  const known = cache.get(id);
  if (known) return known;
  const make = makers.get(id);
  if (!make) return deviceById(DEFAULT_DEVICE);
  const made = make();
  cache.set(id, made);
  return made;
};

export const FAMILY_NAMES: Record<DeviceFamily, string> = {
  keyboard: "Keyboards",
  playstation: "PlayStation style",
  xbox: "Xbox style",
  stick: "Arcade sticks",
  leverless: "Leverless",
  mixbox: "Mixbox",
  other: "Other",
  custom: "Made by you",
};

export interface DeviceGroup {
  family: DeviceFamily;
  name: string;
  items: { id: string; name: string }[];
}
export const deviceGroups = (
  layouts: readonly CustomLayout[] = [],
): DeviceGroup[] => {
  const all = [
    ...DEVICE_IDS.map((id) => deviceById(id)),
    ...layouts.map((layout) => makeCustom(layout)),
  ];
  return DEVICE_FAMILIES.map((family) => ({
    family,
    name: FAMILY_NAMES[family],
    items: all
      .filter((item) => item.family === family)
      .map(({ id, name }) => ({ id, name })),
  })).filter((group) => group.items.length > 0);
};
