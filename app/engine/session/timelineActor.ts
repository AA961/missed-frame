import type { InputMask } from "@/types/input";
import type { CharacterId, Route } from "@/types/technique";
import { ReferenceTimeline } from "@/engine/recognition/reference";
import { FighterActor } from "@/engine/simulation/fighterActor";
import { InputFeed } from "@/engine/simulation/inputFeed";

/** A fighter driven by the correct input. Used for demos and ghosts, never for scoring. */
export class TimelineActor {
  readonly timeline: ReferenceTimeline;
  readonly actor: FighterActor;
  frame = -1;
  private feed = new InputFeed("neutral", false);
  private cursor = 0;
  private readonly startX: number;
  private readonly restFrames: number;

  constructor(
    route: Route,
    reps: number,
    character: CharacterId,
    startX = 0,
    restFrames = 50,
  ) {
    this.timeline = new ReferenceTimeline(route, reps);
    this.actor = new FighterActor({ character, isTimed: false, limits: null });
    this.actor.placeAt(startX);
    this.startX = startX;
    this.restFrames = restFrames;
  }

  get mask(): InputMask {
    return this.feed.mask;
  }

  get isDone(): boolean {
    return this.frame >= this.timeline.length + this.restFrames;
  }

  step(): void {
    this.frame++;
    const { events } = this.timeline;
    while (
      this.cursor < events.length &&
      events[this.cursor].frame <= this.frame
    ) {
      const event = events[this.cursor++];
      this.feed.apply(event.input, event.isDown);
    }
    const { changes, presses } = this.feed.take();
    this.actor.step(changes, presses);
  }

  restart(): void {
    this.frame = -1;
    this.cursor = 0;
    this.feed = new InputFeed("neutral", false);
    this.actor.placeAt(this.startX);
    this.actor.sim.play("stand");
  }
}
