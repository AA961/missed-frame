import type { RelEvent, RelInput, Side } from "@/types/input";
import {
  GAME_ACTIONS,
  partsOf,
  toRelative,
  type Bindings,
  type GameAction,
} from "./bindings";

/**
 * Turns physical keys into relative press and release events.
 * Several keys can hold the same input, so an input is released only when the last of them is.
 */
export class InputRouter {
  private readonly heldCodes = new Set<string>();
  private readonly holders = new Map<RelInput, number>();
  private readonly byCode = new Map<string, GameAction[]>();
  readonly side: Side;

  constructor(bindings: Bindings, side: Side) {
    this.side = side;
    for (const action of GAME_ACTIONS) {
      for (const code of bindings[action])
        this.byCode.set(code, [...(this.byCode.get(code) ?? []), action]);
    }
  }

  isGameKey(code: string): boolean {
    return this.byCode.has(code);
  }

  keyDown(code: string, t: number): RelEvent[] {
    // Auto-repeat sends more keydowns for a key that is already down.
    if (this.heldCodes.has(code) || !this.byCode.has(code)) return [];
    this.heldCodes.add(code);
    return this.change(code, t, 1);
  }

  keyUp(code: string, t: number): RelEvent[] {
    if (!this.heldCodes.delete(code)) return [];
    return this.change(code, t, -1);
  }

  releaseAll(t: number): RelEvent[] {
    return [...this.heldCodes].flatMap((code) => this.keyUp(code, t));
  }

  get codes(): ReadonlySet<string> {
    return this.heldCodes;
  }

  private change(code: string, t: number, step: 1 | -1): RelEvent[] {
    const events: RelEvent[] = [];
    for (const action of this.byCode.get(code) ?? []) {
      for (const part of partsOf(action)) {
        const input = toRelative(part, this.side);
        const before = this.holders.get(input) ?? 0;
        const after = before + step;
        this.holders.set(input, after);
        const isFirstOrLast = step === 1 ? before === 0 : after === 0;
        if (isFirstOrLast) events.push({ t, input, isDown: step === 1, code });
      }
    }
    return events;
  }
}
