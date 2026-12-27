import { BIT, DIRECTION_BITS, type InputMask } from "@/types/input";
import type { Route } from "@/types/technique";
import type { Lane, LaneBar } from "@/engine/session/lane";

export interface StepLaneOptions {
  colours: Record<
    "surface" | "line" | "text" | "muted" | "expected" | "wrong" | "attack",
    string
  >;
  /** The player's keys for a set of inputs, and the same in the notation of the game. */
  keys: (mask: InputMask) => string;
  notation: (mask: InputMask) => string;
  /** Inputs that stay down through the whole loop. */
  anchor: InputMask;
  areCuesHidden: boolean;
}

export interface LaneChip {
  from: number;
  to: number;
  mask: InputMask;
  isWrong: boolean;
}

/** What stays down through every step of the loop. It is drawn as one long hold, not as presses. */
export const anchorOf = (route: Route): InputMask =>
  route.loop.length > 1
    ? route.loop.reduce((mask, step) => mask & step.mask, -1)
    : 0;

/** Short presses come from fingers that land a moment apart. They are part of the press next to them. */
const SLIVER_FRAMES = 0.6;
/** The player's own keys as they were held together, so they can be read against the cues. */
export const chipsOf = (bars: readonly LaneBar[], now: number): LaneChip[] => {
  const moments = [
    ...new Set(bars.flatMap((bar) => [bar.from, bar.to ?? now])),
  ].sort((a, b) => a - b);
  const chips: LaneChip[] = [];
  for (let index = 1; index < moments.length; index++) {
    const [from, to] = [moments[index - 1], moments[index]];
    const held = bars.filter(
      (bar) => bar.from <= from && (bar.to ?? now) >= to,
    );
    if (!held.length || to - from < SLIVER_FRAMES) continue;
    chips.push({
      from,
      to,
      mask: held.reduce((mask, bar) => mask | BIT[bar.input], 0),
      isWrong: held.some((bar) => bar.isWrong),
    });
  }
  return chips;
};

const HIT_LINE = 0.3;
const LABELS = 66;
const CHIP = 26;
const HOLD = 16;
const NOTES = 20;
const FONT = '"Saira Condensed", sans-serif';

