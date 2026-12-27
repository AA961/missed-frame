import type { PadProfile, PadSignal } from "@/types/lab";
import { PAD_CODE } from "@/engine/execution/execution";

export const PAD_DIRECTIONS = ["left", "right", "up", "down"] as const;
export type PadDirection = (typeof PAD_DIRECTIONS)[number];

/** The parts of the browser's Gamepad that are used here. */
export interface PadState {
  index: number;
  id: string;
  mapping: string;
  connected: boolean;
  timestamp: number;
  axes: readonly number[];
  buttons: readonly { pressed: boolean; value: number }[];
}

const button = (index: number): PadSignal => ({ type: "button", index });
/** Button numbers of the standard layout. Only pads that report "standard" keep to it. */
export const STANDARD_SIGNALS: Record<string, PadSignal> = {
  south: button(0),
  east: button(1),
  west: button(2),
  north: button(3),
  l1: button(4),
  r1: button(5),
  l2: button(6),
  r2: button(7),
  l3: button(10),
  r3: button(11),
  up: button(12),
  down: button(13),
  left: button(14),
  right: button(15),
};

/** A first guess. Everything can be changed in the setup. */
export const guessProfile = (
  pad: Pick<PadState, "id" | "mapping">,
): PadProfile => {
  const id = pad.id.toLowerCase();
  const isSony = /054c|sony|dualsense|dualshock|wireless controller/.test(id);
  const isNintendo = /057e|nintendo|pro controller|joy-con/.test(id);
  const isXbox = /045e|xbox|xinput/.test(id);
  const isStandard = pad.mapping === "standard";
  return {
    id: pad.id,
    name: shortName(pad.id),
    deviceId: isSony
      ? "ps-dual"
      : isNintendo
        ? "nintendo"
        : isXbox
          ? "xb-standard"
          : "generic-usb",
    signals: isStandard ? { ...STANDARD_SIGNALS } : {},
    hasStick: isStandard,
    deadZone: 0.2,
    threshold: 0.5,
  };
};

/** Browsers add vendor numbers to the name. */
export const shortName = (id: string): string =>
  id
    .replace(/\s*\([^)]*(?:standard gamepad|vendor|product)[^)]*\)?.*$/i, "")
    .replace(/^[0-9a-f]{4}-[0-9a-f]{4}-/i, "")
    .trim() || "Controller";

const HAT_STEPS = 8;
/** Some pads send the whole d-pad as one axis with eight positions, clockwise from up. */
export const hatStep = (value: number): number | null =>
  value < -1.05 || value > 1.05 ? null : Math.round((value + 1) * 3.5);
const HYSTERESIS = 0.08;

export const readSignal = (
  pad: PadState,
  signal: PadSignal,
  profile: Pick<PadProfile, "deadZone" | "threshold">,
  wasOn: boolean,
): boolean => {
  if (signal.type === "button") {
    const item = pad.buttons[signal.index];
    if (!item) return false;
    // Digital buttons jump from 0 to 1. Triggers count from the same threshold as a stick.
    return item.value > 0 && item.value < 1
      ? item.value >= profile.threshold - (wasOn ? HYSTERESIS : 0)
      : item.pressed || item.value >= 1;
  }
  const value = pad.axes[signal.index] ?? 0;
  if (signal.type === "hat") {
    const step = hatStep(value);
    if (step === null) return false;
    const gap = Math.abs(step - signal.value);
    return Math.min(gap, HAT_STEPS - gap) <= 1;
  }
  const pushed = value * signal.sign;
  // Inside the dead zone nothing counts, whatever the threshold says.
  return (
    pushed > profile.deadZone &&
    pushed >=
      Math.max(profile.deadZone, profile.threshold) - (wasOn ? HYSTERESIS : 0)
  );
};

export interface PadEvents {
  onChange: (code: string, isDown: boolean, t: number) => void;
}

const STICK: Record<PadDirection, PadSignal> = {
  left: { type: "axis", index: 0, sign: -1 },
  right: { type: "axis", index: 0, sign: 1 },
  up: { type: "axis", index: 1, sign: -1 },
  down: { type: "axis", index: 1, sign: 1 },
};
const RECENT_MS = 60;

/** Turns snapshots of one controller into presses and releases. It never invents a press and never loses a release. */
export class GamepadReader {
  readonly held = new Set<string>();
  private profile: PadProfile;
  private readonly events: PadEvents;
  private readonly stuck = new Set<string>();
  private isFirst = true;

  constructor(profile: PadProfile, events: PadEvents) {
    this.profile = profile;
    this.events = events;
  }

  setProfile(profile: PadProfile): void {
    this.profile = profile;
  }

  read(pad: PadState, now: number): void {
    // The browser says when the controller last changed. A stamp that makes no sense is ignored.
    const t =
      pad.timestamp > now - RECENT_MS && pad.timestamp <= now
        ? pad.timestamp
        : now;
    const { profile } = this;
    for (const [name, signal] of Object.entries(profile.signals)) {
      const code = PAD_CODE + name;
      const stick = profile.hasStick ? STICK[name as PadDirection] : undefined;
      const wasOn = this.held.has(code);
      const isOn =
        readSignal(pad, signal, profile, wasOn) ||
        (stick !== undefined && readSignal(pad, stick, profile, wasOn));
      // A button that was already down when the controller appeared counts from its next press.
      if (this.isFirst && isOn) this.stuck.add(code);
      if (!isOn) this.stuck.delete(code);
      if (this.stuck.has(code) || isOn === wasOn) continue;
      if (isOn) this.held.add(code);
      else this.held.delete(code);
      this.events.onChange(code, isOn, t);
    }
    this.isFirst = false;
  }

  /** Lets go of everything, for a lost connection or a changed profile. */
  releaseAll(t: number): void {
    for (const code of [...this.held]) {
      this.held.delete(code);
      this.events.onChange(code, false, t);
    }
    this.isFirst = true;
    this.stuck.clear();
  }
}

/** The first signal that moved since the rest state, for the setup. */
export const findSignal = (rest: PadState, pad: PadState): PadSignal | null => {
  const index = pad.buttons.findIndex(
    (item, place) =>
      (item.pressed || item.value > 0.6) &&
      !(
        rest.buttons[place]?.pressed || (rest.buttons[place]?.value ?? 0) > 0.6
      ),
  );
  if (index >= 0) return { type: "button", index };
  const axis = pad.axes.findIndex(
    (value, place) => Math.abs(value - (rest.axes[place] ?? 0)) > 0.6,
  );
  if (axis < 0) return null;
  // A hat axis rests outside the normal range.
  if (Math.abs(rest.axes[axis] ?? 0) > 1.05) {
    const step = hatStep(pad.axes[axis]);
    return step === null ? null : { type: "hat", index: axis, value: step };
  }
  return {
    type: "axis",
    index: axis,
    sign: pad.axes[axis] > (rest.axes[axis] ?? 0) ? 1 : -1,
  };
};

export const signalName = (signal: PadSignal | undefined): string => {
  if (!signal) return "Not set";
  if (signal.type === "button") return `Button ${signal.index}`;
  return signal.type === "hat"
    ? `Hat ${signal.index}, step ${signal.value}`
    : `Axis ${signal.index} ${signal.sign > 0 ? "+" : "−"}`;
};
