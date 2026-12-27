import { FRAME_MS } from "@/engine/timing/constants";
import type { Vec3 } from "@/engine/hands/math3";
import type { FighterView } from "@/engine/simulation/fighterActor";
import { jointsOf, solveBody, type Joint } from "@/engine/simulation/skeleton";
import { STRIKES, strikePower } from "@/engine/simulation/strikes";
import { AVATARS, GHOST_LOOK } from "@/render/avatars";
import { drawElectric } from "@/render/electricalEffects";
import { drawFigure, type FigureJoints } from "@/render/figure";
import { projectPoint } from "@/render/fighter/lens";
import type { Rect, Stage } from "../engine/scene";
import { lensOf, type StageCamera } from "./camera";

export interface Person {
  id: "zaid" | "sora";
  /** The fighter at any moment of the demonstration, in simulation frames. Fractions are between two frames. */
  at: (frame: number) => FighterView;
  t: number;
  /** Metres added to where the simulation stands. */
  x?: number;
  face?: 1 | -1;
  /** Colours the arm or leg that attacks, as the app does. */
  hasMarks?: boolean;
  /** Light around the fist of a charged uppercut. */
  electric?: "none" | "electric" | "perfect";
  /** The see-through fighter with which the app shows the correct movement. */
  isGhost?: boolean;
  alpha?: number;
}

/** Metres that a full sidestep goes toward the background, as in the app. */
const LANE_DEPTH = 0.95;

type Place = { x: number; depth: number; face: 1 | -1 };
const placeOf = ({ x = 0, face = 1 }: Person, view: FighterView): Place => ({
  x: x + view.x * face,
  depth: view.z * LANE_DEPTH,
  face,
});
const jointsAt = (view: FighterView, face: 1 | -1): Record<Joint, Vec3> => {
  const joints = jointsOf(solveBody(view.pose));
  // A drawn fighter is the same picture on both sides, only turned round: the front leg is always the one in front.
  if (face === 1) for (const joint of Object.values(joints)) joint[2] *= -1;
  return joints;
};

/** Zaid and Sora as the app draws them: a few thick lines on the joints of the simulation. */
export class FighterLayer {
  draw(
    stage: Stage,
    rect: Rect,
    camera: StageCamera,
    people: readonly Person[],
  ): void {
    const { c } = stage;
    c.save();
    c.beginPath();
    c.rect(rect.x, rect.y, rect.w, rect.h);
    c.clip();
    for (const person of people) this.drawOne(stage, rect, camera, person);
    c.restore();
  }

  private drawOne(
    { c, film }: Stage,
    rect: Rect,
    camera: StageCamera,
    person: Person,
  ): void {
    const {
      id,
      at,
      t,
      face = 1,
      hasMarks = false,
      electric = "none",
      isGhost = false,
      alpha = isGhost ? 0.5 : 1,
    } = person;
    const lens = lensOf(camera, rect);
    const view = at(t);
    const place = placeOf(person, view);
    const solid = jointsAt(view, face);
    const see = (point: Vec3): [number, number] =>
      projectPoint(point, place, lens);
    const joints = Object.fromEntries(
      Object.entries(solid).map(([name, point]) => [name, see(point)]),
    ) as unknown as FigureJoints;
    const strike = STRIKES[view.action];
    const out = strike ? strikePower(strike, view.actionFrame) : 0;
    const power = (["handL", "handR", "legL", "legR"] as const).map((limb) =>
      strike?.limbs.includes(limb) ? out : 0,
    ) as [number, number, number, number];
    const paint = (onto: CanvasRenderingContext2D): void => {
      if (!isGhost) {
        const [x, y] = see([solid.hips[0], 0, 0]);
        onto.fillStyle = "rgba(20,8,16,.42)";
        onto.beginPath();
        onto.ellipse(
          x,
          y + 0.007 * lens.scale,
          0.52 * lens.scale,
          0.065 * lens.scale,
          0,
          0,
          Math.PI * 2,
        );
        onto.fill();
      }
      drawFigure(
        onto,
        joints,
        isGhost ? GHOST_LOOK : AVATARS[id].colors[0].look,
        {
          scale: lens.scale,
          ahead: face,
          isFromBehind: false,
          near: "L",
          power,
          hasMarks,
          time: t * FRAME_MS + 4000,
        },
      );
      if (electric !== "none")
        drawElectric(onto, view, joints.fistR, joints.elbowR, lens.scale, {
          level: "enhanced",
          palette: AVATARS[id].electric,
          isPerfect: electric === "perfect",
          isCalm: false,
          isStill: false,
          hasSparks: true,
        });
    };
    const strength = c.globalAlpha * alpha;
    if (strength <= 0.003) return;
    if (strength >= 0.999) {
      c.save();
      c.translate(rect.x, rect.y);
      paint(c);
      c.restore();
      return;
    }
    // A see-through fighter is painted whole on a sheet of its own first, so arms and legs do not shine through each other.
    const [w, h] = [
      Math.ceil(rect.w * film.scale),
      Math.ceil(rect.h * film.scale),
    ];
    const sheet = film.scratch("fighter", w, h);
    sheet.setTransform(1, 0, 0, 1, 0, 0);
    sheet.globalAlpha = 1;
    sheet.clearRect(0, 0, w, h);
    sheet.setTransform(film.scale, 0, 0, film.scale, 0, 0);
    paint(sheet);
    c.save();
    c.globalAlpha = strength;
    c.drawImage(
      sheet.canvas,
      0,
      0,
      rect.w * film.scale,
      rect.h * film.scale,
      rect.x,
      rect.y,
      rect.w,
      rect.h,
    );
    c.restore();
  }
}
