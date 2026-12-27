/** How much work one picture may cost. Input, timing and scoring never read any of this. */
export const QUALITIES = [
  "auto",
  "performance",
  "medium",
  "high",
  "low",
] as const;
export type Quality = (typeof QUALITIES)[number];
/** "low" and "medium" are the names older settings were saved with. */
export const QUALITY_NAMES: Record<Quality, string> = {
  auto: "Auto",
  performance: "Performance",
  medium: "Balanced",
  high: "Quality",
  low: "Drawing only",
};
export const QUALITY_NOTES: Record<Quality, string> = {
  auto: "Starts with everything on. If pictures come late it leaves out extras step by step, and brings them back when there is room.",
  performance: "Fewer pixels and no extras. For older laptops.",
  medium: "A sharp picture without the costly extras.",
  high: "The sharpest picture with a reflecting floor, whatever it costs.",
  low: "No 3D at all: the classic fighter becomes a drawing too. For computers that cannot draw 3D well.",
};

export const DETAILS = ["auto", "high", "medium", "low"] as const;
export type Detail = (typeof DETAILS)[number];
export const SHADOWS = ["auto", "real", "soft", "off"] as const;
export type Shadows = (typeof SHADOWS)[number];
export const STATS_VIEWS = ["off", "fps", "time", "full"] as const;
export type StatsView = (typeof STATS_VIEWS)[number];

/** Single choices that win over the preset. 0 and "auto" leave it to the preset. */
export interface GraphicsChoices {
  renderScale: number;
  pixelRatio: number;
  scenery: Detail;
  shadows: Shadows;
  /** Draws 30 pictures a second. The simulation always runs at 60. */
  isLowPower: boolean;
  stats: StatsView;
}
export const defaultGraphics = (): GraphicsChoices => ({
  renderScale: 0,
  pixelRatio: 0,
  scenery: "auto",
  shadows: "auto",
  isLowPower: false,
  stats: "off",
});

export interface GraphicsPlan {
  is3d: boolean;
  /** Drawn pixels for one pixel of the page, at most. */
  ratio: number;
  /** Share of that sharpness for the 3D picture. Text and marks on top stay sharp. */
  scale: number;
  shadows: "real" | "soft" | "off";
  hasMirror: boolean;
  hasMood: boolean;
  hasWeather: boolean;
  hasSparks: boolean;
  hasSceneryDetail: boolean;
}

const QUALITY_PLAN: GraphicsPlan = {
  is3d: true,
  ratio: 1.5,
  scale: 1,
  shadows: "real",
  hasMirror: true,
  hasMood: true,
  hasWeather: true,
  hasSparks: true,
  hasSceneryDetail: true,
};
const PLANS: Record<Exclude<Quality, "auto">, GraphicsPlan> = {
  high: QUALITY_PLAN,
  medium: {
    ...QUALITY_PLAN,
    ratio: 1.25,
    shadows: "soft",
    hasMirror: false,
    hasMood: true,
  },
  performance: {
    ...QUALITY_PLAN,
    ratio: 1,
    scale: 0.85,
    shadows: "soft",
    hasMirror: false,
    hasMood: false,
    hasWeather: false,
    hasSparks: false,
    hasSceneryDetail: false,
  },
  low: {
    ...QUALITY_PLAN,
    is3d: false,
    ratio: 1,
    shadows: "off",
    hasMirror: false,
    hasMood: false,
    hasSceneryDetail: false,
  },
};

/** What Auto leaves out, one step after the other: what helps practice least goes first. */
export const AUTO_STEPS: readonly Partial<GraphicsPlan>[] = [
  { hasWeather: false },
  { hasSparks: false },
  { hasMirror: false, shadows: "soft" },
  { ratio: 1.25 },
  { hasMood: false },
  { ratio: 1 },
  { scale: 0.85 },
  { scale: 0.7, hasSceneryDetail: false },
  { is3d: false },
];
/** Only a computer that is far too slow even then gets the flat drawing. */
const HOPELESS_MS = 45;
/** So late that single steps would take too long to help. */
const VERY_SLOW_MS = 60;

/** A tall, very wide or very sharp screen must not multiply the work without limit. */
const MOST_PIXELS = 2_600_000;

