import type { GameAction } from "@/engine/input/bindings";
import type {
  FingerId,
  FingerName,
  HandSide,
  PalmAngles,
} from "@/engine/hands/rig";
import type { Vec3 } from "@/engine/hands/math3";

export const DEVICE_FAMILIES = [
  "keyboard",
  "playstation",
  "xbox",
  "stick",
  "leverless",
  "mixbox",
  "other",
  "custom",
] as const;
export type DeviceFamily = (typeof DEVICE_FAMILIES)[number];

export type ControlKind =
  | "key"
  | "button"
  | "face"
  | "dpad"
  | "stick"
  | "lever"
  | "shoulder"
  | "trigger"
  | "paddle"
  | "touch"
  | "menu";
export type ControlShape = "square" | "round" | "cross" | "bar";

/** One thing a finger can press or push. */
export interface ControlDef {
  id: string;
  kind: ControlKind;
  shape: ControlShape;
  label: string;
  /** Middle of the untouched top surface. */
  at: Vec3;
  /** Which way the surface faces. Pressing goes against it. */
  normal: Vec3;
  w: number;
  d: number;
  /** Visible height of the cap. */
  h: number;
  travel: number;
  /** Turned around the up axis, in degrees. */
  turn?: number;
  /** KeyboardEvent.code, for devices that type. */
  code?: string;
  action?: GameAction;
  /** What a player calls it, when the label is only a symbol. */
  name?: string;
  tint?: string;
  finger?: FingerId;
  /** Shown, but not part of play. */
  isDecor?: boolean;
  group?: string;
}

export interface Slab {
  x: number;
  z: number;
  w: number;
  d: number;
  /** Height of the lower and the upper face. */
  from: number;
  to: number;
  radius: number;
  tone: "case" | "plate" | "dark" | "screen";
  turn?: number;
}

export type PadStyle =
  | "dual"
  | "dualClassic"
  | "offset"
  | "offsetPaddles"
  | "nintendo"
  | "generic"
  | "six"
  | "fight";
export type BodyDef =
  { kind: "slabs"; slabs: Slab[] } | { kind: "pad"; style: PadStyle };

export type LeverTop = "ball" | "bat";
export type GateType = "square" | "octagon" | "circle";

export interface LeverDef {
  top: LeverTop;
  gate: GateType;
  /** Sideways travel of the top at full throw, in centimetres. */
  throw: number;
  /** Height of the middle of the top above the panel. */
  height: number;
  /** Depth of the pivot below the panel. */
  pivot: number;
}

/** How a hand sits when it does not simply rest on a flat surface. */
export interface HandGrip {
  wrist: Vec3;
  angles: PalmAngles;
  /** Joint angles in degrees for fingers that wrap or hang: spread, knuckle, middle. */
  curled?: Partial<
    Record<Exclude<FingerName, "thumb">, [number, number, number]>
  >;
  /** Fixed contact points for fingers that hold something. */
  holds?: Partial<Record<FingerName, { at: Vec3; normal: Vec3 }>>;
  /** Where the thumb is at home. The palm gives a little when the thumb has to go further. */
  thumbHome?: Vec3;
  /** Elbow side, so the forearm leaves the picture naturally. */
  elbow?: Vec3;
  /** Share of the lever movement that the palm follows. */
  follow?: number;
}

export interface GripDef {
  id: string;
  name: string;
  note: string;
  confidence: "verified" | "community" | "approximate";
  hands: Partial<Record<HandSide, HandGrip>>;
  /** Which finger works which control in this grip. */
  fingers: Record<string, FingerId>;
}

/** What a player can really do with a device in this app. */
export type LiveSupport = "keyboard" | "gamepad" | "setup" | "demo";

/** One thumb or one hand that gives every direction. */
export type Mover = "thumb" | "lever";

export interface DeviceDef {
  id: string;
  name: string;
  family: DeviceFamily;
  body: BodyDef;
  controls: ControlDef[];
  /** The control that gives directions, when there is a single one. Otherwise directions are separate buttons. */
  mover: string | null;
  /** Other controls that could do the same job, such as the left stick of a pad. */
  movers?: string[];
  lever?: LeverDef;
  grips: GripDef[];
  live: LiveSupport;
  liveNote: string;
  /** Room the camera should show. */
  view: { target: Vec3; distance: number };
  /** Height a relaxed fingertip rests on, away from any control. */
  deck: number;
  isCustom?: boolean;
}

export type ActionMap = Partial<Record<GameAction, string>>;
export type FingerMap = Record<string, FingerId>;
