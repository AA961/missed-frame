import type { Technique } from "@/types/technique";

export type PhaseKind = "read" | "watch" | "play" | "review" | "test";
export interface Phase {
  id: number;
  name: string;
  text: string;
  kind: PhaseKind;
  /** Clean rounds that finish it. Phases without a number finish when you move on. */
  goal?: number;
  isStreak?: boolean;
  /** Speed of the demonstration. */
  rate?: number;
  dwellMs?: number;
  setup?: {
    mode: "learn" | "rhythm" | "precision";
    isTimed: boolean;
    speed: number;
    hasGuide: boolean;
    isSpeedingUp?: boolean;
  };
}

export const PHASES: readonly Phase[] = [
  {
    id: 1,
    name: "Understand",
    text: "What it is for, and which finger does what.",
    kind: "read",
    rate: 0.1,
  },
  {
    id: 2,
    name: "Watch",
    text: "The real speed. Just look, do not count.",
    kind: "watch",
    rate: 1,
  },
  {
    id: 3,
    name: "Observe",
    text: "Slow motion with a short rest at every change.",
    kind: "watch",
    rate: 0.05,
    dwellMs: 900,
  },
  {
    id: 4,
    name: "Follow",
    text: "One step at a time. It waits for your finger.",
    kind: "play",
    goal: 3,
    setup: { mode: "learn", isTimed: false, speed: 0.4, hasGuide: true },
  },
  {
    id: 5,
    name: "Develop rhythm",
    text: "Again and again at your own pace. Only the order counts.",
    kind: "play",
    goal: 10,
    setup: { mode: "rhythm", isTimed: false, speed: 0.5, hasGuide: true },
  },
  {
    id: 6,
    name: "Build speed",
    text: "The beat gets faster every time you are steady.",
    kind: "play",
    goal: 15,
    setup: {
      mode: "rhythm",
      isTimed: false,
      speed: 0.6,
      hasGuide: true,
      isSpeedingUp: true,
    },
  },
  {
    id: 7,
    name: "Precision",
    text: "Now every frame is judged, at full speed.",
    kind: "play",
    goal: 5,
    setup: { mode: "precision", isTimed: true, speed: 1, hasGuide: true },
  },
  {
    id: 8,
    name: "On your own",
    text: "No hands to copy and no hints. Do it from memory.",
    kind: "play",
    goal: 5,
    isStreak: true,
    setup: { mode: "rhythm", isTimed: false, speed: 1, hasGuide: false },
  },
  {
    id: 9,
    name: "Review",
    text: "Your hands next to the correct ones, and what to work on.",
    kind: "review",
  },
  {
    id: 10,
    name: "Mastery",
    text: "Both sides, full speed, and out of movement.",
    kind: "test",
    goal: 5,
    setup: { mode: "precision", isTimed: true, speed: 1, hasGuide: true },
  },
];

/** The same technique out of other movement, for the last phase. */
const CONDITIONS: Record<string, readonly string[]> = {
  wgf: ["waveElectric", "sidestepElectric", "backdashElectric"],
  ewgf: ["waveElectric", "sidestepElectric", "backdashElectric"],
  pewgf: ["waveElectric", "sidestepElectric", "backdashElectric"],
  kbd: ["backdashSidestep", "backdashBlock"],
  backdash: ["backdashSidestep", "backdashBlock"],
  crouchDash: ["wavedash", "cdSidestep"],
  wavedash: ["waveGuard", "cdSidestep"],
  hellsweep: ["waveHellsweep"],
  thunderGodFist: ["waveMid"],
  forwardDash: ["dashBlock", "run"],
  sidestepUp: ["sidestepBlock", "sidestepCancel"],
  sidestepDown: ["sidestepBlock", "sidestepCancel"],
};
export const conditionsOf = (
  technique: Technique,
  available: readonly Technique[],
): Technique[] =>
  (CONDITIONS[technique.id] ?? []).flatMap((id) =>
    available.filter((item) => item.id === id),
  );

/** Parts of an electric that can be trained on their own, in learning order. */
export const ELECTRIC_EXERCISES: readonly { id: string; name: string }[] = [
  { id: "crouchDash", name: "Movement hand only" },
  { id: "punchDrill", name: "Attack hand only" },
  { id: "syncDrill", name: "Final input only" },
  { id: "ewgf", name: "Full electric" },
  { id: "pewgf", name: "Perfect electric" },
  { id: "doubleElectric", name: "Repeated electrics" },
  { id: "waveElectric", name: "After a wavedash" },
  { id: "sidestepElectric", name: "After a sidestep" },
  { id: "backdashElectric", name: "After a backdash" },
];
