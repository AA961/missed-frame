import { computed, onBeforeUnmount, onMounted, shallowRef, watch } from "vue";
import type { StageFrame } from "@/render/lab/stagePainter";
import { inputsIn, type InputMask, type RelEvent } from "@/types/input";
import {
  buildReference,
  controlOfInput,
  routeForDevice,
} from "@/engine/execution/execution";
import {
  WRONG_COLOR,
  frameAt,
  liveFrame,
  paintParts,
  partsOf,
  type FrameSource,
} from "@/engine/execution/stageFrame";
import { neededParts, type Marked } from "@/engine/execution/tags";
import type { LabSetup } from "@/controllers/setup";
import { FRAME_MS } from "@/engine/timing/constants";
import { LiveHands } from "@/engine/hands/liveHands";
import { useSettings } from "@/stores/settings";
import { useControllers } from "./useControllers";
import { useLab } from "./useLab";
import { useTrainer } from "./useTrainer";

/** What the fingers do to get from one held state to the next, as words on the controls. */
export const marksBetween = (
  setup: LabSetup,
  before: InputMask,
  next: InputMask,
): Marked => {
  const jobs = [
    ["press", next & ~before],
    ["release", before & ~next],
    ["keep", next & before],
  ] as const;
  const list = jobs.flatMap(([job, mask]) =>
    inputsIn(mask).flatMap((input) => {
      const control = controlOfInput(setup, input);
      return control
        ? [{ job, input, control, finger: setup.fingers[control] ?? null }]
        : [];
    }),
  );
  return neededParts(list, setup, next);
};

const GUIDE_RATE = 0.22;
const DEMO_RATE = 0.3;
/** Quick parts of the demo last at least this long, so a short lift of the thumb can be seen. */
const DEMO_STEP_MS = 480;
const WRONG_MS = 900;

export interface DemoStep {
  index: number;
  mask: InputMask;
}
/** Where the drawn hands are while they show how it is done. The keys and the steps on the page follow them. */
export const handsDemo = shallowRef<DemoStep | null>(null);

/** The player's own hands, live, and correct hands that wait for the next step. */
export const useLiveHands = () => {
  const lab = useLab();
  const trainer = useTrainer();
  const controllers = useControllers();
  const { state } = useSettings();

  const setup = controllers.shownSetup;
  const wanted = computed(() => {
    void trainer.version.value;
    return (
      trainer.session.value.runner?.route ??
      trainer.session.value.route ??
      lab.wantedRoute.value
    );
  });
  /** The method as this device can do it. */
  const fit = computed(() =>
    routeForDevice(
      lab.routes.value,
      wanted.value,
      setup.value.device,
      setup.value.socd,
    ),
  );
  const source = computed<FrameSource>(() => {
    const { route } = fit.value;
    const execution = buildReference({
      ...setup.value,
      route,
      reps: route.loop.length ? 4 : 1,
      lead: 6,
      rest: 14,
    });
    return {
      setup: setup.value,
      execution,
      plan: lab.planOf(setup.value, execution),
    };
  });
  const live = shallowRef<LiveHands>();
  watch(
    source,
    (next) =>
      (live.value = new LiveHands(next.setup, next.plan, { ...lab.lab.lever })),
    { immediate: true },
  );

  const onInput = (event: RelEvent): void => live.value?.input(event);
  onMounted(() => trainer.inputListeners.add(onInput));
  onBeforeUnmount(() => {
    trainer.inputListeners.delete(onInput);
    handsDemo.value = null;
  });

  const hasHints = computed(() => {
    void trainer.version.value;
    const { isRunning, areGuidesHidden } = trainer.session.value;
    return isRunning && !areGuidesHidden && state.hasGuide;
  });
  const next = computed<{ before: InputMask; mask: InputMask } | null>(() => {
    void trainer.version.value;
    const { expectedMask, mask } = trainer.session.value;
    return hasHints.value && expectedMask !== null && expectedMask !== mask
      ? { before: mask, mask: expectedMask }
      : null;
  });
  const hints = computed(() =>
    next.value
      ? marksBetween(setup.value, next.value.before, next.value.mask)
      : null,
  );

  const isNextShown = computed(() => state.guide.hasNextFinger);
  const wrongCode = (now: number): string | null => {
    const last = trainer.session.value.history.at(-1);
    return last?.isWrong && now - last.t < WRONG_MS
      ? (controlOfInput(setup.value, last.input) ?? null)
      : null;
  };
  const readMine = (now: number): StageFrame | null => {
    if (!live.value) return null;
    const wrong = wrongCode(now);
    return liveFrame(live.value, now, {
      tags: isNextShown.value ? hints.value?.tags : undefined,
      busy: partsOf(source.value.execution, setup.value).busy,
      paint: wrong
        ? (lit) =>
            paintParts(
              lit,
              [{ control: wrong, finger: setup.value.fingers[wrong] ?? null }],
              WRONG_COLOR,
            )
        : undefined,
    });
  };

  /** The demo says at every step what the hand does there. */
  const demoFrame = (): StageFrame => {
    const { steps } = source.value.execution;
    const position = steps.findLastIndex((item) => item.frame <= clock);
    const step = steps[position];
    const now = step && clock < step.end ? step : null;
    if (handsDemo.value?.index !== now?.index)
      handsDemo.value = now && { index: now.index, mask: now.mask };
    const { tags } = now
      ? marksBetween(setup.value, steps[position - 1]?.mask ?? 0, now.mask)
      : { tags: [] };
    return frameAt(source.value, clock, { tags });
  };

  // The teacher moves slowly to the next step and waits there.
  let clock = 0;
  let last = 0;
  const readGuide = (now: number): StageFrame => {
    const elapsed = Math.min(80, now - last);
    last = now;
    const { execution } = source.value;
    const { steps, loopStart, cycle, frames } = execution;
    const { runner, isRunning } = trainer.session.value;
    const isChain = steps.some((step) => step.rep > 0);
    const end = isChain ? loopStart + cycle * 2 : frames;
    if (!isRunning || !runner || !hasHints.value) {
      const step = steps.findLast((item) => item.frame <= clock);
      const rate =
        step && clock < step.end
          ? Math.min(
              DEMO_RATE,
              ((step.end - step.frame) * FRAME_MS) / DEMO_STEP_MS,
            )
          : DEMO_RATE;
      clock += (elapsed * rate) / FRAME_MS;
      if (clock >= end) clock = isChain ? loopStart + cycle + (clock - end) : 0;
      return demoFrame();
    }
    handsDemo.value = null;
    const index = runner.expectedIndex;
    const target =
      steps.find((step) => step.index === index && step.end > clock) ??
      steps.find((step) => step.index === index);
    if (!target) return frameAt(source.value, clock);
    const goal =
      target.frame + Math.min(0.9, (target.end - target.frame) * 0.9);
    if (goal < clock || goal - clock > cycle + 12)
      clock = Math.max(0, goal - 4);
    // The faster the player, the faster the teacher, so it never falls behind.
    clock = Math.min(
      goal,
      clock +
        Math.max(
          (elapsed * GUIDE_RATE) / FRAME_MS,
          (goal - clock) * Math.min(1, elapsed / 90),
        ),
    );
    const shown = clock;
    if (isChain && clock > loopStart + cycle * 2) clock -= cycle;
    return frameAt(source.value, shown);
  };
  return { setup, source, fit, readMine, readGuide, next, hints, hasHints };
};
