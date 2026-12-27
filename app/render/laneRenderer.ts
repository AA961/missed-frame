import { BIT, REL_INPUTS, type InputMask, type RelInput } from "@/types/input";
import type { Lane } from "@/engine/session/lane";

export interface LaneColours {
  surface: string;
  line: string;
  text: string;
  muted: string;
  expected: string;
  correct: string;
  wrong: string;
  hold: string;
}

export interface LaneOptions {
  colours: LaneColours;
  labelOf: (input: RelInput) => string;
  areCuesHidden: boolean;
  hasFrameGrid: boolean;
  /** Colour and name of the finger behind each input. Lanes are then drawn by finger. */
  fingerOf?: (input: RelInput) => {
    color: string;
    name: string;
    order: number;
  };
  /** Marks presses that share a frame, and lights up the line on every beat. */
  hasBeat?: boolean;
}

const HIT_LINE = 0.3;
const LABEL_WIDTH = 40;
const FINGER_LABEL_WIDTH = 104;
const BEAT_FRAMES = 5;

/** Inputs scroll left toward the hit line. Cues sit in the top of each row, the player's own keys below them. */
export class LaneRenderer {
  private readonly c: CanvasRenderingContext2D;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser cannot draw the rhythm lane");
    this.c = context;
  }

  render(lane: Lane, heldMask: InputMask, options: LaneOptions): void {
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

    const { colours, labelOf } = options;
    const loop = lane.timeline.steps.slice(0, 40);
    const used = loop.reduce((mask, step) => mask | step.mask, 0);
    const { fingerOf } = options;
    const rows = REL_INPUTS.filter((input) => (used & BIT[input]) !== 0);
    if (fingerOf) rows.sort((a, b) => fingerOf(a).order - fingerOf(b).order);
    const labelWidth = fingerOf ? FINGER_LABEL_WIDTH : LABEL_WIDTH;
    const rowHeight = height / rows.length;
    const hitX = Math.round(width * HIT_LINE);
    const perFrame = Math.max(7, Math.min(13, width / 80));
    const screenX = (frame: number): number =>
      hitX + (frame - lane.shown) * perFrame;
    const first = lane.shown - hitX / perFrame - 2;
    const last = lane.shown + (width - hitX) / perFrame + 2;

    if (options.hasFrameGrid) {
      c.strokeStyle = colours.line;
      c.globalAlpha = 0.4;
      c.lineWidth = 1;
      c.beginPath();
      for (let frame = Math.ceil(Math.max(0, first)); frame < last; frame++) {
        const x = Math.round(screenX(frame)) + 0.5;
        c.moveTo(x, 0);
        c.lineTo(x, height);
      }
      c.stroke();
      c.globalAlpha = 1;
    }

    rows.forEach((input, index) => {
      const top = index * rowHeight;
      if (index > 0) {
        c.fillStyle = colours.line;
        c.fillRect(0, top, width, 1);
      }
      if (!options.areCuesHidden)
        this.drawCues(
          lane,
          input,
          top,
          rowHeight,
          first,
          last,
          screenX,
          options,
        );
      this.drawBars(lane, input, top, rowHeight, screenX, options);
      const isHeld = (heldMask & BIT[input]) !== 0;
      c.fillStyle = colours.surface;
      c.fillRect(0, top + 1, labelWidth, rowHeight - 1);
      c.textBaseline = "middle";
      if (fingerOf) {
        const { color, name } = fingerOf(input);
        c.fillStyle = color;
        c.beginPath();
        c.roundRect(6, top + rowHeight / 2 - 13, 30, 26, 4);
        if (isHeld) c.fill();
        else {
          c.strokeStyle = color;
          c.lineWidth = 2;
          c.stroke();
        }
        c.fillStyle = colours.muted;
        c.font = '500 15px "Saira Condensed", sans-serif';
        c.textAlign = "left";
        c.fillText(name, 44, top + rowHeight / 2);
        c.fillStyle = isHeld ? "#11161a" : colours.text;
      } else c.fillStyle = isHeld ? colours.correct : colours.muted;
      c.font = '600 17px "Saira Condensed", sans-serif';
      c.textAlign = "center";
      c.fillText(labelOf(input), fingerOf ? 21 : 20, top + rowHeight / 2 + 1);
    });
    if (options.hasBeat && !options.areCuesHidden)
      this.drawTogether(lane, rows, rowHeight, first, last, screenX, colours);
    // The line swells on every press of the beat, so the rhythm can be seen as well as heard.
    const near = lane.timeline.steps.slice(
      Math.max(0, lane.position - 3),
      lane.position + 4,
    );
    const beat =
      options.hasBeat && !lane.isWaiting && lane.isRunning
        ? near.findLast(
            (step) => step.mask !== 0 && step.start <= lane.shown + 0.5,
          )
        : undefined;
    const swell = beat
      ? Math.max(0, 1 - Math.max(0, lane.shown - beat.start) / BEAT_FRAMES)
      : 0;
    c.fillStyle = colours.text;
    c.globalAlpha = 0.16 * swell;
    c.fillRect(hitX - 13, 0, 26, height);
    c.globalAlpha = 1;
    c.fillRect(hitX - 1 - swell * 2, 0, 2 + swell * 4, height);
  }

  /** A line through every group of presses that has to land on one frame. */
  private drawTogether(
    lane: Lane,
    rows: RelInput[],
    rowHeight: number,
    first: number,
    last: number,
    screenX: (frame: number) => number,
    colours: LaneColours,
  ): void {
    const { c } = this;
    const { steps } = lane.timeline;
    c.fillStyle = colours.text;
    for (
      let index = 0;
      index < steps.length && steps[index].start < last;
      index++
    ) {
      const step = steps[index];
      if (step.end < first || !step.step.isJust) continue;
      const before =
        steps[index - 1]?.end === step.start ? steps[index - 1].mask : 0;
      const places = rows.flatMap((input, row) =>
        step.mask & ~before & BIT[input] ? [row] : [],
      );
      if (places.length < 2) continue;
      const top = Math.min(...places) * rowHeight + 5;
      const bottom = Math.max(...places) * rowHeight + rowHeight * 0.56;
      c.fillRect(screenX(step.start) - 1, top, 3, bottom - top);
    }
  }

  private drawCues(
    lane: Lane,
    input: RelInput,
    top: number,
    rowHeight: number,
    first: number,
    last: number,
    screenX: (frame: number) => number,
    options: LaneOptions,
  ): void {
    const { c } = this;
    const { colours, labelOf } = options;
    const { steps } = lane.timeline;
    let from = steps.findIndex((step) => step.end >= first);
    if (from < 0) return;
    // Begin at the step where this key went down, so long holds are drawn whole.
    while (
      from > 0 &&
      steps[from - 1].mask & BIT[input] &&
      steps[from - 1].end === steps[from].start
    )
      from--;
    for (
      let index = from;
      index < steps.length && steps[index].start < last;
      index++
    ) {
      if (!(steps[index].mask & BIT[input])) continue;
      const start = steps[index];
      let end = index;
      while (
        end + 1 < steps.length &&
        steps[end + 1].mask & BIT[input] &&
        steps[end + 1].start === steps[end].end &&
        steps[end].end < last + 40
      )
        end++;
      const x = screenX(start.start);
      const width = Math.max(5, screenX(steps[end].end) - x - 2);
      const isPast = steps[end].end < lane.shown;
      const isLongHold = end - index > 2;
      c.globalAlpha = isPast ? 0.3 : 1;
      c.fillStyle = options.fingerOf
        ? options.fingerOf(input).color
        : isLongHold
          ? colours.hold
          : colours.expected;
      c.beginPath();
      c.roundRect(x, top + 5, width, rowHeight * 0.56 - 5, 3);
      c.fill();
      if (width > 13) {
        c.fillStyle = "#0b1116";
        c.font = '700 14px "Saira Condensed", sans-serif';
        c.textAlign = isLongHold ? "left" : "center";
        c.textBaseline = "middle";
        const label = isLongHold ? `Hold ${labelOf(input)}` : labelOf(input);
        const labelX = isLongHold
          ? Math.max(x + 6, options.fingerOf ? FINGER_LABEL_WIDTH + 8 : 48)
          : x + width / 2;
        if (labelX < x + width - 10 || !isLongHold)
          c.fillText(label, labelX, top + 5 + (rowHeight * 0.56 - 5) / 2 + 0.5);
      }
      c.globalAlpha = 1;
      index = end;
    }
  }

  private drawBars(
    lane: Lane,
    input: RelInput,
    top: number,
    rowHeight: number,
    screenX: (frame: number) => number,
    options: LaneOptions,
  ): void {
    const { c } = this;
    for (const bar of lane.bars) {
      if (bar.input !== input) continue;
      const x = screenX(bar.from);
      const width = Math.max(3, screenX(bar.to ?? lane.shown) - x);
      if (x + width < 0) continue;
      c.fillStyle = bar.isWrong
        ? options.colours.wrong
        : options.colours.correct;
      c.beginPath();
      c.roundRect(
        x,
        top + rowHeight * 0.62,
        width,
        Math.max(4, rowHeight * 0.38 - 5),
        2,
      );
      c.fill();
    }
  }
}
