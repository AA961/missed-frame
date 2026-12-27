import type { PartName } from "./asset";

export interface Outfit {
  colors: Record<PartName, string>;
  /** 0 is wet, 1 is dull. */
  rough: Partial<Record<PartName, number>>;
}

/** Left is blue and right is red on every fighter, so an attacking limb is never in doubt. */
export const LEFT_COLOR = "#2f9bff";
export const RIGHT_COLOR = "#ff4d3d";

const ROUGH: Outfit["rough"] = {
  skin: 0.52,
  gloveL: 0.46,
  gloveR: 0.46,
  guardL: 0.5,
  guardR: 0.5,
  trousers: 0.86,
  belt: 0.72,
  hair: 0.42,
  eye: 0.15,
  iris: 0.12,
  brow: 0.7,
  lips: 0.45,
  trim: 0.7,
};

export const HERO: Outfit = {
  colors: {
    skin: "#d39a74",
    gloveL: LEFT_COLOR,
    gloveR: RIGHT_COLOR,
    guardL: LEFT_COLOR,
    guardR: RIGHT_COLOR,
    trousers: "#eceae4",
    belt: "#15181d",
    hair: "#17130f",
    eye: "#e9e5df",
    iris: "#3b2417",
    brow: "#17110d",
    lips: "#bd7f63",
    trim: "#c9a24a",
  },
  rough: ROUGH,
};
export const PARTNER: Outfit = {
  colors: {
    skin: "#a9714f",
    gloveL: LEFT_COLOR,
    gloveR: RIGHT_COLOR,
    guardL: LEFT_COLOR,
    guardR: RIGHT_COLOR,
    trousers: "#2a2e36",
    belt: "#8c2b26",
    hair: "#3b2a1c",
    eye: "#e4dfd8",
    iris: "#2b1d14",
    brow: "#241a12",
    lips: "#8f5a43",
    trim: "#7d828c",
  },
  rough: ROUGH,
};
