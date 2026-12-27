import type { Joint, LimbSide } from "@/engine/simulation/skeleton";
import { LEFT_COLOR, RIGHT_COLOR } from "./fighter/outfits";

/** Every colour comes twice: for the limbs in front and, darker, for those behind the body. */
export interface FigureLook {
  skin: readonly [string, string];
  top: readonly [string, string];
  leg: readonly [string, string];
  sash: string;
  hair: string;
  hasSpikes: boolean;
}

type Point = readonly [number, number];
/** The few things a drawing needs, so it can become a canvas picture or an SVG. */
export type Pen = Pick<
  CanvasRenderingContext2D,
  | "globalAlpha"
  | "strokeStyle"
  | "fillStyle"
  | "lineWidth"
  | "lineCap"
  | "lineJoin"
  | "save"
  | "restore"
  | "beginPath"
  | "moveTo"
  | "lineTo"
  | "quadraticCurveTo"
  | "ellipse"
  | "stroke"
  | "fill"
>;
export type FigureJoints = Record<Joint, Point>;

export interface FigurePlace {
  /** Pixels for one metre. */
  scale: number;
  /** How much of a step toward the opponent goes to the right on the screen: 1 from the side, 0 from the front, -1 when the fighter looks left. */
  ahead: number;
  /** The camera stands behind the fighter, so there is no face to see. */
  isFromBehind: boolean;
  /** The side of the body that is closer to the camera. */
  near: LimbSide;
  /** Left arm, right arm, left leg, right leg: 1 while it hits. */
  power: readonly [number, number, number, number];
  /** Colours the arm or leg that attacks: left is blue, right is red. */
  hasMarks: boolean;
  /** Milliseconds, for the end of the sash. */
  time: number;
}

const SPIKES = [
  [-0.24, 0.02],
  [-0.2, 0.16],
  [-0.08, 0.24],
] as const;
/** Trousers end a little under the ankle, and the foot looks out in front. */
const HEM = 0.045;

const mixed = (from: string, to: string, share: number): string => {
  if (share <= 0) return from;
  const at = (color: string, index: number): number =>
    parseInt(color.slice(index, index + 2), 16);
  return `rgb(${[1, 3, 5].map((index) => Math.round(at(from, index) + (at(to, index) - at(from, index)) * share)).join()})`;
};
const between = (a: Point, b: Point, share: number): Point => [
  a[0] + (b[0] - a[0]) * share,
  a[1] + (b[1] - a[1]) * share,
];

/**
 * The fighter of the first KBD trainer: a few thick lines, a jacket, a sash and a headband. The simulation gives the joints,
 * so every camera, replay and ghost shows the same pose.
 */
