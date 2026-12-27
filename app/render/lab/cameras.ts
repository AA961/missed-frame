import type { DeviceDef } from "@/types/device";
import type { SavedCamera } from "@/types/lab";
import type { Execution } from "@/engine/execution/execution";
import type { LabPose } from "@/engine/hands/motionPlan";
import { clamp, lerp, mix, type Vec3 } from "@/engine/hands/math3";
import { movementSide } from "@/engine/hands/fingerAssignment";
import { blendOrbit, isSameOrbit, type Orbit } from "./orbit";

export const CAMERAS = [
  { id: "auto", name: "Automatic" },
  { id: "player", name: "Player view" },
  { id: "top", name: "From above" },
  { id: "front", name: "From the front" },
  { id: "left", name: "Left side" },
  { id: "right", name: "Right side" },
  { id: "shoulder", name: "Over the shoulder" },
  { id: "angle", name: "Three-quarter" },
  { id: "move", name: "Movement hand close" },
  { id: "attack", name: "Attack hand close" },
  { id: "fingers", name: "Fingertips low" },
  { id: "follow", name: "Follow the finger" },
] as const;
export type CameraId = (typeof CAMERAS)[number]["id"];

const FIXED: Record<string, { yaw: number; pitch: number; zoom: number }> = {
  player: { yaw: 0, pitch: 50, zoom: 1 },
  top: { yaw: 0, pitch: 88, zoom: 1 },
  front: { yaw: 180, pitch: 34, zoom: 0.96 },
  left: { yaw: -78, pitch: 24, zoom: 0.92 },
  right: { yaw: 78, pitch: 24, zoom: 0.92 },
  shoulder: { yaw: 26, pitch: 38, zoom: 1.1 },
  angle: { yaw: -34, pitch: 44, zoom: 1 },
};

interface Box {
  low: Vec3;
  high: Vec3;
}
const boxOf = (points: Vec3[]): Box => ({
  low: [0, 1, 2].map((axis) =>
    Math.min(...points.map((point) => point[axis])),
  ) as Vec3,
  high: [0, 1, 2].map((axis) =>
    Math.max(...points.map((point) => point[axis])),
  ) as Vec3,
});
const middleOf = ({ low, high }: Box): Vec3 => mix(low, high, 0.5);
const widthOf = ({ low, high }: Box): number =>
  Math.max(high[0] - low[0], (high[2] - low[2]) * 1.5);

export interface CameraScene {
  device: DeviceDef;
  execution: Execution;
  pose: LabPose;
  frame: number;
  /** Every control with a job, also those that rest in this technique. */
  used?: ReadonlySet<string>;
  /** Width of the picture divided by its height. */
  aspect: number;
}

const attackSpots = ({ device, execution }: CameraScene): Vec3[] => {
  const ids = new Set(
    execution.presses
      .filter((press) => press.inputs.some((input) => "1234".includes(input)))
      .map((press) => press.control),
  );
  const spots = device.controls.filter((item) => ids.has(item.id));
  return (
    spots.length
      ? spots
      : device.controls.filter(
          (item) => item.action && "1234".includes(item.action),
        )
  ).map((item) => item.at);
};
const moveSpots = ({ device, execution }: CameraScene): Vec3[] => {
  const mover = device.controls.find((item) => item.id === device.mover);
  if (mover) return [mover.at];
  const ids = new Set(
    execution.presses
      .filter((press) => press.inputs.some((input) => !"1234".includes(input)))
      .map((press) => press.control),
  );
  const spots = device.controls.filter((item) => ids.has(item.id));
  return (
    spots.length
      ? spots
      : device.controls.filter(
          (item) =>
            item.action &&
            ["left", "right", "up", "down"].includes(item.action),
        )
  ).map((item) => item.at);
};

/** Room around the hands, so palms are not cut off. */
const HAND_ROOM = 15;
/** Centimetres across the picture for each centimetre of distance. */
const SEEN_WIDTH = 0.85;

/** The camera a preset asks for at this moment. */
export const presetOrbit = (
  id: string,
  scene: CameraScene,
  saved: readonly SavedCamera[] = [],
): Orbit => {
  const { device, pose, execution, frame } = scene;
  const { target, distance } = device.view;
  const own = saved.find((item) => item.id === id);
  if (own)
    return {
      target: own.target,
      yaw: own.yaw,
      pitch: own.pitch,
      distance: own.distance,
    };
  const fixed = FIXED[id];
  if (fixed)
    return {
      target,
      yaw: fixed.yaw,
      pitch: fixed.pitch,
      distance: distance * fixed.zoom,
    };
  const closeTo = (
    spots: Vec3[],
    low: number,
    yaw: number,
    pitch: number,
  ): Orbit => {
    if (!spots.length) return { target, yaw: 0, pitch, distance };
    const box = boxOf(spots);
    const middle = middleOf(box);
    return {
      target: [middle[0], middle[1] + 0.6, middle[2] + 1.6],
      yaw,
      pitch,
      distance: Math.max(low, widthOf(box) * 1.9 + low * 0.55),
    };
  };
  const side = moveSpots(scene);
  const isLeft = device.mover
    ? true
    : movementSide(
        Object.fromEntries(
          device.controls
            .filter((item) => item.action)
            .map((item) => [item.action, item]),
        ),
      ) === "left";
  if (id === "move") return closeTo(side, 24, isLeft ? 14 : -14, 46);
  if (id === "attack")
    return closeTo(attackSpots(scene), 24, isLeft ? -14 : 14, 46);
  if (id === "fingers")
    return closeTo(
      [
        ...side,
        ...attackSpots(scene).filter(() =>
          execution.presses.some((press) =>
            press.inputs.some((input) => "1234".includes(input)),
          ),
        ),
      ],
      26,
      180,
      20,
    );
  if (id === "follow") {
    const active = Object.values(pose.fingers).filter(
      (item) => item && (item.act === "press" || item.act === "approach"),
    );
    const spots = active.length ? active.map((item) => item!.tip) : side;
    return closeTo(spots, 25, 0, 48);
  }
  return autoOrbit(scene, side, frame);
};

