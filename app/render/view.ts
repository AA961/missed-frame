import { CAMERA_AWAY, type Lens, type OrbitView } from "./fighter/lens";

export const CAMERA_IDS = [
  "side",
  "wide",
  "close",
  "feet",
  "upper",
  "angle",
  "front",
  "free",
] as const;
export type CameraId = (typeof CAMERA_IDS)[number];
export const CAMERA_NAMES: Record<CameraId, string> = {
  side: "Side",
  wide: "Wide",
  close: "Close-up",
  feet: "Footwork",
  upper: "Upper body",
  angle: "Three-quarter",
  front: "Front",
  free: "Free",
};

export interface CameraSettings {
  id: CameraId;
  /** Only for the free camera. Degrees around the fighter, 0 is the side view, and up. */
  yaw: number;
  pitch: number;
  zoom: number;
}
export const FREE_ZOOM = [0.6, 2.2] as const;
export const defaultCamera = (): CameraSettings => ({
  id: "side",
  yaw: 28,
  pitch: 9,
  zoom: 1,
});
export const cleanCamera = (saved: CameraSettings): CameraSettings => ({
  id: CAMERA_IDS.includes(saved.id) ? saved.id : "side",
  yaw: Number.isFinite(saved.yaw) ? saved.yaw : 28,
  pitch: Number.isFinite(saved.pitch)
    ? Math.min(PITCH_MOST, Math.max(PITCH_LEAST, saved.pitch))
    : 9,
  zoom: Number.isFinite(saved.zoom)
    ? Math.min(FREE_ZOOM[1], Math.max(FREE_ZOOM[0], saved.zoom))
    : 1,
});
export const PITCH_LEAST = -2;
export const PITCH_MOST = 62;

interface Framing {
  zoom: number;
  /** Height that stands in the middle of the picture. Null keeps the feet near the bottom. */
  middle: number | null;
}
const FRAMINGS: Record<CameraId, Framing> = {
  side: { zoom: 1, middle: null },
  wide: { zoom: 0.68, middle: null },
  close: { zoom: 1.32, middle: 1.06 },
  feet: { zoom: 1.85, middle: 0.46 },
  upper: { zoom: 1.75, middle: 1.36 },
  angle: { zoom: 1, middle: null },
  front: { zoom: 1, middle: null },
  free: { zoom: 1, middle: null },
};
const ORBITS: Partial<Record<CameraId, { yaw: number; pitch: number }>> = {
  angle: { yaw: 38, pitch: 10 },
  front: { yaw: 82, pitch: 6 },
};

/** The verdict and the score lie over the top of the stage, and no head should end up behind them. */
const HEADROOM = 62;
/** Metres a narrow screen shows at least: both fighters at the distance they start from. */
const NARROWEST = 3.3;
/** The height of the point the free camera turns around. */
const PIVOT = 0.95;
/** The painted scenery stands this many metres behind the fighters. */
const SCENERY_AWAY = 6;

/**
 * How far the camera steps aside, in metres of the stage, so the fighters stand beside a small view in a corner.
 * `covered` is its share of the width, negative at the left. Neither fighter leaves the picture for it.
 */
export const sideStep = (
  covered: number,
  half: number,
  facing: 1 | -1,
  camera: number,
  hero: number,
  partner: number,
): number => {
  const wanted = covered * half * facing;
  const free = half - 0.7 - (wanted > 0 ? camera - hero : partner - camera);
  return Math.sign(wanted) * Math.min(Math.abs(wanted), Math.max(0, free));
};

export interface Framed {
  lens: Lens;
  horizon: number;
  /** Metres the scenery is moved sideways when the camera walks around. */
  scenery: number;
}

/** Everything about one picture's camera. `centre` is the place on the stage in the middle, seen from the side. */
export const frameView = (
  camera: CameraSettings,
  size: { width: number; height: number; ratio: number },
  zoom: number,
  floorRoom: number,
  centre: number,
  facing: 1 | -1,
): Framed => {
  const { width, height, ratio } = size;
  const framing = FRAMINGS[camera.id];
  const usual = Math.min(height * 0.88, height - floorRoom);
  const scale =
    Math.min(
      height * 0.41,
      width / NARROWEST,
      (usual - Math.min(HEADROOM, height * 0.18)) / 1.94,
    ) *
    zoom *
    framing.zoom *
    (camera.id === "free" ? camera.zoom : 1);
  const orbit = camera.id === "free" ? camera : ORBITS[camera.id];
  const groundY =
    framing.middle === null ? usual : height * 0.5 + framing.middle * scale;
  const lens: Lens = {
    width,
    height,
    ratio,
    scale,
    originX: width / 2 - centre * scale,
    groundY,
  };
  if (!orbit) return { lens, horizon: groundY - height * 0.17, scenery: 0 };
  // Around the fighter it counts from the player's own side, so P1 and P2 see the same view.
  const yaw = orbit.yaw * facing * (Math.PI / 180);
  const pitch = orbit.pitch * (Math.PI / 180);
  const back = [
    Math.sin(yaw) * Math.cos(pitch),
    Math.sin(pitch),
    Math.cos(yaw) * Math.cos(pitch),
  ] as const;
  const view: OrbitView = {
    eye: [
      centre + back[0] * CAMERA_AWAY,
      PIVOT + back[1] * CAMERA_AWAY,
      back[2] * CAMERA_AWAY,
    ],
    back,
    right: [Math.cos(yaw), 0, -Math.sin(yaw)],
    up: [
      -Math.sin(yaw) * Math.sin(pitch),
      Math.cos(pitch),
      -Math.cos(yaw) * Math.sin(pitch),
    ],
    focal: scale * CAMERA_AWAY,
    centreX: width / 2,
    centreY: groundY - PIVOT * scale,
  };
  const flat = Math.hypot(back[0], back[2]) || 1;
  const wall = [
    centre - (back[0] / flat) * SCENERY_AWAY,
    0,
    -(back[2] / flat) * SCENERY_AWAY,
  ] as const;
  const rel = wall.map((value, axis) => value - view.eye[axis]);
  const dot = (axis: readonly number[]): number =>
    rel[0] * axis[0] + rel[1] * axis[1] + rel[2] * axis[2];
  const horizon =
    view.centreY - (dot(view.up) * view.focal) / Math.max(0.1, -dot(view.back));
  return {
    lens: { ...lens, orbit: view },
    horizon: Math.max(-height, Math.min(height * 1.5, horizon)),
    scenery: -yaw * SCENERY_AWAY,
  };
};
