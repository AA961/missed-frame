import { CAMERAS } from "@/render/lab/cameras";
import { cleanLayout } from "@/controllers/custom";
import { CUSTOM_PREFIX, DEVICE_IDS } from "@/controllers/registry";
import { isFinger } from "@/engine/hands/rig";
import {
  EMPHASES,
  HAND_COLORS,
  HAND_STYLES,
  LAB_MODES,
  LAB_VIEWS,
  QUALITY_LEVELS,
  defaultLab,
  type LabSettings,
  type PadProfile,
  type PadSignal,
  type SavedCamera,
} from "@/types/lab";

const oneOf = <T>(value: T, list: readonly T[], fallback: T): T =>
  list.includes(value) ? value : fallback;
const inside = (
  value: number,
  low: number,
  high: number,
  fallback: number,
): number =>
  Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : fallback;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const recordsIn = (
  value: Record<string, unknown>,
): Record<string, Record<string, string>> =>
  Object.fromEntries(
    Object.entries(value)
      .filter((entry): entry is [string, Record<string, string>] =>
        isRecord(entry[1]),
      )
      .map(([key, map]) => [
        key,
        Object.fromEntries(
          Object.entries(map).filter(([, item]) => typeof item === "string"),
        ),
      ]),
  );

const isSignal = (value: unknown): value is PadSignal =>
  isRecord(value) &&
  typeof value.index === "number" &&
  (value.type === "button" ||
    (value.type === "axis" && (value.sign === 1 || value.sign === -1)) ||
    (value.type === "hat" && typeof value.value === "number"));
const cleanPad = (pad: Partial<PadProfile>): PadProfile[] => {
  if (!isRecord(pad) || typeof pad.id !== "string") return [];
  return [
    {
      id: pad.id,
      name: typeof pad.name === "string" ? pad.name.slice(0, 40) : "Controller",
      deviceId: typeof pad.deviceId === "string" ? pad.deviceId : "generic-usb",
      hasStick: pad.hasStick === true,
      signals: Object.fromEntries(
        Object.entries(isRecord(pad.signals) ? pad.signals : {}).filter(
          (entry): entry is [string, PadSignal] => isSignal(entry[1]),
        ),
      ),
      deadZone: inside(Number(pad.deadZone), 0.05, 0.6, 0.2),
      threshold: inside(Number(pad.threshold), 0.1, 0.95, 0.5),
    },
  ];
};
const isCamera = (item: SavedCamera): boolean =>
  isRecord(item) &&
  typeof item.id === "string" &&
  typeof item.name === "string" &&
  Array.isArray(item.target) &&
  [...item.target, item.yaw, item.pitch, item.distance].every((value) =>
    Number.isFinite(value),
  );

/** An edited or older settings file must never leave the lab with a picture that cannot be drawn. */
export const cleanLab = (lab: LabSettings): LabSettings => {
  const usual = defaultLab();
  const layouts = lab.layouts.flatMap(
    (item) =>
      cleanLayout(
        item,
        typeof item?.id === "string" && item.id.startsWith(CUSTOM_PREFIX)
          ? item.id
          : `${CUSTOM_PREFIX}${Math.random().toString(36).slice(2, 8)}`,
      ) ?? [],
  );
  const known = [...DEVICE_IDS, ...layouts.map((item) => item.id)];
  const cameras = lab.cameras.filter(isCamera);
  return {
    ...lab,
    layouts,
    cameras,
    mode: oneOf(lab.mode, LAB_MODES, usual.mode),
    view: oneOf(lab.view, LAB_VIEWS, usual.view),
    deviceId: oneOf(lab.deviceId, known, usual.deviceId),
    keyDeviceId: oneOf(lab.keyDeviceId, known, usual.keyDeviceId),
    shownDeviceId: oneOf(lab.shownDeviceId, known, ""),
    compareIds: lab.compareIds.filter((id) => known.includes(id)),
    actions: recordsIn(lab.actions),
    fingers: Object.fromEntries(
      Object.entries(recordsIn(lab.fingers)).map(([id, map]) => [
        id,
        Object.fromEntries(
          Object.entries(map).filter(([, finger]) => isFinger(finger)),
        ),
      ]),
    ) as LabSettings["fingers"],
    rate: inside(lab.rate, 0.01, 1, usual.rate),
    hand: {
      ...lab.hand,
      style: oneOf(lab.hand.style, HAND_STYLES, usual.hand.style),
      shown: oneOf(lab.hand.shown, ["both", "left", "right", "none"], "both"),
      colors: oneOf(lab.hand.colors, HAND_COLORS, "meaning"),
      emphasis: oneOf(lab.hand.emphasis, EMPHASES, "active"),
      opacity: inside(lab.hand.opacity, 0.1, 1, 1),
      palmOpacity: inside(lab.hand.palmOpacity, 0, 1, 1),
      size: inside(lab.hand.size, 0.75, 1.25, 1),
    },
    graphics: {
      quality: oneOf(lab.graphics.quality, QUALITY_LEVELS, "auto"),
      shadows: oneOf(
        lab.graphics.shadows,
        ["auto", "high", "low", "off"],
        "auto",
      ),
      handDetail: oneOf(
        lab.graphics.handDetail,
        ["auto", "high", "medium", "low"],
        "auto",
      ),
      fps: oneOf(lab.graphics.fps, [0, 30, 60], 0),
      cameraSmoothing: inside(lab.graphics.cameraSmoothing, 0, 1, 0.5),
    },
    lever: {
      ...lab.lever,
      threshold: inside(lab.lever.threshold, 0.15, 0.95, 0.5),
      throw: inside(lab.lever.throw, 0.4, 1.6, 1),
      returnFrames: inside(lab.lever.returnFrames, 0.5, 8, 2.2),
      tension: inside(lab.lever.tension, 0, 1, 0.5),
      gate: oneOf(
        lab.lever.gate,
        ["own", "square", "octagon", "circle"],
        "own",
      ),
      top: oneOf(lab.lever.top, ["own", "ball", "bat"], "own"),
    },
    camera: oneOf(
      lab.camera,
      [
        "split",
        ...CAMERAS.map((item) => item.id),
        ...cameras.map((item) => item.id),
      ],
      "auto",
    ),
    pads: lab.pads.flatMap(cleanPad),
  };
};
