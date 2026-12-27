import type { DirectionCell, FingerLane } from "@/engine/execution/fingerRows";
import { FINGER_COLORS, FINGER_SHORT } from "@/engine/hands/fingerAssignment";
import { nameOf, sideOf } from "@/engine/hands/rig";

export interface TimelineInput {
  lanes: readonly FingerLane[];
  /** A second set of bars under the first, for "you" against "correct". */
  below?: readonly FingerLane[];
  cells: readonly DirectionCell[];
  cellsBelow?: readonly DirectionCell[];
  labels: Readonly<Record<string, string>>;
  frames: number;
  t: number;
  /** Width of one frame in CSS pixels, or 0 to fit everything. */
  zoom: number;
  /** Allowed length of each step, drawn as a soft band. */
  windows?: readonly { from: number; to: number }[];
  marks?: readonly { frame: number; text: string; color: string }[];
  /** Frames that a faster execution would not need. */
  extras?: readonly { start: number; end: number }[];
  colors: {
    text: string;
    muted: string;
    line: string;
    surface: string;
    raised: string;
    accent: string;
    wrong: string;
    perfect: string;
  };
  hasNames: boolean;
}

export interface TimelineView {
  left: number;
  perFrame: number;
  first: number;
}

const FONT = "'Saira Condensed', 'Arial Narrow', sans-serif";
export const LABEL_WIDTH = 116;
const HEAD = 20;

export const rowCount = (
  input: Pick<TimelineInput, "lanes" | "below">,
): number =>
  new Set([...input.lanes, ...(input.below ?? [])].map((lane) => lane.id))
    .size + 1;

/** Which frames are in the picture. Long executions scroll so that the playhead stays in the first third. */
export const timelineView = (
  input: Pick<TimelineInput, "frames" | "zoom" | "t" | "hasNames">,
  width: number,
): TimelineView => {
  const left = input.hasNames ? LABEL_WIDTH : 40;
  const room = Math.max(60, width - left - 8);
  const fit = room / Math.max(1, input.frames);
  const perFrame = Math.max(fit, input.zoom);
  const visible = room / perFrame;
  const first = Math.max(
    0,
    Math.min(input.frames - visible, input.t - visible * 0.38),
  );
  return { left, perFrame, first: visible >= input.frames ? 0 : first };
};

