import { jointsOf, solveBody, type Pose } from "@/engine/simulation/skeleton";
import { STRIKES, strikePower } from "@/engine/simulation/strikes";
import type { ActionName } from "@/engine/simulation/fighterSim";
import {
  drawFigure,
  type FigureJoints,
  type FigureLook,
  type Pen,
} from "./figure";

/** One path of an SVG. Without a width it is filled. */
export interface FigureShape {
  d: string;
  color: string;
  width: number;
  opacity: number;
}

const round = (value: number): number => Math.round(value * 10) / 10;

/** Writes down what is drawn as SVG paths. That works without a browser, so a page can arrive with its fighters. */
class ShapePen implements Pen {
  readonly shapes: FigureShape[] = [];
  globalAlpha = 1;
  strokeStyle = "";
  fillStyle = "";
  lineWidth = 1;
  lineCap: CanvasLineCap = "round";
  lineJoin: CanvasLineJoin = "round";
  private path = "";

  save(): void {}
  restore(): void {}
  beginPath(): void {
    this.path = "";
  }
  moveTo(x: number, y: number): void {
    this.path += `M${round(x)} ${round(y)}`;
  }
  lineTo(x: number, y: number): void {
    this.path += `L${round(x)} ${round(y)}`;
  }
  quadraticCurveTo(
    aroundX: number,
    aroundY: number,
    x: number,
    y: number,
  ): void {
    this.path += `Q${round(aroundX)} ${round(aroundY)} ${round(x)} ${round(y)}`;
  }
  ellipse(x: number, y: number, width: number, height: number): void {
    const [w, h] = [round(width), round(height)];
    this.path += `M${round(x - width)} ${round(y)}a${w} ${h} 0 1 0 ${2 * w} 0a${w} ${h} 0 1 0 ${-2 * w} 0`;
  }
  stroke(): void {
    this.shapes.push({
      d: this.path,
      color: this.strokeStyle,
      width: round(this.lineWidth),
      opacity: this.globalAlpha,
    });
  }
  fill(): void {
    this.shapes.push({
      d: this.path,
      color: this.fillStyle,
      width: 0,
      opacity: this.globalAlpha,
    });
  }
}

export interface FigurePicture {
  pose: Pose;
  look: FigureLook;
  /** Place of the fighter on the picture, with the floor at `y`, and pixels for one metre. */
  x: number;
  y: number;
  scale: number;
  face: 1 | -1;
  action?: ActionName;
  actionFrame?: number;
  hasMarks?: boolean;
  time?: number;
}

/** A fighter seen from the side, as SVG paths. */
export const figureShapes = ({
  pose,
  look,
  x,
  y,
  scale,
  face,
  action = "stand",
  actionFrame = 0,
  hasMarks = true,
  time = 0,
}: FigurePicture): FigureShape[] => {
  const pen = new ShapePen();
  const strike = STRIKES[action];
  const out = strike ? strikePower(strike, actionFrame) : 0;
  const power = (["handL", "handR", "legL", "legR"] as const).map((limb) =>
    strike?.limbs.includes(limb) ? out : 0,
  ) as [number, number, number, number];
  const joints = Object.fromEntries(
    Object.entries(jointsOf(solveBody(pose))).map(([name, [ahead, up]]) => [
      name,
      [x + ahead * face * scale, y - up * scale],
    ]),
  ) as unknown as FigureJoints;
  drawFigure(pen, joints, look, {
    scale,
    ahead: face,
    isFromBehind: false,
    near: "L",
    power,
    hasMarks,
    time,
  });
  return pen.shapes;
};
