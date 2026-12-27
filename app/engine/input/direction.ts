import {
  BIT,
  DIRECTION_BITS,
  inputsIn,
  isAttack,
  type Dir,
  type InputMask,
  type RelEvent,
  type SocdMode,
} from "@/types/input";

const DIR_FROM_AXES: Record<string, Dir> = {
  "0,0": "n",
  "1,0": "f",
  "-1,0": "b",
  "0,1": "u",
  "0,-1": "d",
  "1,-1": "df",
  "-1,-1": "db",
  "1,1": "uf",
  "-1,1": "ub",
};

export const DIR_NAMES: Record<Dir, string> = {
  n: "neutral",
  f: "forward",
  b: "back",
  d: "down",
  u: "up",
  df: "down-forward",
  db: "down-back",
  uf: "up-forward",
  ub: "up-back",
};

const NUMPAD: Record<Dir, string> = {
  n: "5",
  f: "6",
  b: "4",
  d: "2",
  u: "8",
  df: "3",
  db: "1",
  uf: "9",
  ub: "7",
};
export const numpadOf = (dir: Dir): string => NUMPAD[dir];

const ARROWS: Record<Dir, string> = {
  n: "N",
  f: "→",
  b: "←",
  d: "↓",
  u: "↑",
  df: "↘",
  db: "↙",
  uf: "↗",
  ub: "↖",
};
const MIRRORED: Record<Dir, Dir> = {
  n: "n",
  f: "b",
  b: "f",
  d: "d",
  u: "u",
  df: "db",
  db: "df",
  uf: "ub",
  ub: "uf",
};
export const arrowOf = (dir: Dir, isMirrored: boolean): string =>
  ARROWS[isMirrored ? MIRRORED[dir] : dir];
/** The same direction as it looks on the screen, where forward is to the right. */
export const screenDirOf = (dir: Dir, isMirrored: boolean): Dir =>
  isMirrored ? MIRRORED[dir] : dir;

/** An input in the notation Tekken players write: f, d/f+2, N. */
export const notationOf = (mask: InputMask): string => {
  const dir = dirOfMask(mask);
  const attacks = inputsIn(mask).filter(isAttack).join("+");
  const direction =
    dir.length === 2 ? `${dir[0]}/${dir[1]}` : dir === "n" ? "N" : dir;
  if (!attacks) return direction;
  return mask & DIRECTION_BITS ? `${direction}+${attacks}` : attacks;
};

/** Neutral-rule direction of a set of held inputs. */
export const dirOfMask = (mask: InputMask): Dir => {
  const x = (mask & BIT.fwd ? 1 : 0) - (mask & BIT.back ? 1 : 0);
  const y = (mask & BIT.up ? 1 : 0) - (mask & BIT.down ? 1 : 0);
  return DIR_FROM_AXES[`${x},${y}`];
};

/** Follows press order so opposite directions can resolve in more than one way. */
export class DirectionResolver {
  private mask: InputMask = 0;
  private pressOrder: Record<number, number> = {};
  private counter = 0;
  private readonly mode: SocdMode;

  constructor(mode: SocdMode) {
    this.mode = mode;
  }

  apply(event: Pick<RelEvent, "input" | "isDown">): Dir {
    const bit = BIT[event.input];
    if (event.isDown) {
      this.mask |= bit;
      this.pressOrder[bit] = ++this.counter;
    } else {
      this.mask &= ~bit;
    }
    return this.dir;
  }

  get dir(): Dir {
    return dirOfMask(
      this.settle(BIT.back, BIT.fwd) & this.settle(BIT.up, BIT.down),
    );
  }

  private settle(a: number, b: number): InputMask {
    const isClash = (this.mask & a) !== 0 && (this.mask & b) !== 0;
    if (!isClash || this.mode === "neutral") return this.mask;
    const isANewer = this.pressOrder[a] > this.pressOrder[b];
    const shouldKeepA = this.mode === "last" ? isANewer : !isANewer;
    return this.mask & ~(shouldKeepA ? b : a);
  }
}