/** Shows the hands that work, and comes a little closer just before both hands press together. */
const autoOrbit = (scene: CameraScene, move: Vec3[], frame: number): Orbit => {
  const { device, execution } = scene;
  const { target, distance } = device.view;
  const hasAttack = execution.presses.some((press) =>
    press.inputs.some((input) => "1234".includes(input)),
  );
  if (device.body.kind === "pad")
    return { target, yaw: 0, pitch: 56, distance: distance * 0.92 };
  const spots = [...move, ...(hasAttack ? attackSpots(scene) : [])];
  if (!spots.length) return { target, yaw: 0, pitch: 54, distance };
  const box = boxOf(spots);
  const middle = middleOf(box);
  // The resting hand stays in the picture as well, so both hands can always be seen.
  const both = boxOf([
    ...move,
    ...device.controls
      .filter((item) => scene.used?.has(item.id))
      .map((item) => item.at),
  ]);
  middle[0] = middleOf(both)[0];
  const reach = Math.max(
    33,
    widthOf(box) * 1.25 + HAND_ROOM * 1.25,
    (both.high[0] - both.low[0] + HAND_ROOM) / SEEN_WIDTH,
  );
  const finals = execution.presses
    .filter((press) => press.inputs.some((input) => "1234".includes(input)))
    .map((press) => press.start);
  const near = finals.reduce(
    (best, at) => Math.max(best, 1 - Math.abs(at - frame) / 7),
    0,
  );
  return {
    target: [middle[0], middle[1] + 0.4, middle[2] + 1.7],
    yaw: 0,
    pitch: lerp(56, 50, clamp(near, 0, 1)),
    distance:
      Math.min(distance * 1.08, reach) * lerp(1, 0.86, clamp(near, 0, 1)),
  };
};

/** What the player changed by hand, on top of any preset. Views that share a rig always move together. */
export class CameraRig {
  yaw = 0;
  pitch = 0;
  zoom = 1;
  pan: Vec3 = [0, 0, 0];
  isLocked = false;

  get isMoved(): boolean {
    return (
      this.yaw !== 0 ||
      this.pitch !== 0 ||
      this.zoom !== 1 ||
      this.pan.some((value) => value !== 0)
    );
  }

  rotate(dx: number, dy: number): void {
    if (this.isLocked) return;
    this.yaw -= dx * 0.35;
    this.pitch += dy * 0.3;
  }

  scale(factor: number): void {
    if (this.isLocked) return;
    this.zoom = clamp(this.zoom * factor, 0.35, 2.4);
  }

  /** Moves the target in the picture plane, in centimetres. */
  move(dx: number, dy: number, yaw: number): void {
    if (this.isLocked) return;
    const [c, s] = [
      Math.cos((yaw * Math.PI) / 180),
      Math.sin((yaw * Math.PI) / 180),
    ];
    const step: Vec3 = [-dx * c - dy * s, 0, dx * s - dy * c];
    this.pan = [
      clamp(this.pan[0] + step[0], -30, 30),
      0,
      clamp(this.pan[2] + step[2], -30, 30),
    ];
  }

  reset(): void {
    Object.assign(this, { yaw: 0, pitch: 0, zoom: 1, pan: [0, 0, 0] });
  }

  apply(orbit: Orbit): Orbit {
    return {
      target: [
        orbit.target[0] + this.pan[0],
        orbit.target[1],
        orbit.target[2] + this.pan[2],
      ],
      yaw: orbit.yaw + this.yaw,
      pitch: clamp(orbit.pitch + this.pitch, 4, 89),
      distance: orbit.distance * this.zoom,
    };
  }
}

/** Glides from the shown camera to the wanted one. Returns the same object when nothing moved. */
export const glide = (
  shown: Orbit | null,
  wanted: Orbit,
  elapsedMs: number,
  smoothing: number,
): Orbit => {
  if (!shown || smoothing <= 0.01)
    return shown && isSameOrbit(shown, wanted) ? shown : wanted;
  if (isSameOrbit(shown, wanted)) return shown;
  return blendOrbit(
    shown,
    wanted,
    1 - Math.exp(-elapsedMs / (40 + smoothing * 420)),
  );
};
