import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  watch,
} from "vue";
import type { StageFrame } from "@/render/lab/stagePainter";
import { BIT, inputsIn, type InputMask, type RelEvent } from "@/types/input";
import { InputRouter } from "@/engine/input/inputRouter";
import { controlOfInput } from "@/engine/execution/execution";
import { placementSteps } from "@/engine/execution/placement";
import {
  RIGHT_COLOR,
  WRONG_COLOR,
  liveFrame,
  paintParts,
} from "@/engine/execution/stageFrame";
import { FingerWords } from "@/engine/coaching/fingerCoach";
import { LiveHands } from "@/engine/hands/liveHands";
import { useSettings } from "@/stores/settings";
import { useControllers } from "./useControllers";
import { keySink } from "./useKeyboard";
import { useLab } from "./useLab";

const DEMO_MS = { wait: 900, hold: 900 };
const DONE_MS = 380;

/** Leads through the finger plan one press at a time and answers every press. */
export const usePlacement = () => {
  const lab = useLab();
  const controllers = useControllers();
  const settings = useSettings();
  const { setup } = lab;

  const steps = computed(() => placementSteps(setup.value));
  const index = ref(0);
  const isDone = computed(() => index.value >= steps.value.length);
  const step = computed(() => steps.value[index.value] ?? null);
  const wrong = ref<string | null>(null);
  const isRight = ref(false);

  /** Whether the shown device really sends something here. Otherwise the hands only demonstrate. */
  const isLive = computed(() => {
    const id = setup.value.device.id;
    if (
      setup.value.device.live === "keyboard" ||
      controllers.keySetup.value.device.id === id
    )
      return true;
    return (
      controllers.activePad.value !== null &&
      controllers.padSetup.value?.device.id.split("/")[0] === id.split("/")[0]
    );
  });

  const hands = shallowRef<LiveHands>();
  let router = new InputRouter(settings.bindings, settings.state.side);
  let held: InputMask = 0;
  let mustRelease = false;
  watch(
    [setup, () => controllers.source.value],
    () => {
      hands.value = new LiveHands(setup.value, lab.demoFor(setup.value).plan, {
        ...lab.lab.lever,
      });
      router = new InputRouter(
        controllers.bindingsWith(settings.bindings),
        settings.state.side,
      );
      held = 0;
      wrong.value = null;
    },
    { immediate: true },
  );
  watch(
    () => setup.value.device.id,
    () => (index.value = 0),
  );

  const go = (next: number): void => {
    index.value = Math.max(0, Math.min(steps.value.length, next));
    isRight.value = false;
    wrong.value = null;
    mustRelease = held !== 0;
  };
  const apply = (events: RelEvent[]): void => {
    const words = new FingerWords(setup.value);
    for (const event of events) {
      hands.value?.input(event);
      held = event.isDown ? held | BIT[event.input] : held & ~BIT[event.input];
      if (
        event.isDown &&
        step.value &&
        !mustRelease &&
        (step.value.mask & BIT[event.input]) === 0
      )
        wrong.value = `That was ${words.isRolled(event.input) ? words.arrow(BIT[event.input]) : words.button(event.input)}. Look for the marked one.`;
    }
    if (!events.length) return;
    if (mustRelease) {
      mustRelease = held !== 0;
      return;
    }
    if (!step.value || held !== step.value.mask) return;
    wrong.value = null;
    isRight.value = true;
    const reached = index.value;
    window.setTimeout(
      () => index.value === reached && isRight.value && go(reached + 1),
      DONE_MS,
    );
  };
  const sink = {
    down: (code: string, t: number): void => apply(router.keyDown(code, t)),
    up: (code: string, t: number): void => apply(router.keyUp(code, t)),
    isWanted: (code: string): boolean => router.isGameKey(code),
  };
  watch(isLive, (live) => {
    if (live) keySink.value = sink;
    else if (keySink.value === sink) keySink.value = null;
  });
  onMounted(() => {
    if (isLive.value) keySink.value = sink;
  });
  onBeforeUnmount(() => {
    if (keySink.value === sink) keySink.value = null;
  });

  // Without a real device the hands show each step in a loop.
  let since = 0;
  let shownMask: InputMask = 0;
  const demonstrate = (now: number): void => {
    const wanted = step.value?.mask ?? 0;
    since ||= now;
    const isDown = (now - since) % (DEMO_MS.wait + DEMO_MS.hold) > DEMO_MS.wait;
    const mask = isDown ? wanted : 0;
    if (mask === shownMask) return;
    for (const input of inputsIn(mask ^ shownMask))
      hands.value?.input({
        t: now,
        input,
        isDown: (mask & BIT[input]) !== 0,
        code: `show/${input}`,
      });
    shownMask = mask;
  };
  watch([index, isLive, hands], () => {
    since = 0;
    shownMask = 0;
    if (!isLive.value) hands.value?.clear();
  });

  const read = (now: number): StageFrame | null => {
    if (!hands.value) return null;
    if (!isLive.value) demonstrate(now);
    const parts = step.value?.parts ?? [];
    const others = inputsIn(held)
      .filter((input) => step.value && (step.value.mask & BIT[input]) === 0)
      .flatMap((input) => {
        const control = controlOfInput(setup.value, input);
        return control
          ? [{ control, finger: setup.value.fingers[control] ?? null }]
          : [];
      });
    return liveFrame(hands.value, now, {
      tags: step.value
        ? parts
            .filter(
              (part, place) =>
                parts.findIndex((other) => other.control === part.control) ===
                place,
            )
            .map((part) => ({
              control: part.control,
              text: isRight.value ? "Good" : "Here",
              color: RIGHT_COLOR,
            }))
        : [],
      paint: (lit) => {
        if (isRight.value) paintParts(lit, parts, RIGHT_COLOR);
        paintParts(lit, others, WRONG_COLOR);
      },
    });
  };
  return { steps, index, step, isDone, isRight, isLive, wrong, go, read };
};
