import { DIRECTION_BITS, isAttack, type InputMask } from "@/types/input";
import { arrowOf, dirOfMask } from "@/engine/input/direction";
import {
  sideOf,
  nameOf,
  FINGER_NAMES,
  type FingerId,
} from "@/engine/hands/rig";
import type { Execution } from "./execution";

export interface LaneBar {
  start: number;
  end: number;
  label: string;
  isWrong: boolean;
  /** Starts together with a press in another lane. */
  isTogether: boolean;
}

export interface FingerLane {
  id: string;
  control: string;
  finger: FingerId | null;
  bars: LaneBar[];
}

const REACH = Object.fromEntries(
  ["little", "ring", "middle", "index", "thumb"].map((name, index) => [
    name,
    index,
  ]),
);
const placeOf = (finger: FingerId | null): number => {
  if (!finger) return 99;
  const inward = REACH[nameOf(finger)];
  return sideOf(finger) === "left"
    ? inward
    : 10 + (FINGER_NAMES.length - inward);
};

const ARROW_OF: Record<string, string> = {
  "0,0": "",
  "1,0": "→",
  "-1,0": "←",
  "0,1": "↑",
  "0,-1": "↓",
  "1,1": "↗",
  "-1,1": "↖",
  "1,-1": "↘",
  "-1,-1": "↙",
};

/** One row for every button in use, in the order the fingers lie on the desk. */
export const fingerLanes = (
  execution: Execution,
  moverFinger: FingerId | null,
): FingerLane[] => {
  const lanes = new Map<string, FingerLane>();
  const labelOf = new Map(
    execution.device.controls.map((item) => [
      item.id,
      item.label || item.name || item.id,
    ]),
  );
  const starts = new Map<number, number>();
  const noteStart = (frame: number): void =>
    void starts.set(
      Math.floor(frame + 1e-6),
      (starts.get(Math.floor(frame + 1e-6)) ?? 0) + 1,
    );
  for (const press of execution.presses) noteStart(press.start);
  for (const point of execution.path)
    if (point.x || point.y) noteStart(point.frame);
  const isShared = (frame: number): boolean =>
    (starts.get(Math.floor(frame + 1e-6)) ?? 0) > 1;

  const { mover } = execution.device;
  if (mover && execution.path.length) {
    const bars = execution.path.flatMap((point, index): LaneBar[] => {
      const label = ARROW_OF[`${point.x},${point.y}`];
      return label
        ? [
            {
              start: point.frame,
              end: execution.path[index + 1]?.frame ?? execution.frames,
              label,
              isWrong: false,
              isTogether: isShared(point.frame),
            },
          ]
        : [];
    });
    lanes.set(mover, { id: mover, control: mover, finger: moverFinger, bars });
  }
  for (const press of execution.presses) {
    const lane = lanes.get(press.control) ?? {
      id: press.control,
      control: press.control,
      finger: press.finger,
      bars: [],
    };
    lane.bars.push({
      start: press.start,
      end: press.end,
      label: labelOf.get(press.control) ?? "",
      isWrong: press.isWrong === true,
      isTogether: isShared(press.start),
    });
    lanes.set(press.control, lane);
  }
  return [...lanes.values()].sort(
    (a, b) => placeOf(a.finger) - placeOf(b.finger),
  );
};

export interface DirectionCell {
  start: number;
  end: number;
  arrow: string;
  mask: InputMask;
}

/** What the game reads, state by state. Built from the steps, or from the presses of a recording. */
export const directionCells = (
  execution: Execution,
  masks?: readonly InputMask[],
): DirectionCell[] => {
  const isMirrored = execution.side === "p2";
  const toCell = (
    start: number,
    end: number,
    mask: InputMask,
  ): DirectionCell => ({
    start,
    end,
    mask,
    arrow: `${arrowOf(dirOfMask(mask & DIRECTION_BITS), isMirrored)}${attacksIn(mask)}`,
  });
  if (!masks)
    return execution.steps.map((step) =>
      toCell(step.frame, step.end, step.mask),
    );
  const cells: DirectionCell[] = [];
  masks.forEach((mask, frame) => {
    const last = cells[cells.length - 1];
    if (last && last.mask === mask) last.end = frame + 1;
    else cells.push(toCell(frame, frame + 1, mask));
  });
  return cells;
};
const attacksIn = (mask: InputMask): string => {
  const list = (["1", "2", "3", "4"] as const).filter(
    (input) => mask & (16 << (Number(input) - 1)),
  );
  return list.length ? ` ${list.join("+")}` : "";
};
export const isAttackLane = (lane: FingerLane, execution: Execution): boolean =>
  execution.presses.some(
    (press) => press.control === lane.control && press.inputs.some(isAttack),
  );
