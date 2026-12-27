/** The four directions of a d-pad: right, left, up (away from the player) and down. */
export const ARMS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;
export type Arm = (typeof ARMS)[number];
const ARM_ON = 0.35;

/** The arms that are down while the pad leans that way. A diagonal has two. */
export const pressedArms = ([x, y]: readonly [number, number]): Arm[] =>
  ARMS.filter(([dx, dy]) => x * dx + y * dy > ARM_ON);
