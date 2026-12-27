export const QUALITY_CHOICES = ["auto", "quality", "performance"] as const;
export type QualityChoice = (typeof QUALITY_CHOICES)[number];
export const QUALITY_NAMES: Record<QualityChoice, string> = {
  auto: "Auto",
  quality: "Quality",
  performance: "Performance",
};

/** Steps of automatic quality. It starts on the first and moves one step at a time, the last is the simplest. */
export const AUTO_STEPS = 4;

const TARGET_MS = 1000 / 60;
/** A picture this late counts as over budget. */
const LATE_MS = TARGET_MS * 1.35;
const LOWER_AFTER_MS = 2000;
const RAISE_AFTER_MS = 9000;
const LONGEST_RAISE_MS = 72_000;
/** After a pause the first intervals say nothing about the speed. */
const GAP_MS = 250;
/** Drawing work of one picture, above which a higher step is not tried. */
const EASY_WORK_MS = 7;

/** Watches how evenly pictures arrive and picks the step of automatic quality. */
export class QualityGovernor {
  step = 0;
  private over = 0;
  private calm = 0;
  private work = 0;
  private raiseAfter = RAISE_AFTER_MS;
  private raisedAt = -Infinity;
  private clock = 0;

  /** `interval` is the time since the last picture, `work` the time its drawing took. Returns true when the step changed. */
  add(interval: number, work = 0): boolean {
    if (interval <= 0 || interval > GAP_MS) {
      this.over = 0;
      return false;
    }
    this.clock += interval;
    this.work += (work - this.work) * 0.05;
    const isLate = interval > LATE_MS;
    // A single slow picture is forgiven, a slow stretch adds up.
    this.over = isLate
      ? this.over + interval
      : Math.max(0, this.over - interval * 0.6);
    this.calm = isLate
      ? Math.max(0, this.calm - interval * 12)
      : this.calm + interval;
    if (this.over >= LOWER_AFTER_MS && this.step < AUTO_STEPS - 1) {
      // A step that did not hold is tried again much later.
      if (this.clock - this.raisedAt < RAISE_AFTER_MS * 2)
        this.raiseAfter = Math.min(LONGEST_RAISE_MS, this.raiseAfter * 2);
      return this.move(1);
    }
    if (
      this.calm >= this.raiseAfter &&
      this.step > 0 &&
      this.work < EASY_WORK_MS
    ) {
      this.raisedAt = this.clock;
      return this.move(-1);
    }
    return false;
  }

  private move(by: 1 | -1): boolean {
    this.step += by;
    this.over = 0;
    this.calm = 0;
    return true;
  }
}

/** Lets every picture through, or an even half of them. Counts by time, so a fast screen keeps an even rhythm. */
export class PicturePace {
  private due = 0;

  isDue(now: number, period: number): boolean {
    if (period <= 0) return true;
    // A little early is on time, otherwise a jittery clock would skip a whole picture.
    if (now < this.due - 4) return false;
    this.due = now - this.due > period * 2 ? now + period : this.due + period;
    return true;
  }
}
export const LOW_POWER_PERIOD = 1000 / 30;
