import { watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { deviceById } from "@/controllers/registry";
import type { LoanKey } from "@/stores/loans";
import { useSettings } from "@/stores/settings";
import { MODE_INFO } from "@/techniques/modes";
import {
  isEmptyLink,
  LINK_KEYS,
  readLink,
  type LinkKey,
  type TrainingLink,
} from "@/utilities/deepLink";
import { useTrainer } from "./useTrainer";
import { useTrainingShell } from "./useTrainingShell";

/** Which borrowed choice belongs to which part of the address. */
const LOANS_OF: Record<LinkKey, readonly LoanKey[]> = {
  technique: ["techniqueId"],
  character: ["character"],
  side: ["side"],
  method: ["method"],
  mode: ["mode"],
  timing: ["isTimed"],
  speed: ["speed"],
  device: ["deviceId", "keyDeviceId", "shownDeviceId"],
};

/**
 * Sets the trainer up the way the address asks for. The player's saved choices are kept:
 * what a link brings along only counts for this visit, until the player changes it.
 */
export const useDeepLink = (): void => {
  const shell = useTrainingShell();
  const route = useRoute();
  const router = useRouter();
  const { path } = route;

  const apply = (link: TrainingLink): void => {
    const settings = useSettings();
    const { state } = settings;
    const trainer = useTrainer();
    settings.borrow(() => {
      if (link.character) state.character = link.character;
      const isTimed =
        link.isTimed ??
        (link.mode
          ? (MODE_INFO[link.mode].defaultTiming ?? undefined)
          : undefined);
      trainer.loadTechnique(link.technique?.id ?? state.techniqueId, {
        mode: link.mode,
        isTimed,
        speed: link.speed,
        side: link.side,
        routeId: link.routeId,
        shouldStay: true,
      });
      if (link.deviceId) showDevice(link.deviceId);
    });
  };
  const showDevice = (id: string): void => {
    const { state } = useSettings();
    state.lab.deviceId = id;
    // Another keyboard is really played on. Every other controller is only shown, so nothing about a real one changes.
    const isKeyboard = deviceById(id).live === "keyboard";
    if (isKeyboard) state.lab.keyDeviceId = id;
    state.lab.shownDeviceId = isKeyboard ? "" : id;
  };

  /** The address after this file shortened it. It asks for nothing new. */
  let shortened = "";
  watch(
    () => [shell.isReady, route.fullPath] as const,
    ([isReady, fullPath]) => {
      if (!isReady || route.path !== path || fullPath === shortened) return;
      shortened = "";
      const link = readLink(route.query, useSettings().state.character);
      if (!isEmptyLink(link)) apply(link);
    },
    { immediate: true },
  );

  // The address stops asking for what the player has changed since, so a reload keeps their choice.
  watch(
    () => (shell.isReady ? useSettings().borrowed : null),
    (now, before) => {
      if (!now || !before || route.path !== path) return;
      const isGone = (key: LinkKey): boolean =>
        LOANS_OF[key].some((loan) => before.has(loan) && !now.has(loan));
      const gone = LINK_KEYS.filter((key) => key in route.query && isGone(key));
      if (!gone.length) return;
      const next = {
        path,
        query: Object.fromEntries(
          Object.entries(route.query).filter(
            ([key]) => !gone.some((item) => item === key),
          ),
        ),
      };
      shortened = router.resolve(next).fullPath;
      void router.replace(next);
    },
  );
};
