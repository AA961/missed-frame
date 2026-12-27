/** Inputs relative to the way the fighter faces. Recognisers only ever see these. */
export const REL_INPUTS = [
  "up",
  "back",
  "down",
  "fwd",
  "1",
  "2",
  "3",
  "4",
] as const;
export type RelInput = (typeof REL_INPUTS)[number];

export const ATTACKS = ["1", "2", "3", "4"] as const;
export type Attack = (typeof ATTACKS)[number];

/** A set of held inputs, packed into one number so states compare with ===. */
export type InputMask = number;

export const BIT: Record<RelInput, number> = {
  up: 1,
  down: 2,
  back: 4,
  fwd: 8,
  "1": 16,
  "2": 32,
  "3": 64,
  "4": 128,
};
export const DIRECTION_BITS = 15;
export const ATTACK_BITS = 240;

export type Dir = "n" | "f" | "b" | "d" | "u" | "df" | "db" | "uf" | "ub";
export type Side = "p1" | "p2";
export type SocdMode = "neutral" | "last" | "first";

/** One press or release, already translated from a physical key. */
export interface RelEvent {
  t: number;
  input: RelInput;
  isDown: boolean;
  code: string;
}

export const maskOf = (inputs: readonly RelInput[]): InputMask =>
  inputs.reduce((mask, input) => mask | BIT[input], 0);
export const inputsIn = (mask: InputMask): RelInput[] =>
  REL_INPUTS.filter((input) => (mask & BIT[input]) !== 0);
export const has = (mask: InputMask, input: RelInput): boolean =>
  (mask & BIT[input]) !== 0;
export const isAttack = (input: RelInput): input is Attack =>
  (ATTACKS as readonly string[]).includes(input);
