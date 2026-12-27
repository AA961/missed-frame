import {
  BIT,
  isAttack,
  type Attack,
  type Dir,
  type InputMask,
  type RelInput,
  type SocdMode,
} from "@/types/input";
import { DirectionResolver } from "@/engine/input/direction";

/** Collects input changes and hands them to a simulation once per frame. */
export class InputFeed {
  mask: InputMask = 0;
  dir: Dir = "n";
  private changes: Dir[] = [];
  private presses: Attack[] = [];
  private readonly resolver: DirectionResolver;
  /** With timing on, only the state at the end of each frame reaches the fighter, as in the game. */
  private readonly shouldCollapse: boolean;

  constructor(socd: SocdMode, shouldCollapse: boolean) {
    this.resolver = new DirectionResolver(socd);
    this.shouldCollapse = shouldCollapse;
  }

  apply(input: RelInput, isDown: boolean): void {
    this.mask = isDown ? this.mask | BIT[input] : this.mask & ~BIT[input];
    if (isAttack(input)) {
      if (isDown) this.presses.push(input);
      return;
    }
    const next = this.resolver.apply({ input, isDown });
    if (next !== this.dir) {
      this.dir = next;
      this.changes.push(next);
    }
  }

  take(): { changes: Dir[]; presses: Attack[] } {
    const changes = this.shouldCollapse ? this.changes.slice(-1) : this.changes;
    const taken = { changes, presses: this.presses };
    this.changes = [];
    this.presses = [];
    return taken;
  }
}