export const drawFigure = (
  c: Pen,
  joints: FigureJoints,
  look: FigureLook,
  { scale, ahead, isFromBehind, near, power, hasMarks, time }: FigurePlace,
): void => {
  const far: LimbSide = near === "R" ? "L" : "R";
  const solid = c.globalAlpha;
  const line = (
    color: string,
    width: number,
    ...points: readonly Point[]
  ): void => {
    c.strokeStyle = color;
    c.lineWidth = width * scale;
    c.beginPath();
    c.moveTo(...points[0]);
    for (const point of points.slice(1)) c.lineTo(...point);
    c.stroke();
  };
  const fill = (color: string, draw: () => void): void => {
    c.fillStyle = color;
    c.beginPath();
    draw();
    c.fill();
  };
  /** The colour of the attacking side over a limb. */
  const mark = (
    index: number,
    width: number,
    ...points: readonly Point[]
  ): void => {
    if (!hasMarks || power[index] < 0.02) return;
    c.globalAlpha = solid * power[index];
    line(index % 2 ? RIGHT_COLOR : LEFT_COLOR, width, ...points);
    c.globalAlpha = solid;
  };
  // From the side both arms start at the neck and both legs at the belt. From the front they need their own places.
  const apart = 1 - 0.7 * Math.abs(ahead);
  const { hips, neck, crown } = joints;

  /** An attacking limb comes out of the shade. */
  const lit = (
    [light, dark]: readonly [string, string],
    shade: 0 | 1,
    index: number,
  ): string => (shade ? mixed(dark, light, power[index]) : light);

  const arm = (side: LimbSide, shade: 0 | 1): void => {
    const index = side === "L" ? 0 : 1;
    const [elbow, fist] = [joints[`elbow${side}`], joints[`fist${side}`]];
    line(
      lit(look.skin, shade, index),
      shade ? 0.1 : 0.11,
      between(neck, joints[`shoulder${side}`], apart),
      elbow,
      fist,
    );
    mark(index, 0.12, between(elbow, fist, 0.35), fist);
  };
  const leg = (side: LimbSide, shade: 0 | 1): void => {
    const index = side === "L" ? 2 : 3;
    const [knee, ankle, toes] = [
      joints[`knee${side}`],
      joints[`ankle${side}`],
      joints[`toes${side}`],
    ];
    const hem = between(
      knee,
      ankle,
      1 +
        (HEM * scale) /
          Math.max(1, Math.hypot(ankle[0] - knee[0], ankle[1] - knee[1])),
    );
    const cloth = lit(look.leg, shade, index);
    line(
      cloth,
      shade ? 0.22 : 0.24,
      between(hips, joints[`hip${side}`], apart),
      knee,
    );
    line(cloth, shade ? 0.19 : 0.2, knee, hem);
    mark(index, 0.2, between(knee, hem, 0.45), hem);
    line(lit(look.skin, shade, index), 0.09, between(hem, toes, 0.1), toes);
    mark(index, 0.09, between(hem, toes, 0.1), toes);
  };

  c.save();
  c.lineCap = c.lineJoin = "round";
  arm(far, 1);
  leg(far, 1);

  const s = scale * ahead;
  // The body keeps its width from every side. Only the shaded half moves with the view.
  const wide = scale * (ahead < 0 ? -1 : 1);
  const shoulder = neck[1] + 0.06 * scale;
  fill(look.top[0], () => {
    c.moveTo(hips[0] - 0.15 * wide, hips[1]);
    c.lineTo(neck[0] - 0.2 * wide, shoulder);
    c.quadraticCurveTo(
      neck[0],
      neck[1] - 0.1 * scale,
      neck[0] + 0.17 * wide,
      shoulder,
    );
    c.lineTo(hips[0] + 0.15 * wide, hips[1]);
  });
  fill(look.top[1], () => {
    c.moveTo(hips[0] - 0.15 * wide, hips[1]);
    c.lineTo(neck[0] - 0.2 * wide, shoulder);
    c.lineTo(neck[0] - 0.04 * wide, neck[1]);
    c.lineTo(hips[0] - 0.02 * wide, hips[1]);
  });
  leg(near, 0);
  line(
    look.sash,
    0.1,
    [hips[0] - 0.14 * wide, hips[1] - 0.02 * scale],
    [hips[0] + 0.14 * wide, hips[1] - 0.02 * scale],
  );
  c.lineWidth = 0.05 * scale;
  c.beginPath();
  c.moveTo(hips[0] - 0.13 * wide, hips[1]);
  c.quadraticCurveTo(
    hips[0] - 0.28 * wide,
    hips[1] + 0.1 * scale,
    hips[0] - (0.3 + Math.sin(time * 0.004) * 0.03) * wide,
    hips[1] + 0.3 * scale,
  );
  c.stroke();

  const size = Math.max(1, Math.hypot(crown[0] - neck[0], crown[1] - neck[1]));
  const [x, y] = [
    neck[0] + ((crown[0] - neck[0]) / size) * 0.23 * scale,
    neck[1] + ((crown[1] - neck[1]) / size) * 0.23 * scale,
  ];
  const oval = (dx: number, dy: number, width: number, height: number) => () =>
    c.ellipse(
      x + dx * s,
      y + dy * scale,
      width * scale,
      height * scale,
      0,
      0,
      Math.PI * 2,
    );
  line(look.skin[0], 0.12, neck, [x, y]);
  fill(look.skin[0], oval(0, 0, 0.115, 0.14));
  fill(look.hair, oval(-0.03, -0.05, 0.135, 0.125));
  if (look.hasSpikes) {
    for (const [dx, dy] of SPIKES) {
      fill(look.hair, () => {
        c.moveTo(x - 0.12 * wide, y + 0.02 * scale);
        c.lineTo(x + dx * wide, y - dy * scale);
        c.lineTo(x + 0.02 * wide, y - 0.15 * scale);
      });
    }
  }
  if (!isFromBehind) fill(look.skin[0], oval(0.045, 0.03, 0.075, 0.09));
  // The band sits a little higher on the forehead.
  line(
    look.sash,
    0.035,
    [x - 0.12 * wide - 0.01 * s, y - 0.035 * scale + 0.015 * Math.abs(s)],
    [x + 0.12 * wide - 0.01 * s, y - 0.035 * scale - 0.015 * Math.abs(s)],
  );
  arm(near, 0);
  c.restore();
};
