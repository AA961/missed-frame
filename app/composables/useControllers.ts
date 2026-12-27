import { computed, reactive, ref, shallowRef, watch } from "vue";
import type { PadProfile } from "@/types/lab";
import type { RecordedSetup } from "@/engine/replay/recording";
import type { Bindings } from "@/engine/input/bindings";
import { namePadCodes } from "@/engine/input/bindings";
import {
  GamepadReader,
  guessProfile,
  shortName,
  type PadState,
} from "@/engine/input/gamepadReader";
import {
  hasAllDirections,
  moveSignals,
  standardSignals,
} from "@/engine/input/padSignals";
import { deviceById } from "@/controllers/registry";
import {
  padCodes,
  padLabels,
  withPadCodes,
  type LabSetup,
} from "@/controllers/setup";
import { useSettings } from "@/stores/settings";
import { askBetweenDrawings } from "./useFrame";
import { useLab } from "./useLab";
import { oncePerBrowser } from "./oncePerBrowser";

const POLL_MS = 4;

export interface ConnectedPad {
  index: number;
  id: string;
  name: string;
  mapping: string;
  isReady: boolean;
}

export interface ControllerHandlers {
  press: (code: string, t: number) => void;
  release: (code: string, t: number) => void;
  /** Whether keys are down right now. */
  isBusy: () => boolean;
  /** The controller is gone while something was going on. */
  lost: (name: string) => void;
  found: (name: string, isReady: boolean) => void;
}

