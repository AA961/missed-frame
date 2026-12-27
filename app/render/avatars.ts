import type { FigureLook } from "./figure";
import { HERO, PARTNER } from "./fighter/outfits";

/** Who is drawn on the stage. It is only a look: technique, timing, distance and scoring never read it. */
export const AVATAR_IDS = ["zaid", "sora", "classic"] as const;
export type AvatarId = (typeof AVATAR_IDS)[number];
/** Zaid and Sora are simple drawings. The classic fighter is a 3D model, and becomes a drawing where 3D is off. */
export const isDrawn = (id: AvatarId): boolean => id !== "classic";

export interface AvatarColors {
  id: string;
  name: string;
  /** Two dots for the picker: cloth and accent. */
  dots: readonly [string, string];
  look: FigureLook;
}

export interface ElectricPalette {
  main: string;
  core: string;
  spark: string;
  /** Only for a perfect electric. */
  perfect: string;
}

export interface Avatar {
  id: AvatarId;
  name: string;
  role: string;
  about: string;
  colors: readonly AvatarColors[];
  electric: ElectricPalette;
}

const CLASSIC_ELECTRIC: ElectricPalette = {
  main: "#8fd4ff",
  core: "#f2fbff",
  spark: "#5fb2ff",
  perfect: "#ffd25e",
};

/** The two fighters of the first KBD trainer. */
const WHITE: FigureLook = {
  skin: ["#e9ae87", "#b97658"],
  top: ["#fff4e6", "#d9bfb0"],
  leg: ["#fff4e6", "#cfb0a4"],
  sash: "#138f8b",
  hair: "#2a0a12",
  hasSpikes: true,
};
const PLUM: FigureLook = {
  skin: ["#b87455", "#874c3c"],
  top: ["#5b1a33", "#3f0f24"],
  leg: ["#2c0a18", "#1f0610"],
  sash: "#e8452f",
  hair: "#170409",
  hasSpikes: false,
};
const bare = (
  { colors }: typeof HERO,
  skinDark: string,
  legDark: string,
): FigureLook => ({
  skin: [colors.skin, skinDark],
  top: [colors.skin, skinDark],
  leg: [colors.trousers, legDark],
  sash: colors.belt,
  hair: colors.hair,
  hasSpikes: true,
});

