import type { Mistake, MistakeCode } from "@/types/result";
import {
  DIRECTION_BITS,
  inputsIn,
  isAttack,
  type InputMask,
} from "@/types/input";
import type { ControlTag } from "@/render/lab/overlay";
import type { LabSetup } from "@/controllers/setup";
import { FingerWords } from "@/engine/coaching/fingerCoach";
import type { FingerId } from "@/engine/hands/rig";
import type { NeededFinger } from "./correction";
import { controlOfInput } from "./execution";
import { RIGHT_COLOR, WRONG_COLOR } from "./stageFrame";

export interface MarkedPart {
  control: string;
  finger: FingerId | null;
}
export interface Marked {
  tags: ControlTag[];
  parts: MarkedPart[];
}

const WRONG_WORDS: Record<MistakeCode, string> = {
  wrongStart: "Not this one",
  releasedAnchor: "Let go",
  releasedEarly: "Let go too soon",
  overlap: "Too early",
  extraKey: "Not this one",
  wrongAttack: "Wrong button",
  attackEarly: "Early",
  attackLate: "Late",
  attackHeld: "Still down",
  holdTooShort: "Too short",
  missingDiagonal: "Not yet",
  missingNeutral: "Too early",
  snapTap: "Let go",
  tooSlow: "Too slow",
  timingEarly: "Too short",
  timingLate: "Too long",
  slowMotion: "Too slow",
  wrongAnswer: "Wrong answer",
  noAnswer: "No answer",
  guardLate: "Late",
  noDash: "No dash",
};

/** What went wrong, on the control where it happened. */
export const wrongParts = (mistake: Mistake, setup: LabSetup): Marked => {
  const tags: ControlTag[] = [];
  const parts: MarkedPart[] = [];
  const add = (input: Mistake["input"], text: string): void => {
    const control = input ? controlOfInput(setup, input) : null;
    if (!control || tags.some((tag) => tag.control === control)) return;
    tags.push({ control, text, color: WRONG_COLOR });
    parts.push({ control, finger: setup.fingers[control] ?? null });
  };
  // The finger that should be up already comes first, because it is the one to move.
  if (mistake.code === "overlap")
    for (const input of mistake.expectedRelease) add(input, "Still down");
  const input = mistake.input ?? inputsIn(mistake.segmentMask ?? 0).at(-1);
  add(input, WRONG_WORDS[mistake.code]);
  return { tags, parts };
};

const JOB_WORDS = { press: "Press", release: "Lift", keep: "Keep" } as const;

/** What has to happen instead. A d-pad or lever gets one word for where to go. */
export const neededParts = (
  needed: readonly NeededFinger[],
  setup: LabSetup,
  target: InputMask,
): Marked => {
  const words = new FingerWords(setup);
  const tags: ControlTag[] = [];
  const parts: MarkedPart[] = [];
  for (const { control, finger, input, job } of needed) {
    if (tags.some((tag) => tag.control === control)) continue;
    const isRolled = !isAttack(input) && setup.device.mover === control;
    const isFresh = !needed.some(
      (item) => !isAttack(item.input) && item.job !== "press",
    );
    const text = isRolled
      ? target & DIRECTION_BITS
        ? `${isFresh ? "Press" : "Go to"} ${words.arrow(target)}`
        : setup.device.lever
          ? "Middle"
          : "Let go"
      : JOB_WORDS[job];
    tags.push({ control, text, color: RIGHT_COLOR, job });
    if (job !== "release" || isRolled) parts.push({ control, finger });
  }
  return { tags, parts };
};
