import type { Vec3 } from '@/engine/hands/math3'

/** How metres become pixels, so 3D fighters stand exactly on the painted floor. */
export interface Lens {
  width: number
  height: number
  ratio: number
  /** Pixels for one metre at the line where the fighters stand. */
  scale: number
  /** Pixel position of metre 0 and of the floor line. */
  originX: number
  groundY: number
}

export const CAMERA_HEIGHT = 1.25
export const CAMERA_AWAY = 6.4

/** Pixels of a point in a fighter's own space, through the same camera as the 3D picture. */
export const projectPoint = ([px, py, pz]: Vec3, person: { x: number; depth: number; face: 1 | -1 }, lens: Lens): [number, number] => {
  const x = person.x + px * person.face
  const z = pz * person.face - person.depth
  const centre = (lens.width / 2 - lens.originX) / lens.scale
  const near = CAMERA_AWAY / (CAMERA_AWAY - z)
  return [lens.width / 2 + (x - centre) * near * lens.scale, lens.groundY - (CAMERA_HEIGHT + (py - CAMERA_HEIGHT) * near) * lens.scale]
}
