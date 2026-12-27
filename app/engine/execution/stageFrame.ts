import type { ControlMark } from "@/render/lab/deviceModel";
import type { ControlTag } from "@/render/lab/overlay";
import type { StageFrame } from "@/render/lab/stagePainter";
import type { HandPlan, LabPose } from "@/engine/hands/motionPlan";
import { FINGER_COLORS } from "@/engine/hands/fingerAssignment";
import { nameOf, type FingerId } from "@/engine/hands/rig";
import type { LiveHands } from "@/engine/hands/liveHands";
import type { LabSetup } from "@/controllers/setup";
import type { Execution } from "./execution";

export const WRONG_COLOR = "#ff5d5d";
export const RIGHT_COLOR = "#58d68d";

const sets = new WeakMap<
  Execution,
  { used: Set<string>; busy: Set<FingerId> }
>();
/** Controls and fingers that take part in an execution. */
export const partsOf = (
  execution: Execution,
  setup: LabSetup,
): { used: Set<string>; busy: Set<FingerId> } => {
  const known = sets.get(execution);
  if (known) return known;
  const used = new Set(execution.presses.map((press) => press.control));
  const busy = new Set(
    execution.presses.flatMap((press) => (press.finger ? [press.finger] : [])),
  );
  const { mover } = setup.device;
  if (mover && execution.path.length) {
    used.add(mover);
    if (!setup.device.lever) busy.add(setup.fingers[mover] ?? "left-thumb");
  }
  // The other keys of the same layout stay visible, so the hand has a place in the picture.
  for (const item of Object.values(setup.controls)) if (item) used.add(item.id);
  const parts = { used, busy };
  sets.set(execution, parts);
  return parts;
};

const attackSets = new WeakMap<LabSetup, Set<string>>();
const attacksOf = (setup: LabSetup): Set<string> => {
  const known = attackSets.get(setup);
  if (known) return known;
  const made = new Set(
    (["1", "2", "3", "4"] as const).flatMap((input) =>
      setup.controls[input] ? [setup.controls[input].id] : [],
    ),
  );
  attackSets.set(setup, made);
  return made;
};

export interface Lit {
  marks: Map<string, ControlMark>;
  lights: Map<string, ControlMark>;
}

/** Colours from the pose itself, so light and movement can never disagree. */
export const litBy = (
  pose: LabPose,
  plan: HandPlan,
  fingers: Readonly<Record<string, FingerId>>,
): Lit => {
  const marks: Lit["marks"] = new Map();
  const lights: Lit["lights"] = new Map();
  const light = (control: string, strength: number): void => {
    const finger = fingers[control];
    const color = finger ? FINGER_COLORS[nameOf(finger)] : "#9fb4c4";
    marks.set(control, { color, strength });
    if (finger) lights.set(finger, { color, strength });
  };
  for (const [control, depth] of Object.entries(pose.depth))
    if (depth > 0.02) light(control, depth >= 0.499 ? 1 : depth * 0.8);
  if (plan.mover) {
    const size = Math.min(1, Math.hypot(...pose.lean));
    if (size > 0.05) {
      light(plan.mover.id, size >= 0.5 ? 1 : size * 0.8);
      if (plan.mover.kind === "lever") marks.delete(plan.mover.id);
    }
  }
  return { marks, lights };
};

/** Shows one control and its finger in a colour that says right or wrong. */
export const paintParts = (
  lit: Lit,
  parts: readonly { control: string; finger: FingerId | null }[],
  color: string,
): void => {
  for (const { control, finger } of parts) {
    lit.marks.set(control, { color, strength: 1 });
    if (finger) lit.lights.set(finger, { color, strength: 1 });
  }
};

/** A picture of hands that follow real presses. */
export const liveFrame = (
  hands: LiveHands,
  now: number,
  extra: {
    tags?: readonly ControlTag[];
    paint?: (lit: Lit) => void;
    busy?: ReadonlySet<FingerId>;
  } = {},
): StageFrame => {
  const pose = hands.poseAt(now);
  const { setup, current } = hands;
  const lit = litBy(pose, current, setup.fingers);
  extra.paint?.(lit);
  const used = new Set(
    Object.values(setup.controls).flatMap((item) => (item ? [item.id] : [])),
  );
  if (setup.device.mover) used.add(setup.device.mover);
  const busy =
    extra.busy ??
    new Set(
      [...used].flatMap((id) => (setup.fingers[id] ? [setup.fingers[id]] : [])),
    );
  // The clock only has to change while something moves, so a hand at rest is not drawn again and again.
  return {
    t: hands.version,
    device: setup.device,
    plan: current,
    pose,
    used,
    busy,
    ...lit,
    tags: extra.tags ?? [],
    attacks: attacksOf(setup),
    fingers: setup.fingers,
  };
};

export interface FrameSource {
  setup: LabSetup;
  execution: Execution;
  plan: HandPlan;
}

export const frameAt = (
  { setup, execution, plan }: FrameSource,
  t: number,
  extra: { tags?: readonly ControlTag[]; paint?: (lit: Lit) => void } = {},
): StageFrame => {
  const pose = plan.poseAt(t);
  const lit = litBy(pose, plan, setup.fingers);
  extra.paint?.(lit);
  return {
    t,
    device: setup.device,
    plan,
    pose,
    ...partsOf(execution, setup),
    ...lit,
    tags: extra.tags ?? [],
    attacks: attacksOf(setup),
    fingers: setup.fingers,
  };
};
