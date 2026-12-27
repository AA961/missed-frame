export const MODES = [
  "learn",
  "rhythm",
  "precision",
  "free",
  "follow",
  "shadow",
  "challenge",
  "reaction",
  "endurance",
  "custom",
] as const;
export type ModeId = (typeof MODES)[number];

export interface ModeInfo {
  name: string;
  summary: string;
  /** Timing checks this mode starts with. Null keeps the player's choice. */
  defaultTiming: boolean | null;
}

export const MODE_INFO: Record<ModeId, ModeInfo> = {
  learn: {
    name: "Step by step",
    summary: "One key at a time. It waits for you.",
    defaultTiming: false,
  },
  rhythm: {
    name: "Rhythm",
    summary: "Right order at your own pace. Pauses are fine.",
    defaultTiming: false,
  },
  precision: {
    name: "Precision",
    summary: "Every frame is judged.",
    defaultTiming: true,
  },
  free: {
    name: "Free practice",
    summary: "Move as you like. It names what came out.",
    defaultTiming: null,
  },
  follow: {
    name: "Follow the demo",
    summary: "Play along with the ghost and match its timing.",
    defaultTiming: false,
  },
  shadow: {
    name: "Shadow",
    summary: "Watch once, then repeat from memory.",
    defaultTiming: null,
  },
  challenge: {
    name: "Challenge",
    summary: "Beat a goal.",
    defaultTiming: null,
  },
  reaction: {
    name: "Reaction",
    summary: "A random move is called. Do it fast.",
    defaultTiming: false,
  },
  endurance: {
    name: "Endurance",
    summary: "Hold your form against the clock.",
    defaultTiming: null,
  },
  custom: {
    name: "Session",
    summary: "Your plan, block by block.",
    defaultTiming: null,
  },
};

export interface ModeStatus {
  label: string;
  value: string;
  /** 0 to 1, or null when there is no goal. */
  progress: number | null;
  note?: string;
}
