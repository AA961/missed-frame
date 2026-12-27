import type { Vec3 } from "@/engine/hands/math3";

/** A camera that stands anywhere around the fighters. The three axes are its own right, up and backward. */
export interface OrbitView {
  eye: Vec3;
  right: Vec3;
  up: Vec3;
  back: readonly [number, number, number];
  /** Pixels for one metre at one metre from the eye. */
  focal: number;
  centreX: number;
  centreY: number;
}

/** How metres become pixels, so 3D fighters stand exactly on the painted floor. */
export interface Lens {
  width: number;
  height: number;
  ratio: number;
  /** Pixels for one metre at the line where the fighters stand. */
  scale: number;
  /** Pixel position of metre 0 and of the floor line. */
  originX: number;
  groundY: number;
  /** Set when the camera has left the plain side view. */
  orbit?: OrbitView;
}

export const CAMERA_HEIGHT = 1.25;
export const CAMERA_AWAY = 6.4;
export const NEAR = 0.5;

/** Metres to the right, up and away from the eye of a free camera. */
export const toEye = (
  { eye, right, up, back }: OrbitView,
  x: number,
  y: number,
  z: number,
): Vec3 => {
  const [a, b, c] = [x - eye[0], y - eye[1], z - eye[2]];
  return [
    a * right[0] + b * right[1] + c * right[2],
    a * up[0] + b * up[1] + c * up[2],
    -(a * back[0] + b * back[1] + c * back[2]),
  ];
};

/** Pixels of a point on the stage. */
export const projectStage = (
  x: number,
  y: number,
  z: number,
  lens: Lens,
): [number, number] => {
  if (lens.orbit) {
    const [a, b, away] = toEye(lens.orbit, x, y, z);
    const size = lens.orbit.focal / Math.max(NEAR, away);
    return [lens.orbit.centreX + a * size, lens.orbit.centreY - b * size];
  }
  const centre = (lens.width / 2 - lens.originX) / lens.scale;
  const near = CAMERA_AWAY / (CAMERA_AWAY - z);
  return [
    lens.width / 2 + (x - centre) * near * lens.scale,
    lens.groundY - (CAMERA_HEIGHT + (y - CAMERA_HEIGHT) * near) * lens.scale,
  ];
};

/** Pixels of a point in a fighter's own space, through the same camera as the 3D picture. */
export const projectPoint = (
  [px, py, pz]: Vec3,
  person: { x: number; depth: number; face: 1 | -1 },
  lens: Lens,
): [number, number] =>
  projectStage(
    person.x + px * person.face,
    py,
    pz * person.face - person.depth,
    lens,
  );
