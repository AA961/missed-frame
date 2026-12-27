import type { Attack, Dir } from "@/types/input";
import type { Verdict } from "@/types/result";
import type { CharacterId } from "@/types/technique";
import { TIMING } from "@/engine/timing/constants";

export type ActionName =
  | "stand"
  | "walkF"
  | "walkB"
  | "crouch"
  | "lowGuard"
  | "rise"
  | "dash"
  | "run"
  | "backdash"
  | "cancel"
  | "crouchDash"
  | "dashCancel"
  | "sidestep"
  | "sidewalk"
  | "hop"
  | "punchL"
  | "punchR"
  | "kickL"
  | "kickR"
  | "lowPunchL"
  | "lowPunchR"
  | "lowKickL"
  | "lowKickR"
  | "bothPunch"
  | "bothKick"
  | "wgf"
  | "ewgf"
  | "riseL"
  | "riseR"
  | "sweep"
  | "block"
  | "hurt"
  | "reach"
  | "swingMid"
  | "swingLow"
  | "breakThrow"
  | "parry";

export interface StageLimits {
  back: number;
  front: number;
}

export interface SimOptions {
  character: CharacterId;
  /** With timing off, taps may be as far apart as the player likes. */
  isTimed: boolean;
  limits: StageLimits | null;
}

interface Run {
  dir: Dir;
  frame: number;
}

const ATTACK_FRAMES: Partial<Record<ActionName, number>> = {
  punchL: 26,
  punchR: 30,
  kickL: 34,
  kickR: 38,
  lowPunchL: 26,
  lowPunchR: 30,
  lowKickL: 32,
  lowKickR: 34,
  bothPunch: 32,
  bothKick: 42,
  wgf: 40,
  ewgf: 36,
  riseL: 46,
  riseR: 42,
  sweep: 49,
  block: 16,
  hurt: 26,
  reach: 34,
  swingMid: 38,
  swingLow: 38,
  breakThrow: 30,
  parry: 28,
  hop: 28,
};
/** Practice comes first: a new motion may cut an attack short after this frame. */
const ATTACK_CANCEL_FRAME = 18;
/** Two buttons pressed this close together count as one press of both. */
const TOGETHER_FRAMES = 2;
const STANDING: Record<Attack, ActionName> = {
  "1": "punchL",
  "2": "punchR",
  "3": "kickL",
  "4": "kickR",
};
const CROUCHING: Record<Attack, ActionName> = {
  "1": "lowPunchL",
  "2": "lowPunchR",
  "3": "lowKickL",
  "4": "lowKickR",
};
const RISING: Record<Attack, ActionName> = {
  "1": "riseL",
  "2": "riseR",
  "3": "kickL",
  "4": "kickR",
};
/** Down-forward is a mid attack from standing, with the launching uppercut on 2. */
const FORWARD_DOWN: Record<Attack, ActionName> = {
  "1": "punchL",
  "2": "riseR",
  "3": "kickL",
  "4": "kickR",
};
/** Less than this in one frame is standing. */
const STILL_METRES = 0.0015;
const PARTNERS: Record<Attack, Attack> = {
  "1": "2",
  "2": "1",
  "3": "4",
  "4": "3",
};
const SHORTCUT_CHARACTERS: readonly CharacterId[] = [
  "kazuya",
  "devilJin",
  "heihachi",
  "reina",
];

const eased = (progress: number, power: number): number =>
  1 - (1 - Math.min(1, progress)) ** power;

/** Metres covered after a number of frames of one backdash. */
export const backdashDistance = (frames: number): number =>
  TIMING.backdashMetres * eased(frames / TIMING.backdashFrames, 2.2);
const dashDistance = (frames: number): number =>
  TIMING.dashMetres * eased(frames / TIMING.dashFrames, 1.7);
const crouchDashDistance = (frames: number): number =>
  TIMING.crouchDashMetres * eased(frames / TIMING.crouchDashFrames, 1.5);

/**
 * Moves the training fighter from resolved directions, one game frame at a time.
 * Movement always comes from input: with no keys held it settles and stops.
 */
export class FighterSim {
  frame = 0;
  x = 0;
  /** Depth: positive is toward the background. */
  z = 0;
  action: ActionName = "stand";
  actionFrame = 0;
  isAtBackWall = false;
  isAtFrontWall = false;
  /** Which way a sidestep goes: 1 background, -1 foreground. */
  lane: 1 | -1 = 1;
  isCharged = false;

