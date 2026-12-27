import {
  computed,
  markRaw,
  ref,
  shallowRef,
  watch,
  type ComputedRef,
} from "vue";
import type { Side } from "@/types/input";
import type { Route, Technique } from "@/types/technique";
import type { DeviceDef } from "@/types/device";
import type { Recording } from "@/engine/replay/recording";
import type { LabMode, LabSettings } from "@/types/lab";
import { deviceById } from "@/controllers/registry";
import { buildSetup, type LabSetup } from "@/controllers/setup";
import {
  buildReference,
  routeForDevice,
  type Execution,
} from "@/engine/execution/execution";
import { LabPlayer, finalFrame } from "@/engine/execution/player";
import { HandPlan } from "@/engine/hands/motionPlan";
import { withCancelWindow } from "@/engine/session/practiceSession";
import { baseRouteId, methodsFor, routesFor } from "@/techniques/library";
import { useSettings } from "@/stores/settings";
import { oncePerBrowser } from "./oncePerBrowser";

/** One technique on one device, ready to be drawn and played. */
export interface Demo {
  device: DeviceDef;
  setup: LabSetup;
  route: Route;
  execution: Execution;
  plan: HandPlan;
  /** Why another method is shown than the one that was picked. */
  swap: "opposites" | "socd" | null;
}

const CHAIN_REPS = 4;
/** Quiet frames before and after, so the hands can be seen at rest. */
const LEAD_FRAMES = 10;
const REST_FRAMES = 14;

/** The lever as tuned by the player. The usual one stays untouched. */
const withLever = (device: DeviceDef, lab: LabSettings): DeviceDef => {
  const { gate, top } = lab.lever;
  if (!device.lever || (gate === "own" && top === "own")) return device;
  return {
    ...device,
    id: `${device.id}/${gate}/${top}`,
    lever: {
      ...device.lever,
      gate: gate === "own" ? device.lever.gate : gate,
      top: top === "own" ? device.lever.top : top,
    },
  };
};

const createLab = () => {
  const settings = useSettings();
  const { state } = settings;
  const lab = state.lab;

  const device = computed(() =>
    withLever(deviceById(lab.deviceId, lab.layouts), lab),
  );

  const setupFor = (item: DeviceDef, side: Side = state.side): LabSetup => {
    const id = item.id.split("/")[0];
    return buildSetup({
      device: item,
      bindings: settings.bindings,
      side,
      socd: state.socd,
      gripId: lab.grips[id],
      actions: lab.actions[id],
      fingers: lab.fingers[id],
    });
  };
  const setup = computed(() => setupFor(device.value));

  /** The controller, buttons and fingers a recording was made with. Older recordings only know their keys. */
  const setupForRecording = (recording: Recording): LabSetup => {
    const own = recording.setup;
    const item = deviceById(
      own?.deviceId ?? lab.keyDeviceId,
      own?.layout ? [own.layout] : lab.layouts,
    );
    return buildSetup({
      device: item,
      bindings: recording.bindings,
      side: recording.side,
      socd: recording.socd,
      gripId: own?.gripId ?? lab.grips[item.id],
      actions: own?.actions,
      fingers: own?.fingers ?? lab.fingers[item.id],
    });
  };

  const routes = computed(() =>
    routesFor(settings.technique, state.character).map((route) =>
      withCancelWindow(route, [state.cancelFrom, state.cancelTo]),
    ),
  );
  const methods = computed(() =>
    methodsFor(settings.technique, state.character),
  );
  const wantedRoute = computed<Route>(() => {
    const id =
      state.routes[settings.technique.id] ?? baseRouteId(methods.value[0].id);
    return (
      routes.value.find((route) => baseRouteId(route.id) === id) ??
      routes.value[0]
    );
  });

  const planOf = (own: LabSetup, execution: Execution): HandPlan =>
    markRaw(
      new HandPlan({
        device: own.device,
        execution,
        controls: own.controls,
        fingers: own.fingers,
        grip: own.grip,
        handSize: lab.hand.size,
        lever: { ...lab.lever },
      }),
    );

  const demoFor = (
    own: LabSetup,
    options: { route?: Route; reps?: number } = {},
  ): Demo => {
    const { route, reason } = routeForDevice(
      routes.value,
      options.route ?? wantedRoute.value,
      own.device,
      own.socd,
    );
    const execution = markRaw(
      buildReference({
        ...own,
        route,
        reps: options.reps ?? (route.loop.length ? CHAIN_REPS : 1),
        lead: LEAD_FRAMES,
        rest: REST_FRAMES,
      }),
    );
    return {
      device: own.device,
      setup: own,
      route,
      execution,
      plan: planOf(own, execution),
      swap: reason,
    };
  };
  const demo: ComputedRef<Demo> = computed(() => demoFor(setup.value));

  const player = shallowRef(new LabPlayer(demo.value.execution));
  /** Bumped while the demo moves, so panels follow it. */
  const pulse = ref(0);
  watch(
    () => demo.value.execution,
    (execution, before) => {
      const next = new LabPlayer(execution);
      // The same technique on another controller goes on from the same frame.
      if (before && before.frames === execution.frames) {
        next.t = player.value.t;
        next.isPlaying = player.value.isPlaying;
      }
      next.rate = lab.rate;
      next.freezeAt = lab.hasFreeze ? finalFrame(execution) : null;
      player.value = next;
      pulse.value++;
    },
  );
  watch(
    () => [lab.rate, lab.hasFreeze],
    () => {
      player.value.rate = lab.rate;
      player.value.freezeAt = lab.hasFreeze
        ? finalFrame(demo.value.execution)
        : null;
      player.value.isFrozen = false;
    },
    { immediate: true },
  );

  const touch = (action: (current: LabPlayer) => void): void => {
    action(player.value);
    pulse.value++;
  };

  const mode = computed<LabMode>({
    get: () => lab.mode,
    set: (next) => (lab.mode = next),
  });
  const technique = computed<Technique>(() => settings.technique);

  const setFinger = (
    deviceId: string,
    control: string,
    finger: string | null,
  ): void => {
    const next = { ...lab.fingers[deviceId] };
    if (finger) next[control] = finger as (typeof next)[string];
    else delete next[control];
    lab.fingers[deviceId] = next;
  };

  return {
    lab,
    device,
    setup,
    setupFor,
    setupForRecording,
    routes,
    methods,
    wantedRoute,
    demo,
    demoFor,
    planOf,
    player,
    pulse,
    touch,
    mode,
    technique,
    setFinger,
  };
};

export type Lab = ReturnType<typeof createLab>;
/** One lab for the whole app, so every view shows the same technique at the same moment. */
export const useLab = oncePerBrowser("The lab", createLab);
