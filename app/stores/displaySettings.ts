/** What the practice page shows, and how it is laid out. Changing any of it never restarts the session. */
export const PRACTICE_VIEWS = [
  "corner",
  "cornerFighter",
  "both",
  "character",
  "hands",
  "analysis",
] as const;
export type PracticeViewId = (typeof PRACTICE_VIEWS)[number];
export const PRACTICE_VIEW_NAMES: Record<PracticeViewId, string> = {
  corner: "Hands in a corner",
  cornerFighter: "Fighter in a corner",
  both: "Fighter and hands",
  character: "Fighter",
  hands: "Hands",
  analysis: "Input analysis",
};
/** Where the view button leads from each view: around the three views with both, or from one alone to the other. */
export const NEXT_VIEWS: Partial<Record<PracticeViewId, PracticeViewId>> = {
  corner: "both",
  both: "cornerFighter",
  cornerFighter: "corner",
  character: "hands",
  hands: "character",
};

export const CORNERS = [
  "topLeft",
  "topRight",
  "bottomLeft",
  "bottomRight",
] as const;
export type Corner = (typeof CORNERS)[number];
export const CORNER_NAMES: Record<Corner, string> = {
  topLeft: "Top left",
  topRight: "Top right",
  bottomLeft: "Bottom left",
  bottomRight: "Bottom right",
};
export const CORNER_SIZES = ["small", "medium", "large"] as const;
export type CornerSize = (typeof CORNER_SIZES)[number];
/** Share of the stage's width for the hands in a corner. */
export const CORNER_SHARES: Record<CornerSize, number> = {
  small: 0.23,
  medium: 0.32,
  large: 0.44,
};

export const REPLAY_VIEWS = ["ghost", "character", "hands", "both"] as const;
export type ReplayViewId = (typeof REPLAY_VIEWS)[number];
export const REPLAY_VIEW_NAMES: Record<ReplayViewId, string> = {
  ghost: "Ghost",
  character: "Fighters",
  hands: "Hands",
  both: "Fighters and hands",
};

export interface DisplaySettings {
  /** The view with hands that comes back when hands are switched on. "character" is stored as hands off. */
  view: Exclude<PracticeViewId, "character">;
  /** Share of the width for the fighter beside the hands. */
  split: number;
  corner: Corner;
  cornerSize: CornerSize;
  replay: ReplayViewId;
  /** Frames before and after a mistake when it is played again. */
  mistakeFrames: number;
}
export const defaultDisplay = (): DisplaySettings => ({
  view: "corner",
  split: 0.6,
  corner: "bottomRight",
  cornerSize: "medium",
  replay: "ghost",
  mistakeFrames: 5,
});

const known = <T>(value: T, list: readonly T[], usual: T): T =>
  list.includes(value) ? value : usual;
export const SPLIT_LEAST = 0.3;
export const SPLIT_MOST = 0.75;
export const cleanDisplay = (saved: DisplaySettings): DisplaySettings => {
  const usual = defaultDisplay();
  return {
    view: known(
      saved.view,
      PRACTICE_VIEWS.filter((id) => id !== "character"),
      usual.view,
    ),
    split: Number.isFinite(saved.split)
      ? Math.min(SPLIT_MOST, Math.max(SPLIT_LEAST, saved.split))
      : usual.split,
    corner: known(saved.corner, CORNERS, usual.corner),
    cornerSize: known(saved.cornerSize, CORNER_SIZES, usual.cornerSize),
    replay: known(saved.replay, REPLAY_VIEWS, usual.replay),
    mistakeFrames: Number.isFinite(saved.mistakeFrames)
      ? Math.round(Math.min(30, Math.max(1, saved.mistakeFrames)))
      : usual.mistakeFrames,
  };
};

/** Guidance on the screen. None of it changes how an attempt is judged. */
export interface GuideSettings {
  hasFrameNumbers: boolean;
  /** Early and late, windows and offsets. */
  hasTimings: boolean;
  /** Which finger comes next, on the drawn hands. */
  hasNextFinger: boolean;
  /** The fighter shows the technique while nobody plays. */
  hasCharacterGuide: boolean;
  /** The correct fighter as a see-through picture, in shadow practice and replays. */
  hasGhost: boolean;
}
export const defaultGuide = (): GuideSettings => ({
  hasFrameNumbers: true,
  hasTimings: true,
  hasNextFinger: true,
  hasCharacterGuide: true,
  hasGhost: true,
});
export const cleanGuide = (saved: GuideSettings): GuideSettings => saved;