  private dir: Dir = "n";
  private runs: Run[] = [{ dir: "n", frame: 0 }];
  private crouchDashStart: number | null = null;
  private lastAttack: Attack | null = null;
  private readonly options: SimOptions;

  constructor(options: SimOptions) {
    this.options = options;
  }

  /** Forces an action that input alone cannot start, such as being hit. */
  play(action: ActionName): void {
    this.set(action);
  }

  /** Makes the animation agree with the judged result of a crouch dash attack. */
  strike(verdict: Verdict): void {
    if (this.action !== "wgf" && this.action !== "ewgf") return;
    this.isCharged = verdict === "electric" || verdict === "perfectElectric";
    this.action = this.isCharged ? "ewgf" : "wgf";
  }

  placeAt(x: number): void {
    this.x = x;
    this.isAtBackWall = false;
    this.isAtFrontWall = false;
  }

  /** Moves without any input, for a fighter that only keeps its distance. What it was made to play is finished first. */
  follow(x: number): void {
    this.frame++;
    this.actionFrame++;
    const moved = x - this.x;
    this.x = x;
    if (this.isBusy) return;
    const action =
      Math.abs(moved) < STILL_METRES ? "stand" : moved > 0 ? "walkF" : "walkB";
    if (action !== this.action) this.set(action);
  }

  step(changes: readonly Dir[], presses: readonly Attack[]): void {
    this.frame++;
    this.actionFrame++;
    for (const dir of changes) this.turn(dir);
    for (const button of presses) this.attack(button);
    this.settle();
    this.move();
  }

  get isBusy(): boolean {
    const length = ATTACK_FRAMES[this.action];
    return length !== undefined && this.actionFrame < length;
  }

  private get isLocked(): boolean {
    return this.isBusy && this.actionFrame < ATTACK_CANCEL_FRAME;
  }

  private set(action: ActionName): void {
    this.action = action;
    this.actionFrame = 0;
    if (action !== "crouchDash") this.crouchDashStart = null;
  }

  private turn(dir: Dir): void {
    const wasCrouching = this.action === "crouch" || this.action === "lowGuard";
    this.dir = dir;
    this.runs.push({ dir, frame: this.frame });
    if (this.runs.length > 8) this.runs.shift();
    if (this.isLocked) return;
    const { character } = this.options;

    if (dir === "b" && this.matches(["b", "n", "b"]))
      return this.set("backdash");
    if (dir === "f" && this.action === "crouchDash")
      return this.set("dashCancel");
    if (dir === "f" && this.matches(["f", "n", "f"])) return this.set("dash");
    if (dir === "df") {
      const isFull = this.matches(["f", "n", "d", "df"]);
      const isMist =
        SHORTCUT_CHARACTERS.includes(character) &&
        this.matches(["f", "n", "df"]);
      const isSlide = character === "kazuya" && this.matches(["f", "d", "df"]);
      if (isFull || isMist || isSlide) {
        this.set("crouchDash");
        this.crouchDashStart = this.frame;
        return;
      }
    }
    if (
      dir === "db" &&
      (this.action === "backdash" || this.action === "cancel")
    )
      return this.set("cancel");
    if (dir === "u" && this.action !== "hop") {
      if (this.matches(["u", "n", "u"])) return this.sideMove("sidewalk", 1);
      return this.sideMove("sidestep", 1);
    }
    if (
      dir === "d" &&
      this.matches(["d", "n", "d"]) &&
      this.runs[this.runs.length - 3].frame > this.frame - 24
    )
      return this.sideMove("sidewalk", -1);
    if (dir === "n" && wasCrouching) {
      if (this.actionFrame <= 8) return this.sideMove("sidestep", -1);
      return this.set("rise");
    }
  }

  private sideMove(action: "sidestep" | "sidewalk", lane: 1 | -1): void {
    this.lane = lane;
    this.set(action);
  }

