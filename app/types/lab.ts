import type {
  ActionMap,
  ControlShape,
  FingerMap,
  GateType,
  LeverTop,
} from "./device";
import type { HandSide } from "@/engine/hands/rig";

export const LAB_MODES = [
  "watch",
  "practise",
  "compare",
  "learn",
  "rhythm",
  "devices",
  "setup",
] as const;
export type LabMode = (typeof LAB_MODES)[number];

/** What fills the big picture. */
export const LAB_VIEWS = [
  "both",
  "controller",
  "gameBoth",
  "gameController",
  "game",
] as const;
export type LabView = (typeof LAB_VIEWS)[number];

export const HAND_STYLES = [
  "mesh",
  "facet",
  "marks",
  "light",
  "tan",
  "brown",
  "dark",
  "mannequin",
  "gloveDark",
  "gloveLight",
  "coded",
  "anatomy",
  "glass",
] as const;
export type HandStyle = (typeof HAND_STYLES)[number];
/** Colours by what a finger does, or one colour for each finger. */
export const HAND_COLORS = ["meaning", "finger"] as const;
export type HandColors = (typeof HAND_COLORS)[number];
/** Which fingers stand out. */
export const EMPHASES = ["active", "all", "next", "wrong"] as const;
export type Emphasis = (typeof EMPHASES)[number];
export type ShownHands = "both" | HandSide | "none";

export interface HandSettings {
  style: HandStyle;
  shown: ShownHands;
  opacity: number;
  palmOpacity: number;
  size: number;
  hasTipsOnly: boolean;
  /** Colour the finger that is working. */
  hasLights: boolean;
  colors: HandColors;
  emphasis: Emphasis;
}

export interface OverlaySettings {
  controls: boolean;
  fingerNames: boolean;
  /** L1 to R5, the anatomical numbers. */
  fingerNumbers: boolean;
  skeleton: boolean;
  outlines: boolean;
  contacts: boolean;
  paths: boolean;
  upcoming: boolean;
  homes: boolean;
}

export const QUALITY_LEVELS = [
  "auto",
  "high",
  "medium",
  "low",
  "flat",
] as const;
export type QualityLevel = (typeof QUALITY_LEVELS)[number];

export interface GraphicsSettings {
  quality: QualityLevel;
  shadows: "auto" | "high" | "low" | "off";
  handDetail: "auto" | "high" | "medium" | "low";
  /** Pictures drawn each second. The logic always runs at 60. */
  fps: 0 | 30 | 60;
  /** 0 jumps at once, 1 glides slowly. */
  cameraSmoothing: number;
}

export interface LeverTuning {
  threshold: number;
  throw: number;
  returnFrames: number;
  tension: number;
  gate: GateType | "own";
  top: LeverTop | "own";
  hasInside: boolean;
}

export interface SavedCamera {
  id: string;
  name: string;
  deviceId: string;
  target: [number, number, number];
  yaw: number;
  pitch: number;
  distance: number;
}

export type PadSignal =
  | { type: "button"; index: number }
  | { type: "axis"; index: number; sign: 1 | -1 }
  | { type: "hat"; index: number; value: number };

/** How one real gamepad maps to a device in the lab. */
export interface PadProfile {
  /** The id string the browser reports. */
  id: string;
  name: string;
  deviceId: string;
  /** Control id, or left, right, up and down for a d-pad or lever. */
  signals: Record<string, PadSignal>;
  /** The left stick gives directions as well. */
  hasStick: boolean;
  deadZone: number;
  threshold: number;
}

/** One part of a controller made in the designer. Positions are centimetres on a flat panel. */
export interface CustomPart {
  id: string;
  type: "button" | "key" | "lever" | "dpad";
  x: number;
  z: number;
  size: number;
  shape: ControlShape;
  label: string;
  color: string;
  action: string;
  code: string;
  finger: string;
  group: number;
  /** Degrees around the middle of the part. */
  turn?: number;
}

export interface CustomLayout {
  id: string;
  name: string;
  parts: CustomPart[];
  /** Warnings the player chose to live with. */
  accepted?: string[];
}

export interface LabSettings {
  mode: LabMode;
  view: LabView;
  deviceId: string;
  /** What sends the keys while playing on the keyboard. A leverless box that types keys can be set here too. */
  keyDeviceId: string;
  compareIds: string[];
  grips: Record<string, string>;
  /** Device id to its own button map. Keyboards use the key bindings instead. */
  actions: Record<string, ActionMap>;
  fingers: Record<string, FingerMap>;
  rate: number;
  hasFreeze: boolean;
  hand: HandSettings;
  overlay: OverlaySettings;
  graphics: GraphicsSettings;
  lever: LeverTuning;
  camera: string;
  isCameraLocked: boolean;
  /** Comes closer to the finger when a replay stops on a mistake. */
  hasMistakeZoom: boolean;
  cameras: SavedCamera[];
  pads: PadProfile[];
  layouts: CustomLayout[];
  /** Highest finished learning phase, by technique and side. */
  phases: Record<string, number>;
  /** Shows the hands beside the stage on the Practice page. */
  hasPracticeHands: boolean;
  /** Shows all controllers to the right of the hands. */
  hasControllerList: boolean;
  /** A controller that is only looked at while playing on something else. Empty for the one in use. */
  shownDeviceId: string;
  bestRhythm: Record<string, number>;
}

export const defaultLab = (): LabSettings => ({
  mode: "watch",
  view: "both",
  deviceId: "keyboard-tkl",
  keyDeviceId: "keyboard-tkl",
  compareIds: [
    "keyboard-tkl",
    "ps-dual",
    "stick-viewlix",
    "leverless-standard",
  ],
  grips: {},
  actions: {},
  fingers: {},
  rate: 0.25,
  hasFreeze: false,
  hand: {
    style: "mesh",
    shown: "both",
    opacity: 1,
    palmOpacity: 1,
    size: 1,
    hasTipsOnly: false,
    hasLights: true,
    colors: "meaning",
    emphasis: "active",
  },
  overlay: {
    controls: true,
    fingerNames: true,
    fingerNumbers: false,
    skeleton: false,
    outlines: false,
    contacts: false,
    paths: false,
    upcoming: true,
    homes: false,
  },
  graphics: {
    quality: "auto",
    shadows: "auto",
    handDetail: "auto",
    fps: 0,
    cameraSmoothing: 0.5,
  },
  lever: {
    threshold: 0.5,
    throw: 1,
    returnFrames: 2.2,
    tension: 0.5,
    gate: "own",
    top: "own",
    hasInside: false,
  },
  camera: "auto",
  isCameraLocked: false,
  hasMistakeZoom: true,
  cameras: [],
  pads: [],
  layouts: [],
  phases: {},
  hasPracticeHands: true,
  hasControllerList: true,
  shownDeviceId: "",
  bestRhythm: {},
});
