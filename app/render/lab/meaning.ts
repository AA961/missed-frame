import type { ControlMark } from "./deviceModel";
import type { ControlTag } from "./overlay";
import type { FingerId } from "@/engine/hands/rig";
import { RIGHT_COLOR, WRONG_COLOR } from "@/engine/execution/stageFrame";
import type { HandSettings } from "@/types/lab";

/** What a colour on the hands says. The words on the buttons say the same, so nobody has to know the colours. */
export const MEANING = {
  direction: "#4fe0b0",
  attack: "#ffb340",
  wrong: WRONG_COLOR,
  next: "#5aa8ff",
  idle: "#8fa3bd",
  done: RIGHT_COLOR,
} as const;
export const MEANING_NAMES: Record<keyof typeof MEANING, string> = {
  direction: "Direction",
  attack: "Attack",
  wrong: "Wrong",
  next: "Next",
  idle: "At rest",
  done: "Right",
};

type Marks = ReadonlyMap<string, ControlMark>;
interface Painted {
  marks: Marks;
  lights: Marks;
  tags: readonly ControlTag[];
  busy: ReadonlySet<FingerId>;
  /** Buttons for 1 to 4. Everything else is a direction. */
  attacks: ReadonlySet<string>;
  fingers: Readonly<Record<string, FingerId>>;
}

const FAINT = 0.3;
const NEXT = 0.62;

/**
 * Colours for one picture, from what is really down and what comes next.
 * A finger that should press is shown in the colour for "next", never as if it already had.
 */
export const colourByMeaning = (
  frame: Painted,
  hand: Pick<HandSettings, "colors" | "emphasis">,
): { marks: Marks; lights: Marks } => {
  const isVerdict = (color: string): boolean =>
    color === WRONG_COLOR || color === RIGHT_COLOR;
  const toneOf = (control: string): string =>
    frame.attacks.has(control) ? MEANING.attack : MEANING.direction;
  const marks = new Map<string, ControlMark>();
  const lights = new Map<string, ControlMark>();
  if (hand.emphasis === "all")
    for (const finger of frame.busy)
      lights.set(finger, { color: MEANING.idle, strength: FAINT });
  const isShowing = (color: string): boolean =>
    hand.emphasis === "wrong"
      ? color === WRONG_COLOR
      : hand.emphasis !== "next";
  for (const [control, mark] of frame.marks) {
    // The button itself always lights up. It is what the app has really measured.
    marks.set(
      control,
      hand.colors === "meaning" && !isVerdict(mark.color)
        ? { ...mark, color: toneOf(control) }
        : mark,
    );
  }
  const controlOf = new Map(
    Object.entries(frame.fingers).map(([control, finger]) => [
      finger as string,
      control,
    ]),
  );
  for (const [finger, light] of frame.lights) {
    if (!isShowing(light.color)) continue;
    const control =
      [...frame.marks.keys()].find((id) => frame.fingers[id] === finger) ??
      controlOf.get(finger);
    lights.set(
      finger,
      hand.colors === "meaning" && !isVerdict(light.color) && control
        ? { ...light, color: toneOf(control) }
        : light,
    );
  }
  if (hand.emphasis !== "wrong") {
    for (const tag of frame.tags) {
      const finger = frame.fingers[tag.control];
      if (
        tag.job !== "press" ||
        !finger ||
        (lights.has(finger) && lights.get(finger)!.color !== MEANING.idle)
      )
        continue;
      lights.set(finger, { color: MEANING.next, strength: NEXT });
    }
  }
  return { marks, lights };
};