/** Real controllers and the one device that is in the player's hands right now. */
const createControllers = () => {
  const { state } = useSettings();
  const lab = useLab();
  const pads = ref<ConnectedPad[]>([]);
  const activeIndex = ref<number | null>(null);
  /** Where the last press came from. */
  const source = ref<"keyboard" | "gamepad">("keyboard");
  /** The raw picture of the active controller, for the setup page. */
  const snapshot = shallowRef<PadState | null>(null);
  /** The setup wizard reads the controller itself, so nothing is played meanwhile. */
  const isSettingUp = ref(false);
  /** Some pages are not allowed to read controllers, for example inside another site. */
  const readPads = (): (Gamepad | null)[] => {
    try {
      return [...navigator.getGamepads()];
    } catch {
      return [];
    }
  };
  const isSupported = ((): boolean => {
    try {
      return (
        typeof navigator !== "undefined" &&
        typeof navigator.getGamepads === "function" &&
        Array.isArray([...navigator.getGamepads()])
      );
    } catch {
      return false;
    }
  })();
  const readers = new Map<number, GamepadReader>();
  let handlers: ControllerHandlers | null = null;
  let timer: ReturnType<typeof setInterval> | undefined;
  let lastSnapshot = 0;

  const guesses = reactive<Record<string, PadProfile>>({});
  const profileOf = (id: string): PadProfile | null =>
    state.lab.pads.find((item) => item.id === id) ?? guesses[id] ?? null;
  const setupOf = (profile: PadProfile): LabSetup =>
    lab.setupFor(deviceById(profile.deviceId, state.lab.layouts));
  const isReady = (profile: PadProfile | null): boolean =>
    profile !== null && hasAllDirections(profile, setupOf(profile));

  const activePad = computed(
    () => pads.value.find((item) => item.index === activeIndex.value) ?? null,
  );
  const profile = computed(() =>
    activePad.value ? profileOf(activePad.value.id) : null,
  );
  const padSetup = computed<LabSetup | null>(() =>
    profile.value ? setupOf(profile.value) : null,
  );
  const keySetup = computed(() =>
    lab.setupFor(deviceById(state.lab.keyDeviceId, state.lab.layouts)),
  );
  /** Device, buttons and fingers that are really in use. */
  const playSetup = computed<LabSetup>(() =>
    source.value === "gamepad" && padSetup.value
      ? padSetup.value
      : keySetup.value,
  );
  /** Set when the player looks at a controller that is not plugged in. Only the picture changes, never the inputs. */
  const isOnlyShown = computed(
    () =>
      state.lab.shownDeviceId !== "" &&
      state.lab.shownDeviceId !== playSetup.value.device.id,
  );
  /** The device under the drawn hands. */
  const shownSetup = computed<LabSetup>(() =>
    isOnlyShown.value
      ? lab.setupFor(deviceById(state.lab.shownDeviceId, state.lab.layouts))
      : playSetup.value,
  );
  const codes = computed(() =>
    padSetup.value ? padCodes(padSetup.value) : null,
  );
  watch(padSetup, (setup) => setup && namePadCodes(padLabels(setup)), {
    immediate: true,
  });

  /** Bindings for a session: the player's keys, plus the connected controller. */
  const bindingsWith = (bindings: Bindings): Bindings => {
    if (!codes.value) return bindings;
    if (source.value === "gamepad") return withPadCodes(bindings, codes.value);
    const next = { ...bindings };
    for (const [action, code] of Object.entries(codes.value))
      next[action as keyof Bindings] = [
        ...bindings[action as keyof Bindings],
        code,
      ];
    return next;
  };

  /** Kept with every recording, so a replay shows the same device and fingers later. */
  const recordedSetup = (): RecordedSetup => {
    const { device, grip, controls, fingers } = playSetup.value;
    const id = device.id.split("/")[0];
    const layout = state.lab.layouts.find((item) => item.id === id);
    return {
      deviceId: id,
      gripId: grip.id,
      source: source.value,
      ...(layout
        ? { layout: JSON.parse(JSON.stringify(layout)) as typeof layout }
        : {}),
      actions: Object.fromEntries(
        Object.entries(controls).map(([action, item]) => [action, item!.id]),
      ),
      fingers: Object.fromEntries(
        Object.values(controls).flatMap((item) =>
          item && fingers[item.id] ? [[item.id, fingers[item.id]]] : [],
        ),
      ),
    };
  };

  const change = (
    index: number,
    code: string,
    isDown: boolean,
    t: number,
  ): void => {
    if (isSettingUp.value) return;
    if (isDown) {
      activeIndex.value = index;
      source.value = "gamepad";
      handlers?.press(code, t);
    } else handlers?.release(code, t);
  };
  const usedKeyboard = (): void => {
    source.value = "keyboard";
  };
  /** Chosen from the list, before anything is pressed on it. */
  const useSource = (
    next: "keyboard" | "gamepad",
    index = activeIndex.value,
  ): void => {
    state.lab.shownDeviceId = "";
    if (next === "gamepad" && index !== null && readers.has(index)) {
      if (index !== activeIndex.value) snapshot.value = null;
      activeIndex.value = index;
      source.value = "gamepad";
    } else source.value = "keyboard";
  };

  const poll = (): void => {
    const now = performance.now();
    const found = readPads();
    for (const pad of found) {
      if (!pad?.connected) continue;
      if (!readers.has(pad.index)) connect(pad);
      readers.get(pad.index)?.read(pad, now);
      if (pad.index === activeIndex.value && now - lastSnapshot > 30) {
        lastSnapshot = now;
        snapshot.value = {
          index: pad.index,
          id: pad.id,
          mapping: pad.mapping,
          connected: true,
          timestamp: pad.timestamp,
          axes: [...pad.axes],
          buttons: pad.buttons.map(({ pressed, value }) => ({
            pressed,
            value,
          })),
        };
      }
    }
    for (const index of [...readers.keys()])
      if (!found[index]?.connected) disconnect(index);
  };

  function connect(pad: Pick<PadState, "index" | "id" | "mapping">): void {
    if (readers.has(pad.index)) return;
    if (!guesses[pad.id]) {
      const guess = guessProfile(pad);
      if (pad.mapping === "standard")
        guess.signals = standardSignals(setupOf(guess));
      guesses[pad.id] = guess;
    }
    const own = profileOf(pad.id)!;
    readers.set(
      pad.index,
      new GamepadReader(own, {
        onChange: (code, isDown, t) => change(pad.index, code, isDown, t),
      }),
    );
    const name = own.name || shortName(pad.id);
    pads.value = [
      ...pads.value.filter((item) => item.index !== pad.index),
      {
        index: pad.index,
        id: pad.id,
        name,
        mapping: pad.mapping,
        isReady: isReady(own),
      },
    ];
    activeIndex.value ??= pad.index;
    // A controller that just arrived is what the player wants to see, unless keys are down right now.
    if (isReady(own) && !handlers?.isBusy()) useSource("gamepad", pad.index);
    handlers?.found(name, isReady(own));
    timer ??= setInterval(poll, POLL_MS);
    askBetweenDrawings(poll);
  }

  function disconnect(index: number): void {
    const reader = readers.get(index);
    if (!reader) return;
    const pad = pads.value.find((item) => item.index === index);
    const wasInUse = source.value === "gamepad" && activeIndex.value === index;
    // Everything that was down is let go first, so nothing can stay stuck.
    reader.releaseAll(performance.now());
    readers.delete(index);
    pads.value = pads.value.filter((item) => item.index !== index);
    if (activeIndex.value === index) {
      activeIndex.value = pads.value[0]?.index ?? null;
      snapshot.value = null;
      if (wasInUse) source.value = "keyboard";
    }
    if (!readers.size) {
      clearInterval(timer);
      timer = undefined;
      askBetweenDrawings(null);
    }
    if (wasInUse) handlers?.lost(pad?.name ?? "Controller");
  }

  /**
   * Switches to any controller from the list. A keyboard or a connected controller is really played on.
   * Everything else is only shown, and the hands on it follow the presses that do arrive.
   */
  const pickDevice = (id: string): void => {
    const device = deviceById(id, state.lab.layouts);
    if (device.live === "keyboard") {
      state.lab.keyDeviceId = device.id;
      useSource("keyboard");
    } else if (activePad.value && device.id !== "touch") {
      setPadDevice(device.id);
      useSource("gamepad");
    } else state.lab.shownDeviceId = device.id;
  };

  /** Another picture for the controller in use. Its buttons keep their jobs. */
  const setPadDevice = (deviceId: string): void => {
    if (!profile.value) return;
    const next = lab.setupFor(deviceById(deviceId, state.lab.layouts));
    const { id, mapping } = activePad.value!;
    const signals =
      mapping === "standard" && !state.lab.pads.some((item) => item.id === id)
        ? standardSignals(next)
        : moveSignals(profile.value.signals, setupOf(profile.value), next);
    saveProfile({ ...profile.value, deviceId, signals });
  };

  const saveProfile = (next: PadProfile): void => {
    const plain = JSON.parse(JSON.stringify(next)) as PadProfile;
    state.lab.pads = [
      ...state.lab.pads.filter((item) => item.id !== plain.id),
      plain,
    ];
  };
  watch(
    () => state.lab.pads,
    () => {
      for (const pad of pads.value) {
        const own = profileOf(pad.id);
        const reader = readers.get(pad.index);
        if (!own || !reader) continue;
        reader.releaseAll(performance.now());
        reader.setProfile(own);
        Object.assign(pad, { name: own.name, isReady: isReady(own) });
      }
    },
    { deep: true },
  );

  const start = (next: ControllerHandlers): (() => void) => {
    handlers = next;
    if (!isSupported) return () => undefined;
    const onConnect = (event: GamepadEvent): void => connect(event.gamepad);
    const onDisconnect = (event: GamepadEvent): void =>
      disconnect(event.gamepad.index);
    window.addEventListener("gamepadconnected", onConnect);
    window.addEventListener("gamepaddisconnected", onDisconnect);
    for (const pad of readPads()) if (pad?.connected) connect(pad);
    return () => {
      window.removeEventListener("gamepadconnected", onConnect);
      window.removeEventListener("gamepaddisconnected", onDisconnect);
      clearInterval(timer);
      timer = undefined;
      askBetweenDrawings(null);
    };
  };
  const releaseAll = (): void =>
    readers.forEach((reader) => reader.releaseAll(performance.now()));

  return {
    pads,
    activePad,
    activeIndex,
    profile,
    padSetup,
    keySetup,
    playSetup,
    shownSetup,
    isOnlyShown,
    source,
    snapshot,
    isSettingUp,
    isSupported,
    bindingsWith,
    recordedSetup,
    usedKeyboard,
    useSource,
    pickDevice,
    setPadDevice,
    saveProfile,
    profileOf,
    start,
    releaseAll,
    codes,
  };
};

export type Controllers = ReturnType<typeof createControllers>;
export const useControllers = oncePerBrowser(
  "Controller input",
  createControllers,
);