export const planGraphics = (
  quality: Quality,
  choices: GraphicsChoices,
  autoStep = 0,
): GraphicsPlan => {
  const base =
    quality === "auto"
      ? AUTO_STEPS.slice(0, autoStep).reduce<GraphicsPlan>(
          (plan, change) => ({ ...plan, ...change }),
          QUALITY_PLAN,
        )
      : PLANS[quality];
  return {
    ...base,
    ratio: choices.pixelRatio || base.ratio,
    scale: choices.renderScale || base.scale,
    shadows:
      base.is3d && choices.shadows !== "auto" ? choices.shadows : base.shadows,
    hasWeather:
      choices.scenery === "auto" ? base.hasWeather : choices.scenery === "high",
    hasSceneryDetail:
      choices.scenery === "auto"
        ? base.hasSceneryDetail
        : choices.scenery !== "low",
  };
};

/** Drawn pixels for one pixel of the page on this screen. */
export const ratioFor = (
  plan: GraphicsPlan,
  width: number,
  height: number,
  screenRatio: number,
): number =>
  Math.min(
    plan.ratio,
    screenRatio,
    Math.sqrt(MOST_PIXELS / Math.max(1, width * height)),
  );

const WINDOW = 90;
/** One slow window can be anything. Two in a row are a trend. */
const SLOW_WINDOWS = 2;
const FIRST_PATIENCE = 8;
const MOST_PATIENCE = 64;

/** Watches how evenly pictures arrive and picks the step for Auto. It goes down soon and up late, so sizes do not jump around. */
export class AutoQuality {
  step = 0;
  private readonly gaps: number[] = [];
  private slow = 0;
  private good = 0;
  /** Good windows it waits for before it tries more again. Doubled when a try fails. */
  private patience = FIRST_PATIENCE;
  private didJustRaise = false;

  reset(): void {
    Object.assign(this, {
      step: 0,
      slow: 0,
      good: 0,
      patience: FIRST_PATIENCE,
      didJustRaise: false,
    });
    this.gaps.length = 0;
  }

  /** `gap` is the time since the last picture. Returns true when the step has changed. */
  note(gap: number, isLowPower = false): boolean {
    // A hidden tab or a dialog is no sign of a slow computer.
    if (gap <= 0 || gap > 400) return false;
    this.gaps.push(gap);
    if (this.gaps.length < WINDOW) return false;
    this.gaps.sort((a, b) => a - b);
    const most = this.gaps[Math.floor(WINDOW * 0.8)];
    this.gaps.length = 0;
    const budget = isLowPower ? 1000 / 30 : 1000 / 60;
    if (most > budget * 1.28) {
      this.good = 0;
      if (++this.slow < SLOW_WINDOWS) return false;
      this.slow = 0;
      const last = AUTO_STEPS.length - (most > HOPELESS_MS ? 0 : 1);
      if (this.step >= last) return false;
      if (this.didJustRaise)
        this.patience = Math.min(MOST_PATIENCE, this.patience * 2);
      this.didJustRaise = false;
      this.step = Math.min(last, this.step + (most > VERY_SLOW_MS ? 4 : 1));
      return true;
    }
    this.slow = 0;
    if (++this.good < this.patience || this.step === 0) return false;
    this.good = 0;
    this.didJustRaise = true;
    this.step--;
    return true;
  }
}
/** One judge for the whole app, because all views share one graphics card. */
export const autoQuality = new AutoQuality();

const known = <T>(value: T, list: readonly T[], usual: T): T =>
  list.includes(value) ? value : usual;
const inside = (value: number, low: number, high: number): number =>
  Number.isFinite(value) && value > 0
    ? Math.min(high, Math.max(low, value))
    : 0;
export const cleanGraphics = (saved: GraphicsChoices): GraphicsChoices => ({
  renderScale: inside(saved.renderScale, 0.5, 1),
  pixelRatio: inside(saved.pixelRatio, 0.75, 2),
  scenery: known(saved.scenery, DETAILS, "auto"),
  shadows: known(saved.shadows, SHADOWS, "auto"),
  isLowPower: saved.isLowPower === true,
  stats: known(saved.stats, STATS_VIEWS, "off"),
});
