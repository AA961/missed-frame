import {
  DIRECTION_BITS,
  inputsIn,
  isAttack,
  type InputMask,
  type Side,
} from "@/types/input";
import type { CharacterId, Route, Technique } from "@/types/technique";
import {
  arrowOf,
  DIR_NAMES,
  dirOfMask,
  notationOf,
} from "@/engine/input/direction";
import type { ReferenceStep } from "@/engine/recognition/reference";
import { TimelineActor } from "@/engine/session/timelineActor";
import {
  FighterActor,
  type FighterView,
} from "@/engine/simulation/fighterActor";
import type { Pose } from "@/engine/simulation/skeleton";
import { STRIKES } from "@/engine/simulation/strikes";
import type { Range } from "./playhead";

export interface DemoFrame {
  view: FighterView;
  /** The one who stands opposite. Its x is on the line of the first fighter. */
  rival: FighterView;
  /** Where the camera looks, on the same line. */
  middle: number;
  mask: InputMask;
  /** Step of the route that is held here, or -1 while nothing is asked. */
  step: number;
}
/** A technique done right, frame by frame, as the engine moves it. */
export interface Demo {
  technique: Technique;
  route: Route;
  frames: DemoFrame[];
  range: Range;
  /** Metres from one round to the next. */
  travel: number;
}

const CHAIN_REPS = 4;
const LEAD_FRAMES = 12;
const REST_FRAMES = 44;

/** Metres between the two. */
const APART = 1.5;
/** Metres to the opponent on the frame of the hit. */
const TOUCH = 1.12;
const HIT_BACK_FRAMES = 26;
/** Metres of a pair of steps, about. */
const STEPS = 0.9;
/** The camera follows slowly and leaves out the single dashes. */
const CAMERA_FRAMES = 60;

/** Frames in which the opening passes over into the rounds. */
const BLEND_FRAMES = 40;

/** The mean over a stretch around each frame. In the rounds it is as if they had always gone on, `travel` further each time. */
const smoothed = (
  values: readonly number[],
  width: number,
  loopFrom: number,
  travel: number,
): number[] => {
  const round = values.length - loopFrom;
  const inRounds = (index: number): number => {
    const laps = Math.floor((index - loopFrom) / round);
    return values[index - laps * round] + laps * travel;
  };
  const asPlayed = (index: number): number =>
    index < loopFrom ? values[Math.max(0, index)] : inRounds(index);
  const mean = (at: (index: number) => number, index: number): number => {
    let sum = 0;
    for (let near = 0; near < width; near++)
      sum += at(index + near - Math.floor(width / 2));
    return sum / width;
  };
  return values.map((_, index) => {
    const share = Math.max(
      0,
      Math.min(1, 1 - (loopFrom - index) / BLEND_FRAMES),
    );
    return (
      (share < 1 ? mean(asPlayed, index) * (1 - share) : 0) +
      (share > 0 ? mean(inRounds, index) * share : 0)
    );
  });
};

/** Where the opponent stands: it walks after a movement at an even pace, and an attack throws it back. */
const rivalPlaces = (
  views: readonly FighterView[],
  hit: number,
  cycle: number,
  loopFrom: number,
  travel: number,
): number[] => {
  if (hit < 0)
    return smoothed(
      views.map((view) => view.x),
      cycle,
      loopFrom,
      travel,
    ).map((x) => x + APART);
  const start = views[hit].x + TOUCH;
  return views.map((_, frame) => {
    const t = Math.max(0, Math.min(1, (frame - hit) / HIT_BACK_FRAMES));
    return start + travel * (1 - (1 - t) ** 2);
  });
};

