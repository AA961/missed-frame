import { ref, shallowRef } from "vue";
import type { AppAction } from "@/engine/input/bindings";

/** True while the lab reads the game keys, so they are not treated as shortcuts. */
export const isLabPlaying = ref(false);
/** What the open lab mode does with a shortcut. Returns true when it used it. */
export const labActions = shallowRef<((action: AppAction) => boolean) | null>(
  null,
);
