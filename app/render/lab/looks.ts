import type {
  GraphicsSettings,
  HandSettings,
  HandStyle,
  QualityLevel,
} from "@/types/lab";
import type { HandSide } from "@/engine/hands/rig";
import type { Palette } from "./deviceModel";
import type { HandLook } from "./handModel";
import type { Quality } from "./scene";

export const HAND_STYLE_NAMES: Record<HandStyle, string> = {
  mesh: "See-through with fine lines",
  facet: "Simple facets",
  marks: "Only working fingers",
  light: "Light skin",
  tan: "Medium skin",
  brown: "Brown skin",
  dark: "Dark skin",
  mannequin: "Mannequin",
  gloveDark: "Dark gloves",
  gloveLight: "Light gloves",
  coded: "A colour for each finger",
  anatomy: "Plain model",
  glass: "Blue, for see-through hands",
};
const STYLES: Record<
  HandStyle,
  Pick<
    HandLook,
    "skin" | "isGlove" | "tint" | "isGlass" | "hasMesh" | "isFacet" | "isMarks"
  >
> = {
  mesh: {
    skin: "#a6bddb",
    isGlove: true,
    isGlass: true,
    hasMesh: true,
    tint: 0,
  },
  facet: { skin: "#aebccd", isGlove: true, isFacet: true, tint: 0 },
  marks: { skin: "#a6bddb", isGlove: true, isMarks: true, tint: 0 },
  light: { skin: "#e8bfa4", isGlove: false, tint: 0 },
  tan: { skin: "#d3a585", isGlove: false, tint: 0 },
  brown: { skin: "#a5714f", isGlove: false, tint: 0 },
  dark: { skin: "#6d4631", isGlove: false, tint: 0 },
  mannequin: { skin: "#cfc8bd", isGlove: true, tint: 0 },
  gloveDark: { skin: "#3a4048", isGlove: true, tint: 0 },
  gloveLight: { skin: "#dfe3e6", isGlove: true, tint: 0 },
  coded: { skin: "#cdb9a8", isGlove: true, tint: 0.85 },
  anatomy: { skin: "#b9c4cc", isGlove: true, tint: 0.18 },
  glass: { skin: "#9dbbe6", isGlove: true, isGlass: true, tint: 0 },
};
export const swatchOf = (style: HandStyle): string => STYLES[style].skin;

export const lookOf = (hand: HandSettings, sleeve: string): HandLook => ({
  ...STYLES[hand.style],
  opacity: hand.opacity,
  palmOpacity: hand.palmOpacity,
  hasTipsOnly: hand.hasTipsOnly,
  sleeve,
});

export const shownHands = (hand: HandSettings): HandSide[] =>
  hand.shown === "both"
    ? ["left", "right"]
    : hand.shown === "none"
      ? []
      : [hand.shown];

type SolidLevel = "high" | "medium" | "low";
const LEVELS: Record<SolidLevel, Quality> = {
  high: {
    handDetail: 2,
    shadowSize: 2048,
    hasReflections: true,
    hasContactShadows: true,
    pixelRatio: 2,
    bodyDetail: 1,
  },
  medium: {
    handDetail: 1,
    shadowSize: 1024,
    hasReflections: true,
    hasContactShadows: true,
    pixelRatio: 1.25,
    bodyDetail: 1,
  },
  low: {
    handDetail: 0,
    shadowSize: 0,
    hasReflections: false,
    hasContactShadows: true,
    pixelRatio: 1,
    bodyDetail: 0.6,
  },
};
export const LEVEL_ORDER: readonly SolidLevel[] = ["high", "medium", "low"];

export const qualityOf = (
  graphics: GraphicsSettings,
  auto: SolidLevel,
): Quality => {
  const level: SolidLevel =
    graphics.quality === "auto" || graphics.quality === "flat"
      ? auto
      : graphics.quality;
  const base = { ...LEVELS[level] };
  if (graphics.shadows !== "auto")
    base.shadowSize =
      graphics.shadows === "high"
        ? 2048
        : graphics.shadows === "low"
          ? 1024
          : 0;
  if (graphics.handDetail !== "auto")
    base.handDetail =
      graphics.handDetail === "high"
        ? 2
        : graphics.handDetail === "medium"
          ? 1
          : 0;
  return base;
};
export const QUALITY_NAMES: Record<QualityLevel, string> = {
  auto: "Automatic",
  high: "High",
  medium: "Medium",
  low: "Low",
  flat: "Flat drawing, no 3D",
};

const toHex = (value: string, fallback: string): string => {
  const text = value.trim();
  return /^#[0-9a-f]{6}$/i.test(text) ? text : fallback;
};
/** Neutral plastics that sit well on every theme. Only the desk follows the place it is drawn in: a theme can give the hands a desk of their own, so they stay easy to see. */
export const readPalette = (
  place: Element = document.documentElement,
): Palette & { line: string; text: string; chip: string } => {
  const css = getComputedStyle(place);
  const read = (name: string, fallback: string): string =>
    toHex(css.getPropertyValue(name), fallback);
  const desk = read("--desk", read("--raised", "#23292f"));
  const text = read("--desk-text", read("--text", "#e8edf0"));
  return {
    background: desk,
    desk,
    case: "#30363d",
    plate: "#3a4149",
    dark: "#15191d",
    cap: "#454d56",
    capUsed: "#66727e",
    legend: "#f2f6f8",
    line: text,
    text,
    chip: read("--desk-chip", read("--surface", "#20262c")),
  };
};