export const buildDemo = (
  technique: Technique,
  route: Route,
  character: CharacterId,
): Demo => {
  const isChain = route.loop.length > 0;
  const actor = new TimelineActor(route, isChain ? CHAIN_REPS : 1, character);
  const { timeline } = actor;
  const stepAt = (frame: number): ReferenceStep | undefined =>
    timeline.steps.find((step) => step.start <= frame && frame < step.end);
  const opening = isChain ? timeline.startOf(timeline.loopStart, 1) : 0;
  const length = isChain
    ? opening + timeline.cycle * 2
    : timeline.steps[timeline.steps.length - 1].end + REST_FRAMES;
  const own: Omit<DemoFrame, "rival" | "middle">[] = [];
  for (let frame = -LEAD_FRAMES; frame < length; frame++) {
    if (frame >= 0) actor.step();
    else actor.actor.step([], []);
    own.push({
      view: actor.actor.view(1),
      mask: actor.mask,
      step: stepAt(frame)?.index ?? -1,
    });
  }
  // The second round starts and ends in the same pose, so it can repeat without a jump.
  const loopFrom = isChain ? LEAD_FRAMES + opening : 0;
  const views = own.map((item) => item.view);
  const last = views[views.length - 1].x;
  const travel = isChain ? last - views[loopFrom - 1].x : last;
  const hit = isChain
    ? -1
    : views.findIndex(
        ({ action, actionFrame }) => STRIKES[action]?.hit === actionFrame,
      );
  const places = rivalPlaces(
    views,
    hit,
    isChain ? timeline.cycle : views.length,
    loopFrom,
    travel,
  );
  const rival = new FighterActor({ character, isTimed: false, limits: null });
  // Whole steps for each round, so the legs do not jump when it starts again.
  const rounds = Math.max(1, Math.round(Math.abs(travel) / STEPS));
  rival.animator.stride = Math.max(0.5, Math.abs(travel) / rounds) / 0.6;
  rival.placeAt(-places[0]);
  const facing = places.map((x, frame): FighterView => {
    if (frame === hit) rival.play("hurt");
    rival.follow(-x);
    return { ...rival.view(1), x };
  });
  const middles = smoothed(
    views.map((view, frame) => (view.x + places[frame]) / 2),
    CAMERA_FRAMES,
    loopFrom,
    travel,
  );
  const frames = own.map((item, frame) => ({
    ...item,
    rival: facing[frame],
    middle: middles[frame],
  }));
  return {
    technique,
    route,
    frames,
    range: { from: 0, to: frames.length - 1, loopFrom },
    travel,
  };
};

/** The picture between two frames, so slow motion does not stutter. Whole places show exactly the frame of the engine. */
export const momentIn = (
  { frames }: Demo,
  position: number,
): Pick<DemoFrame, "view" | "rival" | "middle"> => {
  const end = frames.length - 1;
  const index = Math.max(0, Math.min(end, Math.floor(position + 1e-6)));
  const now = frames[index];
  const next = frames[Math.min(end, index + 1)];
  const part = Math.max(0, position - index);
  if (part < 1e-3 || next === now) return now;
  const between = (a: number, b: number): number => a + (b - a) * part;
  const mixed = (from: FighterView, to: FighterView): FighterView => ({
    ...from,
    x: between(from.x, to.x),
    pose: from.pose.map((value, slot) => between(value, to.pose[slot])) as Pose,
  });
  return {
    view: mixed(now.view, next.view),
    rival: mixed(now.rival, next.rival),
    middle: between(now.middle, next.middle),
  };
};

/** One key cap of a sequence. */
export interface Cap {
  arrow: string;
  attacks: string[];
  isDiagonal: boolean;
  isNeutral: boolean;
  /** Spoken name, for example "down-forward and 2". */
  name: string;
  /** As the game writes it, for example "d/f+2". */
  notation: string;
  mask: InputMask;
  step: number;
}

export const capOf = (mask: InputMask, side: Side, step = 0): Cap => {
  const dir = dirOfMask(mask);
  const attacks = inputsIn(mask).filter(isAttack);
  return {
    arrow:
      mask & DIRECTION_BITS || !attacks.length
        ? arrowOf(dir, side === "p2")
        : "",
    attacks,
    isDiagonal: dir.length === 2,
    isNeutral: dir === "n",
    notation: notationOf(mask),
    mask,
    step,
    name: [
      mask & DIRECTION_BITS || !attacks.length ? DIR_NAMES[dir] : "",
      ...attacks,
    ]
      .filter(Boolean)
      .join(" and "),
  };
};
/** The opening and one round of the loop. */
export const capsOf = (route: Route, side: Side): Cap[] =>
  [...route.opening, ...route.loop].map((step, index) =>
    capOf(step.mask, side, index),
  );