  private attack(button: Attack): void {
    const isSecondOfTwo =
      this.lastAttack === PARTNERS[button] &&
      this.isLocked &&
      this.actionFrame <= TOGETHER_FRAMES;
    if (isSecondOfTwo && this.crouchDashStart === null) {
      this.lastAttack = null;
      return this.set(
        button === "1" || button === "2" ? "bothPunch" : "bothKick",
      );
    }
    if (this.isLocked && this.action !== "crouchDash") return;
    this.lastAttack = button;
    if (this.crouchDashStart !== null) {
      const late = this.frame - this.crouchDashStart;
      const byButton: Record<Attack, ActionName> = {
        "1": "riseL",
        "2": late === 0 ? "ewgf" : "wgf",
        "3": "kickL",
        "4": "sweep",
      };
      this.isCharged = late === 0 && button !== "4";
      return this.set(byButton[button]);
    }
    this.isCharged = false;
    if (this.action === "rise") return this.set(RISING[button]);
    if (this.dir === "df") return this.set(FORWARD_DOWN[button]);
    if (this.dir === "d" || this.dir === "db")
      return this.set(CROUCHING[button]);
    this.set(STANDING[button]);
  }

  /** Ends finished actions and picks the resting action for the held direction. */
  private settle(): void {
    if (this.isBusy) return;
    const { dir } = this;
    const lengths: Partial<Record<ActionName, number>> = {
      dash: TIMING.dashFrames,
      backdash: TIMING.backdashFrames,
      crouchDash: TIMING.crouchDashFrames,
      dashCancel: 10,
      sidestep: TIMING.sidestepFrames,
      rise: 9,
      cancel: 3,
    };
    if (this.action === "dash" && dir === "f" && this.actionFrame > 13)
      return this.set("run");
    if (this.action === "run" && dir === "f") return;
    if (this.action === "sidewalk" && (dir === "u" || dir === "d")) return;
    const isCrouchDir = dir === "d" || dir === "db" || dir === "df";
    const length = lengths[this.action];
    const isUnfinished = length !== undefined && this.actionFrame < length;
    // Down cancels a backdash or dash into a crouch at once.
    const isCancelledLow =
      isCrouchDir && this.action !== "crouchDash" && this.action !== "cancel";
    const isGuarding =
      dir === "b" &&
      (this.action === "crouchDash" ||
        this.action === "dash" ||
        this.action === "sidestep");
    if (isUnfinished && !isCancelledLow && !isGuarding) return;
    const resting: Record<Dir, ActionName> = {
      n: "stand",
      f: "walkF",
      b: "walkB",
      d: "crouch",
      df: "crouch",
      db: "lowGuard",
      u: "sidestep",
      uf: "hop",
      ub: "hop",
    };
    const next = resting[dir];
    if (next === this.action || (dir === "u" && this.action === "stand"))
      return;
    this.set(dir === "u" ? "stand" : next);
  }

  private move(): void {
    const t = this.actionFrame;
    const deltas: Partial<Record<ActionName, number>> = {
      backdash: -(backdashDistance(t + 1) - backdashDistance(t)),
      dash: dashDistance(t + 1) - dashDistance(t),
      crouchDash: crouchDashDistance(t + 1) - crouchDashDistance(t),
      dashCancel: 0.03,
      run: TIMING.runMetresPerFrame,
      walkF: TIMING.walkMetresPerFrame,
      walkB: -TIMING.walkMetresPerFrame,
      ewgf: t < 10 ? 0.03 : 0,
      wgf: t < 10 ? 0.03 : 0,
    };
    this.x += deltas[this.action] ?? 0;
    if (this.action === "sidestep")
      this.z += this.lane * 0.045 * Math.max(0, 1 - t / TIMING.sidestepFrames);
    else if (this.action === "sidewalk")
      this.z += this.lane * TIMING.sidewalkPerFrame * 0.7;
    else this.z *= 0.96;
    this.z = Math.max(-1, Math.min(1, this.z));
    const { limits } = this.options;
    this.isAtBackWall = !!limits && this.x <= limits.back;
    this.isAtFrontWall = !!limits && this.x >= limits.front;
    if (limits) this.x = Math.max(limits.back, Math.min(limits.front, this.x));
  }

  private matches(pattern: Dir[]): boolean {
    const tail = this.runs.slice(-pattern.length);
    if (
      tail.length < pattern.length ||
      tail.some((run, index) => run.dir !== pattern[index])
    )
      return false;
    const window = this.options.isTimed ? TIMING.doubleTapFrames : Infinity;
    return tail.every(
      (run, index) =>
        index === 0 || run.frame - tail[index - 1].frame <= window,
    );
  }
}