/** Two rows, as simple as sheet music: what to press, and what was pressed. */
export class StepLaneRenderer {
  private readonly c: CanvasRenderingContext2D;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser cannot draw the rhythm lane");
    this.c = context;
  }

  render(lane: Lane, options: StepLaneOptions): void {
    const { c, canvas } = this;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    if (
      canvas.width !== Math.round(width * ratio) ||
      canvas.height !== Math.round(height * ratio)
    ) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.clearRect(0, 0, width, height);
    c.textBaseline = "middle";
    const { colours, anchor } = options;
    const hitX = Math.max(LABELS + 40, Math.round(width * HIT_LINE));
    const perFrame = Math.max(11, Math.min(18, width / 90));
    const x = (frame: number): number => hitX + (frame - lane.shown) * perFrame;
    const holdSpace = anchor ? HOLD + 2 : 0;
    const gap = Math.max(4, (height - NOTES - (CHIP + holdSpace) * 2) / 3);
    const pressTop = gap + NOTES;
    const mineTop = pressTop + CHIP + holdSpace + gap;

    if (!options.areCuesHidden)
      this.drawCues(lane, options, x, width, pressTop);
    this.drawMine(lane, options, x, mineTop);

    c.fillStyle = colours.surface;
    c.fillRect(0, 0, LABELS, height);
    c.fillStyle = colours.muted;
    c.font = `600 17px ${FONT}`;
    c.textAlign = "left";
    c.fillText("Press", 14, pressTop + CHIP / 2 + 1);
    c.fillText("You", 14, mineTop + CHIP / 2 + 1);
    c.fillStyle = colours.text;
    c.fillRect(hitX - 1.5, 4, 3, height - 8);
  }

  private drawCues(
    lane: Lane,
    options: StepLaneOptions,
    x: (frame: number) => number,
    width: number,
    top: number,
  ): void {
    const { c } = this;
    const { colours, anchor } = options;
    const { steps, loopStart } = lane.timeline;
    const isShown = (from: number, to: number): boolean =>
      x(to) > LABELS && x(from) < width;
    if (anchor && steps[loopStart])
      this.drawHold(
        x(steps[loopStart].start),
        x(steps[steps.length - 1].end),
        top + CHIP + 2,
        options,
        colours.line,
        `keep ${options.keys(anchor)} held`,
      );
    let noteEnd = 0;
    steps.forEach((step, position) => {
      if (!isShown(step.start, step.end)) return;
      const [left, right] = [x(step.start), x(step.end)];
      c.globalAlpha = step.end < lane.shown ? 0.35 : 1;
      c.fillStyle = colours.muted;
      c.font = `600 15px ${FONT}`;
      c.textAlign = "left";
      const note = options.notation(step.mask);
      // A note that would touch the one before it is left out. The strip above has them all.
      if (left > noteEnd + 3) {
        c.fillText(note, left + 1, top - NOTES / 2);
        noteEnd = left + 1 + c.measureText(note).width;
      }
      const mask = position >= loopStart ? step.mask & ~anchor : step.mask;
      if (mask)
        this.drawChip(
          left,
          right - 2,
          top,
          options.keys(mask),
          mask > DIRECTION_BITS
            ? colours.attack
            : mask & BIT.down
              ? colours.expected
              : colours.text,
          colours.surface,
        );
      c.globalAlpha = 1;
    });
  }

  private drawMine(
    lane: Lane,
    options: StepLaneOptions,
    x: (frame: number) => number,
    top: number,
  ): void {
    const { colours, anchor } = options;
    const isHold = (bar: LaneBar): boolean =>
      (BIT[bar.input] & anchor) !== 0 && (bar.to ?? lane.shown) - bar.from > 8;
    for (const bar of lane.bars.filter(isHold))
      this.drawHold(
        x(bar.from),
        x(bar.to ?? lane.shown),
        top + CHIP + 2,
        options,
        bar.isWrong ? colours.wrong : colours.line,
        options.keys(BIT[bar.input]),
        bar.isWrong,
      );
    for (const chip of chipsOf(
      lane.bars.filter((bar) => !isHold(bar)),
      lane.shown,
    )) {
      if (x(chip.to) < LABELS) continue;
      this.drawChip(
        x(chip.from),
        x(chip.to),
        top,
        options.keys(chip.mask),
        chip.isWrong
          ? colours.wrong
          : chip.mask > DIRECTION_BITS
            ? colours.attack
            : chip.mask & BIT.down
              ? colours.expected
              : colours.text,
        colours.surface,
      );
    }
  }

  private drawChip(
    left: number,
    right: number,
    top: number,
    text: string,
    fill: string,
    ink: string,
  ): void {
    const { c } = this;
    c.font = `700 18px ${FONT}`;
    const words = c.measureText(text).width;
    const width = Math.max(4, right - left);
    c.fillStyle = fill;
    c.beginPath();
    c.roundRect(left, top, width, CHIP, 3);
    c.fill();
    // A narrow press gets smaller letters, so it never covers the next one.
    if (words > width - 2) {
      if (width < 12) return;
      c.font = `700 ${Math.max(11, (18 * (width - 4)) / words)}px ${FONT}`;
    }
    c.fillStyle = ink;
    c.textAlign = "center";
    c.fillText(text, left + width / 2, top + CHIP / 2 + 1);
  }

  private drawHold(
    left: number,
    right: number,
    top: number,
    { colours }: StepLaneOptions,
    fill: string,
    text: string,
    isWrong = false,
  ): void {
    const { c } = this;
    c.fillStyle = fill;
    c.beginPath();
    c.roundRect(left, top, Math.max(3, right - left), HOLD, 3);
    c.fill();
    c.font = `600 14px ${FONT}`;
    c.textAlign = "left";
    c.fillStyle = isWrong ? colours.surface : colours.text;
    const from = Math.max(left, LABELS) + 7;
    if (from + c.measureText(text).width < right)
      c.fillText(text, from, top + HOLD / 2 + 1);
  }
}
