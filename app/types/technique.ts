import type { Attack, InputMask } from "./input";

export const CHARACTERS = [
  "kazuya",
  "reina",
  "devilJin",
  "jin",
  "heihachi",
  "generic",
] as const;
export type CharacterId = (typeof CHARACTERS)[number];

export const CATEGORIES = [
  "basics",
  "side",
  "motions",
  "backdash",
  "mishima",
  "electric",
  "advanced",
  "defence",
  "fingers",
  "custom",
] as const;
export type CategoryId = (typeof CATEGORIES)[number];

/** How sure we are about a number or a rule. Shown to the player as is. */
export type Confidence = "verified" | "community" | "target" | "approximate";

export interface Step {
  /** Every input that must be held during this step. */
  mask: InputMask;
  /** Ideal length in frames at 100% speed. */
  ideal: number;
  min: number;
  max: number;
  /** Past this many frames the motion no longer counts when timing is on. */
  limit?: number;
  /** The step only counts once it has been held this long. */
  minHold?: number;
  isOptional?: boolean;
  /** All presses that start this step must share one frame. */
  isJust?: boolean;
}

export interface Route {
  id: string;
  name: string;
  /** Source text in the notation understood by `parseSequence`. */
  text: string;
  opening: Step[];
  loop: Step[];
  confidence: Confidence;
  note?: string;
  /** Advice for this way of doing it. Without it the advice of the technique applies. */
  mistakes?: string[];
  tips?: string[];
  characters?: readonly CharacterId[];
  /** An input that has to stay held for the whole chain. */
  anchor?: "back";
  /** Needs left + right to resolve to neutral. */
  needsNeutralSocd?: boolean;
}

export type ElectricGoal = "electric" | "wgf" | "perfect" | "cdMove";

export interface ElectricRule {
  goal: ElectricGoal;
  button: Attack;
  /** Startup of the attack alone, before the motion is added. */
  startup: number;
  moveName: string;
  electricName: string;
}

export type ScenarioKind =
  "dashBlock" | "throwBreak" | "lowParry" | "punish" | "whiffPunish";

export interface Technique {
  id: string;
  name: string;
  abbr: string;
  category: CategoryId;
  difficulty: 1 | 2 | 3 | 4 | 5;
  characters: readonly CharacterId[];
  purpose: string;
  routes: Route[];
  electric?: ElectricRule;
  scenario?: ScenarioKind;
  mistakes: string[];
  tips: string[];
  confidence: Confidence;
  sources: string[];
  isCustom?: boolean;
}
