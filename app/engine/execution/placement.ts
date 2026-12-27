import { BIT, inputsIn, type InputMask, type RelInput } from "@/types/input";
import type { LabSetup } from "@/controllers/setup";
import { FingerWords } from "@/engine/coaching/fingerCoach";
import type { FingerId } from "@/engine/hands/rig";
import { controlOfInput } from "./execution";

export interface PlacementStep {
  /** What has to be held at the same time. */
  mask: InputMask;
  parts: { input: RelInput; control: string; finger: FingerId | null }[];
  title: string;
  text: string;
}

const PAIRS: readonly (readonly [RelInput, RelInput])[] = [
  ["1", "2"],
  ["3", "4"],
];

/**
 * A walk over every finger of the current plan: first one at a time, then pairs, then both hands.
 * It follows the player's own buttons and fingers, so it changes with them.
 */
export const placementSteps = (setup: LabSetup): PlacementStep[] => {
  const words = new FingerWords(setup);
  const partsOf = (mask: InputMask): PlacementStep["parts"] =>
    inputsIn(mask).flatMap((input) => {
      const control = controlOfInput(setup, input);
      return control
        ? [{ input, control, finger: setup.fingers[control] ?? null }]
        : [];
    });
  const isThere = (mask: InputMask): boolean =>
    partsOf(mask).length === inputsIn(mask).length;
  const steps: PlacementStep[] = [];
  const add = (mask: InputMask, title: string, text: string): void => {
    if (isThere(mask))
      steps.push({
        mask,
        parts: partsOf(mask),
        title: title.charAt(0).toUpperCase() + title.slice(1),
        text,
      });
  };
  for (const input of ["back", "down", "fwd", "up"] as const) {
    const isRolled = words.isRolled(input);
    add(
      BIT[input],
      isRolled
        ? `${words.arrow(BIT[input])} with your ${words.finger(input).replace("your ", "")}`
        : `${words.finger(input, true).replace("your ", "")} on ${words.button(input)}`,
      isRolled
        ? "Go there, feel the edge, and come back to the middle."
        : input === "up"
          ? "Reach for it, press it, and go back to where the finger rested."
          : "Rest the finger there. Press only as far as needed, then let it come up.",
    );
  }
  for (const input of ["1", "2", "3", "4"] as const)
    add(
      BIT[input],
      `${words.finger(input, true).replace("your ", "")} on ${words.button(input)}`,
      "Press from the knuckle and keep the other fingers still.",
    );
  for (const [a, b] of PAIRS) {
    const [first, second] = [partsOf(BIT[a])[0], partsOf(BIT[b])[0]];
    if (first && second && first.finger !== second.finger)
      add(
        BIT[a] | BIT[b],
        `${words.button(a)} and ${words.button(b)} together`,
        "Both fingers go down as one.",
      );
  }
  add(
    BIT.down | BIT.fwd | BIT["2"],
    `${words.arrow(BIT.down | BIT.fwd)} together with ${words.button("2")}`,
    "Both hands arrive in the same moment. This is the end of every electric.",
  );
  return steps;
};