export const AVATARS: Record<AvatarId, Avatar> = {
  zaid: {
    id: "zaid",
    name: "Zaid",
    role: "White and quick",
    about: "The fighter of the KBD trainer, with spiky hair and a headband.",
    colors: [
      {
        id: "ivory",
        name: "White and teal",
        dots: ["#fff4e6", "#138f8b"],
        look: WHITE,
      },
      {
        id: "indigo",
        name: "Indigo and gold",
        dots: ["#3f4a9c", "#eab13a"],
        look: {
          ...WHITE,
          top: ["#4a55ac", "#2f3778"],
          leg: ["#39428c", "#272d62"],
          sash: "#eab13a",
        },
      },
      {
        id: "night",
        name: "Night and teal",
        dots: ["#2d3a4c", "#2fd0bd"],
        look: {
          ...WHITE,
          top: ["#3b4a60", "#263243"],
          leg: ["#2d3a4c", "#1d2735"],
          sash: "#2fd0bd",
        },
      },
    ],
    electric: {
      main: "#2fe6d4",
      core: "#fffbea",
      spark: "#6fe9ff",
      perfect: "#ffd25e",
    },
  },
  sora: {
    id: "sora",
    name: "Sora",
    role: "Dark and steady",
    about: "The opponent of the KBD trainer, with short hair and a red sash.",
    colors: [
      {
        id: "burgundy",
        name: "Plum and red",
        dots: ["#5b1a33", "#e8452f"],
        look: PLUM,
      },
      {
        id: "jade",
        name: "Jade and gold",
        dots: ["#1f7f70", "#f0b43c"],
        look: {
          ...PLUM,
          top: ["#1f7f70", "#14574d"],
          leg: ["#123f3a", "#0b2b28"],
          sash: "#f0b43c",
        },
      },
      {
        id: "pearl",
        name: "Pearl and plum",
        dots: ["#f1e6ea", "#8d3474"],
        look: {
          ...PLUM,
          top: ["#f1e6ea", "#c9b2bf"],
          leg: ["#e2d2da", "#b79fac"],
          sash: "#8d3474",
        },
      },
    ],
    electric: {
      main: "#ff6f96",
      core: "#fff6e4",
      spark: "#ffc46b",
      perfect: "#ffd25e",
    },
  },
  classic: {
    id: "classic",
    name: "Classic fighter",
    role: "The realistic one",
    about:
      "The 3D model with bare torso and belt. It needs more from the computer.",
    colors: [
      {
        id: "usual",
        name: "As before",
        dots: ["#d9a06c", "#2c313c"],
        look: bare(HERO, "#9c6f52", "#b7b5b0"),
      },
    ],
    electric: CLASSIC_ELECTRIC,
  },
};
/** The classic partner wears dark trousers, so the two can be told apart. */
export const CLASSIC_PARTNER = bare(PARTNER, "#7d5239", "#1d2026");
/** A see-through fighter that shows the correct movement. */
export const GHOST_LOOK: FigureLook = {
  skin: ["#9be8f2", "#5fb9c9"],
  top: ["#7adbe9", "#4aa5b6"],
  leg: ["#6accdc", "#3d97a8"],
  sash: "#e8fcff",
  hair: "#2f8596",
  hasSpikes: true,
};
export const colorsOf = (id: AvatarId, wanted: string): AvatarColors =>
  AVATARS[id].colors.find((item) => item.id === wanted) ??
  AVATARS[id].colors[0];

export const EFFECT_LEVELS = [
  "off",
  "minimal",
  "standard",
  "enhanced",
] as const;
export type EffectLevel = (typeof EFFECT_LEVELS)[number];
export const EFFECT_NAMES: Record<EffectLevel, string> = {
  off: "Off",
  minimal: "Minimal",
  standard: "Standard",
  enhanced: "Enhanced",
};

export interface FighterSettings {
  avatar: AvatarId;
  partner: AvatarId;
  /** Who shows the correct movement: the player's own fighter or a chosen one. */
  reference: AvatarId | "same";
  /** Chosen colours by fighter. */
  colors: Record<AvatarId, string>;
  partnerColors: Record<AvatarId, string>;
  effects: EffectLevel;
  /** No bright flash and slower sparks around an electric. */
  isFlashReduced: boolean;
}
export const defaultFighter = (): FighterSettings => ({
  avatar: "zaid",
  partner: "sora",
  reference: "same",
  colors: { zaid: "ivory", sora: "burgundy", classic: "usual" },
  partnerColors: { zaid: "night", sora: "burgundy", classic: "usual" },
  effects: "minimal",
  isFlashReduced: true,
});

const known = <T>(value: T, list: readonly T[], usual: T): T =>
  list.includes(value) ? value : usual;
/** An edited or older file must never name a fighter that cannot be drawn. */
export const cleanFighter = (saved: FighterSettings): FighterSettings => {
  const usual = defaultFighter();
  return {
    ...saved,
    avatar: known(saved.avatar, AVATAR_IDS, usual.avatar),
    partner: known(saved.partner, AVATAR_IDS, usual.partner),
    reference: known(saved.reference, ["same", ...AVATAR_IDS], "same"),
    effects: known(saved.effects, EFFECT_LEVELS, usual.effects),
    colors: Object.fromEntries(
      AVATAR_IDS.map((id) => [id, colorsOf(id, saved.colors[id]).id]),
    ) as Record<AvatarId, string>,
    partnerColors: Object.fromEntries(
      AVATAR_IDS.map((id) => [id, colorsOf(id, saved.partnerColors[id]).id]),
    ) as Record<AvatarId, string>,
  };
};
