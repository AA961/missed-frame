import type { Settings } from "./settings";
import type { ModeId } from "@/techniques/modes";
import type { GuideSettings } from "./displaySettings";

export const PRESET_IDS = [
  "own",
  "learn",
  "guided",
  "rhythm",
  "independent",
  "expert",
] as const;
export type PresetId = (typeof PRESET_IDS)[number];

/** Everything a preset decides. Keys, technique, method, side, fighter and graphics are never part of it. */
export interface TrainingChoice {
  mode: ModeId;
  isTimed: boolean;
  speed: number;
  hasGuide: boolean;
  hasLane: boolean;
  hasInputHistory: boolean;
  hasCoaching: boolean;
  hasInstantReplay: boolean;
  hasMetronome: boolean;
  hasHands: boolean;
  guide: GuideSettings;
}

export interface Preset {
  name: string;
  about: string;
  choice: Partial<Omit<TrainingChoice, "guide">> & {
    guide?: Partial<GuideSettings>;
  };
}

const ALL_GUIDES: GuideSettings = {
  hasFrameNumbers: true,
  hasTimings: true,
  hasNextFinger: true,
  hasCharacterGuide: true,
  hasGhost: true,
};

export const PRESETS: Record<PresetId, Preset> = {
  own: {
    name: "My own settings",
    about: "Exactly what you chose yourself.",
    choice: {},
  },
  learn: {
    name: "Learn",
    about:
      "One input at a time and slow. Shows the finger, the button and how long to hold it.",
    choice: {
      mode: "learn",
      isTimed: false,
      speed: 0.4,
      hasGuide: true,
      hasLane: true,
      hasInputHistory: false,
      hasCoaching: true,
      hasInstantReplay: false,
      hasMetronome: false,
      hasHands: true,
      guide: ALL_GUIDES,
    },
  },
  guided: {
    name: "Guided practice",
    about:
      "You play, the fighter and the hands follow. Shows the next input and explains mistakes.",
    choice: {
      mode: "rhythm",
      isTimed: false,
      speed: 0.8,
      hasGuide: true,
      hasLane: true,
      hasInputHistory: false,
      hasCoaching: true,
      hasInstantReplay: false,
      hasMetronome: false,
      hasHands: true,
      guide: ALL_GUIDES,
    },
  },
  rhythm: {
    name: "Rhythm",
    about:
      "Few numbers and an even flow. The metronome and timing checks stay up to you.",
    choice: {
      mode: "rhythm",
      hasGuide: true,
      hasLane: true,
      hasInputHistory: false,
      hasCoaching: false,
      hasInstantReplay: false,
      guide: { ...ALL_GUIDES, hasFrameNumbers: false, hasNextFinger: false },
    },
  },
  independent: {
    name: "Independent practice",
    about: "Only your fighter. What happened is told after each attempt.",
    choice: {
      mode: "rhythm",
      hasGuide: false,
      hasLane: false,
      hasInputHistory: false,
      hasCoaching: true,
      hasInstantReplay: false,
      hasMetronome: false,
      hasHands: false,
      guide: {
        ...ALL_GUIDES,
        hasNextFinger: false,
        hasCharacterGuide: false,
        hasGhost: false,
      },
    },
  },
  expert: {
    name: "Expert",
    about:
      "Full speed and strict timing with an empty screen. The replay opens right after a mistake.",
    choice: {
      mode: "precision",
      isTimed: true,
      speed: 1,
      hasGuide: false,
      hasLane: false,
      hasInputHistory: false,
      hasCoaching: true,
      hasInstantReplay: true,
      hasMetronome: false,
      hasHands: false,
      guide: {
        ...ALL_GUIDES,
        hasNextFinger: false,
        hasCharacterGuide: false,
        hasGhost: true,
      },
    },
  },
};

/** `kept` holds the player's own choices while a preset is on. */
export interface PresetState {
  id: PresetId;
  kept: TrainingChoice | null;
}

type Part = Pick<
  Settings,
  | "mode"
  | "isTimed"
  | "speed"
  | "hasGuide"
  | "hasLane"
  | "hasInputHistory"
  | "hasCoaching"
  | "hasInstantReplay"
  | "metronome"
  | "lab"
  | "guide"
  | "preset"
>;

const read = (state: Part): TrainingChoice => ({
  mode: state.mode,
  isTimed: state.isTimed,
  speed: state.speed,
  hasGuide: state.hasGuide,
  hasLane: state.hasLane,
  hasInputHistory: state.hasInputHistory,
  hasCoaching: state.hasCoaching,
  hasInstantReplay: state.hasInstantReplay,
  hasMetronome: state.metronome.isOn,
  hasHands: state.lab.hasPracticeHands,
  guide: { ...state.guide },
});

/** `setMode` belongs to the trainer, because a mode can end a running challenge. */
export const applyPreset = (
  state: Part,
  id: PresetId,
  setMode: (mode: ModeId) => void,
): void => {
  if (state.preset.id === "own") state.preset.kept = read(state);
  const choice: Preset["choice"] =
    id === "own" ? (state.preset.kept ?? {}) : PRESETS[id].choice;
  if (choice.mode && choice.mode !== state.mode) setMode(choice.mode);
  const { mode: _mode, hasMetronome, hasHands, guide, ...rest } = choice;
  Object.assign(state, rest);
  if (hasMetronome !== undefined) state.metronome.isOn = hasMetronome;
  if (hasHands !== undefined) state.lab.hasPracticeHands = hasHands;
  Object.assign(state.guide, guide);
  state.preset = { id, kept: id === "own" ? null : state.preset.kept };
};

/** Own choices that were saved with other keys or kinds are dropped rather than trusted. */
export const cleanPreset = (
  saved: PresetState,
  now: Omit<Part, "preset">,
): PresetState => {
  if (!PRESET_IDS.includes(saved.id) || saved.id === "own")
    return { id: "own", kept: null };
  const usual = read({ ...now, preset: { id: "own", kept: null } });
  const kept = saved.kept as Partial<
    Record<keyof TrainingChoice, unknown>
  > | null;
  if (!kept || typeof kept !== "object") return { id: saved.id, kept: usual };
  const fill = <T extends object>(
    base: T,
    from: Partial<Record<keyof T, unknown>>,
  ): T =>
    Object.fromEntries(
      Object.entries(base).map(([key, value]) => [
        key,
        typeof from[key as keyof T] === typeof value
          ? from[key as keyof T]
          : value,
      ]),
    ) as T;
  return {
    id: saved.id,
    kept: {
      ...fill(usual, kept),
      guide: fill(
        usual.guide,
        (kept.guide ?? {}) as Partial<Record<keyof GuideSettings, unknown>>,
      ),
    },
  };
};
