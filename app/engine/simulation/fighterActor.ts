import type { Attack, Dir } from "@/types/input";
import { FighterSim, type ActionName, type SimOptions } from "./fighterSim";
import { Animator } from "./poses";
import type { Pose } from "./skeleton";

export interface FighterView {
  x: number;
  z: number;
  pose: Pose;
  action: ActionName;
  actionFrame: number;
  isCharged: boolean;
}

/** A simulated fighter together with its animation. */
export class FighterActor {
  readonly sim: FighterSim;
  readonly animator = new Animator();
  private previousX = 0;
  private previousZ = 0;

  constructor(options: SimOptions) {
    this.sim = new FighterSim(options);
  }

  placeAt(x: number): void {
    this.sim.placeAt(x);
    this.previousX = x;
  }

  play(action: ActionName): void {
    this.sim.play(action);
  }

  step(changes: readonly Dir[], presses: readonly Attack[]): void {
    const { sim } = this;
    this.previousX = sim.x;
    this.previousZ = sim.z;
    sim.step(changes, presses);
    this.animator.step(sim.action, sim.actionFrame, sim.frame, sim.x, sim.z);
  }

  /** Walks to a place. The legs go exactly as far as the body, also when it is pushed. */
  follow(x: number): void {
    const { sim } = this;
    this.previousX = sim.x;
    this.previousZ = sim.z;
    sim.follow(x);
    this.animator.step(sim.action, sim.actionFrame, sim.frame, sim.x, sim.z);
  }

  view(fraction = 1): FighterView {
    const { sim } = this;
    return {
      x: this.previousX + (sim.x - this.previousX) * fraction,
      z: this.previousZ + (sim.z - this.previousZ) * fraction,
      pose: this.animator.at(fraction),
      action: sim.action,
      actionFrame: sim.actionFrame,
      isCharged: sim.isCharged,
    };
  }
}
