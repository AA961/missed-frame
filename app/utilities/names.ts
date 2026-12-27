import type { LayoutId, NotationId, ThemeId } from "@/stores/settings";
import type { Confidence } from "@/types/technique";

export const NOTATION_NAMES: Record<NotationId, string> = {
  keys: "My keys",
  tekken: "Tekken notation",
  arrows: "Arrows",
  both: "Notation and keys",
  numpad: "Numpad notation",
};
export const LAYOUT_NAMES: Record<LayoutId, string> = {
  advanced: "All controls",
  focus: "Focus",
};
export const THEME_NAMES: Record<ThemeId, string> = {
  dojo: "Dojo at dusk",
  graphite: "Graphite and cyan",
  midnight: "Midnight blue",
  crimson: "Dark crimson",
  gold: "Black and gold",
  mono: "Minimal mono",
};
export const CONFIDENCE_NAMES: Record<Confidence, string> = {
  verified: "Verified",
  community: "Community tested",
  target: "Training target",
  approximate: "Approximate",
};
