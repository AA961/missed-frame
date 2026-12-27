import type { Attack, Dir } from "@/types/input";
import type { CharacterId } from "@/types/technique";
import { TIMING } from "@/engine/timing/constants";
import { LAST_PUNCH_FRAME } from "./electricJudge";

export interface Detection {
  name: string;
  detail: string;
  frame: number;
  isGood: boolean;
}

interface Run {
  dir: Dir;
  frame: number;
}

const MOVE_LIMIT = TIMING.doubleTapFrames;

/** Names the movement that comes out of free input, using directions only. */
export class FreeDetector {
  private runs: Run[] = [{ dir: "n", frame: 0 }];
  private diagonalFrame: number | null = null;
  private isShortMotion = false;
  private hasBackdash = false;
  private readonly character: CharacterId;

  constructor(character: CharacterId) {
    this.character = character;
  }

  direction(dir: Dir, frame: number): Detection[] {
    const last = this.runs[this.runs.length - 1];
    if (last.dir === dir) return [];
    // Two changes inside one frame collapse into one, as they do in the game.
    if (last.frame === frame && this.runs.length > 1) this.runs.pop();
    if (this.runs[this.runs.length - 1].dir !== dir)
      this.runs.push({ dir, frame });
    this.runs = this.runs.slice(-12);
    return this.match(frame);
  }

  attack(button: Attack, frame: number): Detection[] {
    const found = (
      name: string,
      detail: string,
      isGood: boolean,
    ): Detection[] => [{ name, detail, frame, isGood }];
    if (this.diagonalFrame !== null && this.character !== "generic") {
      const sync = frame - this.diagonalFrame;
      const moveNames: Record<Attack, string> = {
        "1": "Crouch dash 1",
        "2": "Wind God Fist",
        "3": "Crouch dash 3",
        "4": "Hellsweep",
      };
      if (sync === 0 && button === "2")
        return found(
          "Electric",
          this.isShortMotion ? "Short route" : "Punch on the same frame",
          true,
        );
      if (sync > 0 && sync <= LAST_PUNCH_FRAME) {
        const detail =
          button === "2"
            ? `Punch ${sync} frame${sync === 1 ? "" : "s"} late for an electric`
            : "Out of the crouch dash";
        return found(moveNames[button], detail, button !== "2");
      }
    }
    return [];
  }

  private match(frame: number): Detection[] {
    const runs = this.runs;
    const last = (count: number): Run[] => runs.slice(-count);
    const isPattern = (pattern: Dir[], limit = MOVE_LIMIT): boolean => {
      const tail = last(pattern.length);
      if (
        tail.length < pattern.length ||
        tail.some((run, index) => run.dir !== pattern[index])
      )
        return false;
      return tail.every(
        (run, index) =>
          index === 0 || run.frame - tail[index - 1].frame <= limit,
      );
    };
    const found = (name: string, detail = "", isGood = true): Detection[] => [
      { name, detail, frame, isGood },
    ];
    const dir = runs[runs.length - 1].dir;

    if (dir === "df") {
      const isFull = isPattern(["f", "n", "d", "df"]);
      const isMist =
        isPattern(["f", "n", "df"]) &&
        ["kazuya", "devilJin", "heihachi", "reina"].includes(this.character);
      const isSlide =
        isPattern(["f", "d", "df"]) && this.character === "kazuya";
      if (isFull || isMist || isSlide) {
        this.diagonalFrame = frame;
        this.isShortMotion = !isFull;
        const isWave = runs
          .slice(0, -4)
          .some((run) => run.dir === "df" && frame - run.frame < 45);
        return found(
          isWave ? "Wavedash" : isMist ? "Mist step" : "Crouch dash",
        );
      }
      if (isPattern(["f", "d", "df"]) || isPattern(["f", "df"]))
        return found(
          "No crouch dash",
          "There was no neutral after forward",
          false,
        );
    }
    if (dir !== "df") this.diagonalFrame = null;
    if (dir === "b" && isPattern(["b", "n", "b"])) {
      const isChain = this.hasBackdash && isPattern(["db", "b", "n", "b"]);
      const travel = this.travelBeforeCancel();
      this.hasBackdash = true;
      if (!isChain) return found("Backdash");
      return found(
        "Korean backdash",
        travel ? `Cancelled on frame ${travel + 1}` : "",
      );
    }
    if (dir === "f" && isPattern(["f", "n", "f"])) return found("Forward dash");
    if (dir === "f" && isPattern(["d", "df", "f"]))
      return found("Quarter circle forward");
    if (dir === "b" && isPattern(["d", "db", "b"]))
      return found("Quarter circle back");
    if (dir === "n" && runs.length > 2) {
      const tap = runs[runs.length - 2];
      const length = frame - tap.frame;
      const wasNeutral = runs[runs.length - 3].dir === "n";
      if (wasNeutral && length <= 8 && tap.dir === "u")
        return found("Sidestep to the background");
      if (wasNeutral && length <= 8 && tap.dir === "d")
        return found("Sidestep to the foreground");
    }
    if (dir === "n" || dir === "f")
      this.hasBackdash = this.hasBackdash && dir === "n";
    return [];
  }

  private travelBeforeCancel(): number | null {
    const index = this.runs.findLastIndex((run) => run.dir === "db");
    if (index < 1) return null;
    return this.runs[index].frame - this.runs[index - 1].frame;
  }
}