/** Finger lanes, frame by frame, with what the game reads in the last row. */
export const drawTimeline = (
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  input: TimelineInput,
): void => {
  const { lanes, below, cells, colors, frames, t, labels } = input;
  const { left, perFrame, first } = timelineView(input, width);
  const x = (frame: number): number => left + (frame - first) * perFrame;
  const ids = [...new Set([...lanes, ...(below ?? [])].map((lane) => lane.id))];
  const rows = ids.length + 1;
  const rowHeight = Math.min(38, (height - HEAD) / rows);
  ctx.clearRect(0, 0, width, height);

  ctx.save();
  ctx.beginPath();
  ctx.rect(left, 0, width - left, height);
  ctx.clip();
  const last = Math.min(frames, Math.ceil(first + (width - left) / perFrame));
  // Every column is one frame. Numbers appear as soon as there is room for them.
  const every = perFrame >= 22 ? 1 : perFrame >= 9 ? 5 : 10;
  for (let frame = Math.floor(first); frame <= last; frame++) {
    const isStrong = frame % (every === 1 ? 5 : every) === 0;
    if (perFrame < 5 && !isStrong) continue;
    ctx.fillStyle = colors.line;
    ctx.globalAlpha = isStrong ? 1 : 0.5;
    ctx.fillRect(x(frame), HEAD - (isStrong ? 5 : 0), 1, height - HEAD + 5);
    ctx.globalAlpha = 1;
    if (frame % every !== 0 || frame >= frames) continue;
    ctx.fillStyle = frame === Math.floor(t + 1e-6) ? colors.text : colors.muted;
    ctx.font = `500 12px ${FONT}`;
    ctx.textAlign = every === 1 ? "center" : "left";
    ctx.textBaseline = "middle";
    ctx.fillText(
      String(frame + 1),
      every === 1 ? x(frame + 0.5) : x(frame) + 3,
      8,
    );
  }
  for (const item of input.windows ?? []) {
    ctx.fillStyle = colors.text;
    ctx.globalAlpha = 0.07;
    ctx.fillRect(
      x(item.from),
      HEAD,
      Math.max(2, (item.to - item.from) * perFrame),
      height - HEAD,
    );
    ctx.globalAlpha = 1;
  }
  for (const item of input.extras ?? []) {
    ctx.fillStyle = colors.wrong;
    ctx.globalAlpha = 0.24;
    ctx.fillRect(
      x(item.start),
      HEAD,
      (item.end - item.start) * perFrame,
      height - HEAD,
    );
    ctx.globalAlpha = 1;
  }

  const drawBars = (
    lane: FingerLane | undefined,
    y: number,
    h: number,
    isSecond: boolean,
  ): void => {
    if (!lane) return;
    const color = lane.finger
      ? FINGER_COLORS[nameOf(lane.finger)]
      : colors.muted;
    for (const bar of lane.bars) {
      if (bar.end < first || bar.start > last) continue;
      const [from, to] = [
        x(bar.start),
        Math.max(x(bar.start) + 3, x(bar.end) - 1),
      ];
      ctx.globalAlpha = isSecond ? 0.5 : bar.end <= t ? 0.62 : 1;
      ctx.fillStyle = bar.isWrong ? colors.wrong : color;
      ctx.beginPath();
      ctx.roundRect(from, y, to - from, h, Math.min(4, h / 2));
      ctx.fill();
      ctx.globalAlpha = 1;
      if (h < 12 || to - from < 11 || !bar.label) continue;
      ctx.fillStyle = "#11161a";
      ctx.font = `700 ${Math.min(17, h * 0.78)}px ${FONT}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      if (to - from > ctx.measureText(bar.label).width + 6)
        ctx.fillText(bar.label, Math.max(from, left) + 5, y + h / 2 + 1);
    }
  };
  ids.forEach((id, index) => {
    const y = HEAD + index * rowHeight;
    ctx.fillStyle = colors.line;
    ctx.fillRect(left, y + rowHeight - 1, width - left, 1);
    if (below) {
      drawBars(
        lanes.find((lane) => lane.id === id),
        y + 3,
        rowHeight * 0.48,
        false,
      );
      drawBars(
        below.find((lane) => lane.id === id),
        y + rowHeight * 0.58,
        rowHeight * 0.28,
        true,
      );
    } else
      drawBars(
        lanes.find((lane) => lane.id === id),
        y + 4,
        rowHeight - 9,
        false,
      );
  });

  const drawCells = (
    list: readonly DirectionCell[],
    y: number,
    h: number,
    isSecond: boolean,
  ): void => {
    for (const cell of list) {
      if (cell.end < first || cell.start > last) continue;
      const [from, to] = [x(cell.start), x(cell.end)];
      const isNow = !isSecond && t >= cell.start && t < cell.end;
      ctx.fillStyle = isNow ? colors.accent : colors.raised;
      ctx.globalAlpha = isSecond ? 0.6 : 1;
      ctx.fillRect(from + 0.5, y, Math.max(1, to - from - 1), h);
      ctx.globalAlpha = 1;
      if (to - from < 13) continue;
      ctx.fillStyle = isNow ? "#11161a" : colors.text;
      ctx.font = `600 ${Math.min(17, h * 0.8)}px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(
        cell.arrow,
        (Math.max(from, left) + Math.min(to, width)) / 2,
        y + h / 2 + 1,
        to - from,
      );
    }
  };
  const base = HEAD + ids.length * rowHeight;
  if (input.cellsBelow) {
    drawCells(cells, base + 3, rowHeight * 0.48, false);
    drawCells(
      input.cellsBelow,
      base + rowHeight * 0.56,
      rowHeight * 0.36,
      true,
    );
  } else drawCells(cells, base + 4, rowHeight - 8, false);

  // A line through both hands wherever two fingers go down on the same frame.
  const together = new Set(
    lanes.flatMap((lane) =>
      lane.bars
        .filter((bar) => bar.isTogether)
        .map((bar) => Math.floor(bar.start + 1e-6)),
    ),
  );
  ctx.fillStyle = colors.perfect;
  for (const frame of together)
    ctx.fillRect(x(frame) - 1, HEAD, 2, ids.length * rowHeight);
  for (const mark of input.marks ?? []) {
    ctx.fillStyle = mark.color;
    ctx.fillRect(x(mark.frame) - 1, HEAD - 4, 2, height);
    ctx.beginPath();
    ctx.moveTo(x(mark.frame) - 5, HEAD - 8);
    ctx.lineTo(x(mark.frame) + 5, HEAD - 8);
    ctx.lineTo(x(mark.frame), HEAD);
    ctx.fill();
  }
  ctx.fillStyle = colors.text;
  ctx.fillRect(x(t) - 1, HEAD - 4, 2, height);
  ctx.beginPath();
  ctx.arc(x(t), HEAD - 4, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ids.forEach((id, index) => {
    const lane =
      lanes.find((item) => item.id === id) ??
      below!.find((item) => item.id === id)!;
    const y = HEAD + index * rowHeight + rowHeight / 2;
    ctx.fillStyle = lane.finger
      ? FINGER_COLORS[nameOf(lane.finger)]
      : colors.muted;
    ctx.beginPath();
    ctx.arc(9, y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = colors.text;
    ctx.font = `600 15px ${FONT}`;
    const name = labels[id] ?? id;
    ctx.fillText(
      name,
      input.hasNames ? 20 : 18,
      y + 1,
      input.hasNames ? 40 : 20,
    );
    if (!input.hasNames || !lane.finger) return;
    ctx.fillStyle = colors.muted;
    ctx.font = `500 14px ${FONT}`;
    ctx.textAlign = "right";
    ctx.fillText(
      `${sideOf(lane.finger) === "left" ? "L" : "R"} ${FINGER_SHORT[nameOf(lane.finger)].toLowerCase()}`,
      LABEL_WIDTH - 8,
      y + 1,
      58,
    );
  });
  ctx.textAlign = "left";
  ctx.fillStyle = colors.muted;
  ctx.font = `500 14px ${FONT}`;
  ctx.fillText(input.hasNames ? "Game reads" : "", 6, base + rowHeight / 2 + 1);
};
