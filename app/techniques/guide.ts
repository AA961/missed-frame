import type { Side } from "@/types/input";
import type { CharacterId, Route, Technique } from "@/types/technique";
import type { Mover } from "@/types/device";
import { makeLabels, type Labels } from "@/composables/useLabels";
import { deviceById } from "@/controllers/registry";
import { buildSetup, controlName, moverOf } from "@/controllers/setup";
import { describeMove } from "@/engine/coaching/explain";
import { canHoldOpposites, routeForDevice } from "@/engine/execution/execution";
import {
  ATTACK_ACTIONS,
  defaultProfiles,
  type Bindings,
} from "@/engine/input/bindings";
import { TECHNIQUES, methodsFor, notesFor } from "./library";

/** Guides are written for the left side with the keys and the controller the trainer starts with. */
const SIDE: Side = "p1";
const PAD_ID = "ps-dual";

export interface GuideStep {
  text: string;
  input: string;
  ideal: number;
  min: number;
  max: number;
  isJust: boolean;
  isLoopStart: boolean;
}
export interface GuideMethod {
  route: Route;
  steps: GuideStep[];
  mistakes: string[];
  tips: string[];
}
export interface Guide {
  notation: Labels;
  keys: Labels;
  methods: GuideMethod[];
  /** The method that one thumb on a controller can do. */
  pad: { name: string; labels: Labels; method: GuideMethod };
  related: Technique[];
}

const keyBindings = (): Bindings => defaultProfiles()[0].bindings;
const padSetup = () =>
  buildSetup({
    device: deviceById(PAD_ID),
    bindings: keyBindings(),
    side: SIDE,
    socd: "neutral",
  });

/** Attack buttons under their printed names. The directions come from the thumb. */
const padBindings = (setup: ReturnType<typeof padSetup>): Bindings => {
  const next = keyBindings();
  for (const action of ATTACK_ACTIONS)
    next[action] = [controlName(setup.controls[action])];
  return next;
};

const writeMethod = (
  technique: Technique,
  route: Route,
  bindings: Bindings,
  labels: Labels,
  mover: Mover | null,
): GuideMethod => {
  let held = 0;
  const steps = [...route.opening, ...route.loop].map(
    (step, index): GuideStep => {
      const text = describeMove(held, step.mask, {
        bindings,
        side: SIDE,
        technique,
        mover,
      });
      held = step.mask;
      return {
        text,
        input: labels.state(step.mask),
        ideal: step.ideal,
        min: step.min,
        max: step.max,
        isJust: step.isJust ?? false,
        isLoopStart: route.loop.length > 0 && index === route.opening.length,
      };
    },
  );
  return { route, steps, ...notesFor(technique, route) };
};

export const relatedTo = (technique: Technique, count = 6): Technique[] => {
  const shares = (item: Technique): boolean =>
    item.id !== technique.id &&
    item.characters.some((id) => technique.characters.includes(id));
  return TECHNIQUES.filter(
    (item) => shares(item) && item.category === technique.category,
  ).slice(0, count);
};

/** Everything a guide page shows, taken from the same definitions the trainer plays. */
export const writeGuide = (
  technique: Technique,
  character: CharacterId = technique.characters[0],
): Guide => {
  const bindings = keyBindings();
  const keys = makeLabels({ bindings, side: SIDE, notation: "keys" });
  const methods = methodsFor(technique, character);
  const setup = padSetup();
  const mover = moverOf(setup.device);
  const onPad = padBindings(setup);
  const labels = makeLabels({
    bindings: onPad,
    side: SIDE,
    notation: "keys",
    mover,
  });
  const usual =
    methods.find(
      (route) =>
        !route.needsNeutralSocd || canHoldOpposites(setup.device, setup.socd),
    ) ?? methods[0];
  const { route } = routeForDevice(methods, usual, setup.device, setup.socd);
  const notation = makeLabels({ bindings, side: SIDE, notation: "tekken" });
  return {
    // In notation a held input is named by its direction as well, not by a key.
    notation: { ...notation, key: notation.input },
    keys,
    methods: methods.map((item) =>
      writeMethod(technique, item, bindings, keys, null),
    ),
    pad: {
      name: setup.device.name,
      labels,
      method: writeMethod(technique, route, onPad, labels, mover),
    },
    related: relatedTo(technique),
  };
};
