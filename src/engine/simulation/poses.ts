import type { ActionName } from './fighterSim'
import { ANKLE, AT, POSE_SIZE, type Pose } from './skeleton'

type Three = readonly [number, number, number]
/** Wrist x, y, z, then elbow out, palm down, wrist bent, hand open. */
type Arm = readonly [number, number, number, number?, number?, number?, number?]
/** A foot in the air: ankle x, y, z, toes to the left, toes down, knee out, follows the shin. */
type Leg = readonly number[]

interface Stance {
  hips: Three
  hipTurn: Three
  chest: Three
  head: Three
  armL: Arm
  armR: Arm
  legL: Leg
  legR: Leg
  gripL: number
  gripR: number
}

const RAD = Math.PI / 180
const BALL_AHEAD = 0.149
const BALL_BELOW = 0.044
/** A foot on the floor. x and z are the ankle with a flat sole. The heel comes up around the ball of the foot. */
const floor = (x: number, z: number, toes: number, heel = 0, knee = 0): Leg => {
  const [c, s] = [Math.cos(heel * RAD), Math.sin(heel * RAD)]
  const back = BALL_AHEAD - (BALL_AHEAD * c - BALL_BELOW * s)
  return [x + back * Math.cos(toes * RAD), ANKLE - BALL_BELOW + BALL_AHEAD * s + BALL_BELOW * c, z - back * Math.sin(toes * RAD), toes, heel, knee, 0]
}
const air = (x: number, y: number, z: number, toes: number, down: number, knee = 0, follow = 1): Leg => [x, y, z, toes, down, knee, follow]

const pack = (stance: Stance): Pose => {
  const pose = new Array<number>(POSE_SIZE).fill(0)
  const put = (offset: number, values: readonly (number | undefined)[]): void => values.forEach((value, index) => (pose[offset + index] = value ?? 0))
  put(AT.hips, stance.hips)
  put(AT.hipTurn, stance.hipTurn)
  put(AT.chestTurn, stance.chest)
  put(AT.headTurn, stance.head)
  put(AT.armL, stance.armL)
  put(AT.armR, stance.armR)
  put(AT.legL, stance.legL)
  put(AT.legR, stance.legR)
  pose[AT.gripL] = stance.gripL
  pose[AT.gripR] = stance.gripR
  return pose
}

const STAND: Stance = {
  hips: [-0.02, 0.905, 0.02], hipTurn: [-48, 2, 0], chest: [-42, 7, 0], head: [-8, 6, 0],
  armL: [0.44, 1.27, -0.12, 14, 25, 0, 0], armR: [0.24, 1.2, 0.12, 6, 20, 0, 0],
  legL: floor(0.24, -0.1, -14, 6), legR: floor(-0.3, 0.12, -62, 16, 6), gripL: 0, gripR: 0,
}
const from = (base: Stance, change: Partial<Stance>): Stance => ({ ...base, ...change })
const stand = (change: Partial<Stance>): Stance => from(STAND, change)

const CROUCH = stand({
  hips: [-0.06, 0.47, 0.02], hipTurn: [-46, 16, 0], chest: [-40, 30, 0], head: [-6, 4, 0],
  armL: [0.42, 0.88, -0.12, 14, 20], armR: [0.26, 0.82, 0.13, 10, 20],
  legL: floor(0.22, -0.13, -8, 4, 14), legR: floor(-0.26, 0.14, -52, 42, 18),
})
const LOW_GUARD = from(CROUCH, { hips: [-0.1, 0.46, 0.02], chest: [-34, 22, 0], head: [-4, 2, 0], armL: [0.36, 0.98, -0.05, 4, 0], armR: [0.3, 0.78, 0.08, 8, 0] })
const DIP = stand({ hips: [-0.03, 0.74, 0.02], hipTurn: [-46, 10, 0], chest: [-40, 18, 0], armL: [0.44, 1.12, -0.12, 14, 20], armR: [0.24, 1.04, 0.13, 8, 20], legL: floor(0.23, -0.11, -10, 4, 8), legR: floor(-0.29, 0.13, -58, 26, 10) })
const GUARD = stand({ hips: [-0.06, 0.885, 0.02], chest: [-34, 1, 0], head: [-4, 5, 0], armL: [0.34, 1.42, -0.08, 2, -10], armR: [0.24, 1.36, 0.08, 2, -10] })
const BLOCK = from(GUARD, { hips: [-0.13, 0.85, 0.02], hipTurn: [-40, -4, 0], chest: [-24, -7, 0], head: [-2, 10, 0], armL: [0.24, 1.46, -0.06, 0, -20], armR: [0.22, 1.38, 0.07, 0, -20], legR: floor(-0.38, 0.14, -58, 14, 6) })

// Backdash: the back foot reaches first, the front foot pushes and trails.
const BACK_PUSH = stand({ hips: [-0.1, 0.83, 0.02], hipTurn: [-52, -6, 0], chest: [-46, -4, 0], head: [-6, 4, 0], armL: [0.36, 1.2, -0.14, 16, 25], armR: [0.14, 1.1, 0.14, 14, 20], legL: floor(0.3, -0.1, -14, 30, 6), legR: air(-0.42, 0.16, 0.13, -60, 24, 8, 0), gripL: 1 })
const BACK_AIR = stand({ hips: [-0.09, 0.88, 0.02], hipTurn: [-54, -8, 0], chest: [-48, -7, 0], head: [-6, 4, 0], armL: [0.32, 1.24, -0.15, 20, 30], armR: [0.1, 1.12, 0.15, 18, 20], legL: air(0.3, 0.19, -0.1, -16, 36, 4, 0), legR: air(-0.5, 0.13, 0.13, -62, 20, 8, 0) })
const BACK_LAND = stand({ hips: [-0.12, 0.83, 0.02], hipTurn: [-50, 0, 0], chest: [-44, 4, 0], armL: [0.4, 1.17, -0.13, 16, 25], armR: [0.18, 1.09, 0.13, 10, 20], legL: air(0.2, 0.11, -0.1, -14, 12, 4, 0), legR: floor(-0.44, 0.13, -62, 12, 8), gripR: 0.7 })
const CANCEL = stand({ hips: [-0.1, 0.7, 0.02], hipTurn: [-50, 8, 0], chest: [-44, 16, 0], head: [-6, 4, 0], armL: [0.4, 1.08, -0.13, 16, 25], armR: [0.18, 1.0, 0.13, 12, 20], legL: floor(0.2, -0.1, -12, 8, 8), legR: floor(-0.38, 0.13, -60, 24, 12), gripR: 0.5 })

// Forward dash: a low lunge from the back foot.
const DASH_PUSH = stand({ hips: [0.1, 0.82, 0.02], hipTurn: [-42, 10, 0], chest: [-34, 21, 0], head: [-6, 6, 0], armL: [0.52, 1.2, -0.12, 14, 25], armR: [0.24, 1.1, 0.14, 14, 20], legL: air(0.42, 0.17, -0.1, -10, -6, 6, 0), legR: floor(-0.34, 0.12, -50, 46, 4), gripR: 1 })
const DASH_FLY = stand({ hips: [0.07, 0.86, 0.02], hipTurn: [-46, 8, 0], chest: [-38, 17, 0], head: [-6, 6, 0], armL: [0.5, 1.22, -0.12, 14, 25], armR: [0.24, 1.12, 0.14, 12, 20], legL: air(0.44, 0.11, -0.1, -12, 0, 6, 0), legR: air(-0.32, 0.22, 0.12, -56, 48, 6, 0) })
const DASH_LAND = stand({ hips: [0.02, 0.83, 0.02], hipTurn: [-48, 5, 0], chest: [-41, 12, 0], legL: floor(0.32, -0.1, -13, 0, 8), legR: air(-0.24, 0.15, 0.12, -60, 30, 6, 0), gripL: 0.7 })
const RUN = stand({ hips: [0, 0.89, 0], hipTurn: [-8, 12, 0], chest: [-6, 24, 0], head: [0, 8, 0], legL: floor(0.05, -0.09, 0), legR: floor(0.05, 0.09, 0) })

// Crouch dash: the body dives under and forward, then stays low.
const WAVE_DIP = stand({ hips: [0.02, 0.66, 0.02], hipTurn: [-54, 20, 0], chest: [-52, 34, 0], head: [-8, 8, 0], armL: [0.44, 0.98, -0.16, 22, 30], armR: [0.02, 0.86, 0.22, 24, 20], legL: air(0.4, 0.12, -0.12, -8, -4, 10, 0), legR: floor(-0.36, 0.14, -48, 40, 10), gripR: 1 })
const WAVE_LOW = stand({ hips: [0.05, 0.5, 0.03], hipTurn: [-62, 26, 0], chest: [-66, 42, 0], head: [-10, 6, 0], armL: [0.5, 0.74, -0.16, 28, 35], armR: [-0.08, 0.72, 0.26, 30, 10], legL: floor(0.42, -0.13, -6, 0, 12), legR: floor(-0.46, 0.15, -44, 52, 8), gripL: 0.5 })
const WAVE_END = stand({ hips: [0, 0.48, 0.02], hipTurn: [-54, 20, 0], chest: [-52, 34, 0], head: [-8, 4, 0], armL: [0.46, 0.84, -0.14, 20, 25], armR: [0.1, 0.78, 0.18, 18, 20], legL: floor(0.3, -0.13, -8, 2, 12), legR: floor(-0.32, 0.14, -48, 46, 14) })

const SIDE_OPEN = stand({ hips: [-0.02, 0.86, 0.02], hipTurn: [-38, 4, 0], chest: [-34, 9, 0] })
const SIDE_CROSS = stand({ hips: [0, 0.85, 0], hipTurn: [-20, 5, 0], chest: [-26, 10, 0], legL: air(0.16, 0.13, 0.02, -10, 12, 4, 0), legR: floor(-0.14, 0.06, -44, 14, 4) })
const HOP = stand({ hips: [0, 1.32, 0.02], hipTurn: [-40, 6, 0], chest: [-36, 12, 0], armL: [0.36, 1.62, -0.2, 30, 20], armR: [0.16, 1.54, 0.2, 30, 20], legL: air(0.26, 0.72, -0.1, -8, 28, 8, 0), legR: air(-0.16, 0.58, 0.12, -40, 46, 8, 0) })

// 1: the left hand, straight from the front shoulder.
const JAB_LOAD = stand({ hips: [-0.03, 0.885, 0.02], hipTurn: [-40, 2, 0], chest: [-28, 6, 0], armL: [0.3, 1.33, -0.14, 26, 40], armR: [0.26, 1.27, 0.12, 6, 0] })
const JAB = stand({ hips: [0.09, 0.885, 0.01], hipTurn: [-64, 6, 0], chest: [-82, 10, 0], head: [-14, 6, 0], armL: [0.86, 1.47, -0.06, 48, 92], armR: [0.2, 1.34, 0.1, 10, -10], legL: floor(0.34, -0.1, -20, 0, 6), legR: floor(-0.28, 0.12, -62, 34, 4) })
// 2: the right hand, thrown from the back hip with the whole body behind it.
const STRAIGHT_LOAD = stand({ hips: [-0.08, 0.87, 0.02], hipTurn: [-58, 0, 0], chest: [-66, 2, 0], head: [-10, 4, 0], armL: [0.4, 1.36, -0.1, 12, 10], armR: [-0.02, 1.24, 0.26, 30, 30] })
const STRAIGHT = stand({ hips: [0.14, 0.88, 0], hipTurn: [4, 9, 0], chest: [36, 15, 0], head: [6, 4, 0], armL: [0.24, 1.32, -0.18, 16, -20], armR: [0.92, 1.47, 0.02, 50, 92], legL: floor(0.34, -0.1, -8, 0, 8), legR: floor(-0.28, 0.13, -14, 46, 4) })
// 3: the left leg, chambered high and pushed through.
const KICK_L_CHAMBER = stand({ hips: [-0.14, 0.93, 0.03], hipTurn: [-46, -10, 0], chest: [-44, -8, 0], head: [-6, 4, 0], armL: [0.3, 1.32, -0.2, 20, 10], armR: [0.08, 1.26, 0.14, 8, 0], legL: air(0.2, 0.78, -0.1, 0, 24, 6), legR: floor(-0.24, 0.1, -74, 4, 4) })
const KICK_L = stand({ hips: [-0.12, 0.95, 0.03], hipTurn: [-66, -26, 0], chest: [-62, -32, 0], head: [-12, -2, 0], armL: [0.22, 1.2, -0.26, 30, 20], armR: [-0.16, 1.24, 0.16, 16, 0], legL: air(0.78, 1.22, -0.05, 0, 34, 6), legR: floor(-0.24, 0.1, -86, 12, 4) })
// 4: the right leg, swung around from behind to head height.
const KICK_R_LOAD = stand({ hips: [0.06, 0.9, 0], hipTurn: [-26, 0, 0], chest: [-46, 2, 0], armL: [0.36, 1.34, -0.16, 16, 10], armR: [0.14, 1.26, 0.18, 14, 10], legL: floor(0.26, -0.1, 14, 8, 8), legR: air(-0.26, 0.34, 0.22, -30, 40, 20) })
const KICK_R_CHAMBER = stand({ hips: [0.12, 0.96, -0.02], hipTurn: [20, -10, -16], chest: [-14, -12, -14], head: [0, 0, -6], armL: [0.28, 1.36, -0.2, 20, 10], armR: [0.02, 1.2, 0.3, 24, 20], legL: floor(0.26, -0.1, 52, 14, 6), legR: air(0.2, 0.98, 0.52, 0, 48, 46) })
const KICK_R = stand({ hips: [0.12, 0.99, -0.03], hipTurn: [58, -26, -22], chest: [16, -36, -14], head: [4, -10, -8], armL: [0.2, 1.26, -0.24, 26, 10], armR: [-0.26, 1.02, 0.34, 26, 30], legL: floor(0.26, -0.1, 78, 22, 6), legR: air(0.9, 1.53, 0.08, 0, 42, 40) })
const KICK_R_BACK = stand({ hips: [0.08, 0.93, -0.02], hipTurn: [16, -4, -6], chest: [-8, -4, -4], armL: [0.32, 1.32, -0.18, 18, 10], armR: [0.08, 1.2, 0.2, 18, 10], legL: floor(0.25, -0.1, 34, 10, 6), legR: air(0.2, 0.62, 0.24, -10, 40, 20) })

// The same four from a crouch
const LOW_PUNCH_L = from(CROUCH, { hips: [0.03, 0.47, 0.02], hipTurn: [-60, 18, 0], chest: [-80, 28, 0], armL: [0.86, 0.9, -0.07, 48, 92], armR: [0.24, 0.92, 0.12, 10, 0] })
const LOW_PUNCH_R = from(CROUCH, { hips: [0.06, 0.48, 0], hipTurn: [-4, 20, 0], chest: [32, 30, 0], armL: [0.26, 0.92, -0.16, 16, 0], armR: [0.9, 0.88, 0.02, 48, 92], legR: floor(-0.22, 0.14, -14, 50, 10) })
const LOW_KICK_L = from(CROUCH, { hips: [-0.16, 0.5, 0.03], hipTurn: [-66, -8, 0], chest: [-60, 2, 0], armL: [0.2, 0.94, -0.2, 24, 10], armR: [-0.06, 0.88, 0.2, 16, 10], legL: air(0.68, 0.2, -0.08, 0, 42, 4), legR: floor(-0.26, 0.12, -70, 34, 14) })
const LOW_KICK_R = from(CROUCH, { hips: [0.04, 0.52, 0], hipTurn: [34, -6, -10], chest: [6, 4, -6], armL: [0.26, 0.96, -0.2, 20, 10], armR: [-0.12, 0.86, 0.3, 26, 10], legL: floor(0.16, -0.12, 44, 30, 14), legR: air(0.84, 0.22, 0.08, 0, 44, 20) })
const LOW_KICK_R_LOAD = from(CROUCH, { hips: [0, 0.54, 0], hipTurn: [0, 4, 0], legL: floor(0.2, -0.12, 12, 14, 14), legR: air(0.02, 0.24, 0.4, -20, 40, 30) })

// Wind god fist: the right fist rises from the hip while the body stands up under it.
const RISE_LOAD_R = stand({ hips: [0.08, 0.56, 0.02], hipTurn: [-66, 14, 0], chest: [-84, 24, 6], head: [-10, 0, 0], armL: [0.44, 0.92, -0.14, 20, 10], armR: [-0.16, 0.66, 0.26, 10, -40], legL: floor(0.38, -0.12, -8, 0, 12), legR: floor(-0.32, 0.14, -46, 46, 8) })
const RISE_MID_R = stand({ hips: [0.13, 0.78, 0], hipTurn: [-22, 4, 0], chest: [-14, 6, 4], head: [-4, -2, 0], armL: [0.28, 1.1, -0.2, 20, 0], armR: [0.44, 1.1, 0.1, 4, -78], legL: floor(0.36, -0.11, -6, 4, 8), legR: floor(-0.22, 0.13, -30, 46, 6) })
const RISE_R = stand({ hips: [0.15, 0.965, -0.01], hipTurn: [14, -5, 0], chest: [34, -12, 4], head: [4, -14, 0], armL: [0.02, 1.12, -0.28, 26, 0], armR: [0.5, 1.92, 0.04, 8, -86, 6], legL: floor(0.32, -0.1, -4, 18, 4), legR: floor(-0.08, 0.13, -20, 56, 4) })
// Rising left fist: the mirror of it, from the front shoulder.
const RISE_LOAD_L = stand({ hips: [0.02, 0.58, 0.02], hipTurn: [-20, 16, 0], chest: [10, 24, -6], head: [0, 0, 0], armL: [0.12, 0.66, -0.3, 10, -40], armR: [0.34, 0.94, 0.12, 12, 0], legL: floor(0.34, -0.12, -8, 0, 12), legR: floor(-0.28, 0.14, -40, 42, 8) })
const RISE_L = stand({ hips: [0.12, 0.97, 0.01], hipTurn: [-72, -4, 0], chest: [-94, -11, -4], head: [-12, -14, 0], armL: [0.52, 1.93, -0.04, 8, -86, 6], armR: [-0.12, 1.12, 0.22, 24, 0], legL: floor(0.3, -0.1, -24, 14, 4), legR: floor(-0.2, 0.13, -60, 50, 4) })

// Hell sweep: a low turn on the left foot, the right heel cuts the legs away.
const SWEEP_LOAD = from(CROUCH, { hips: [0.08, 0.5, 0], hipTurn: [-100, 20, 0], chest: [-118, 26, 0], head: [-40, 6, 0], armL: [0.3, 0.76, -0.1, 24, 10], armR: [-0.16, 0.8, 0.12, 26, 10], legL: floor(0.24, -0.1, -40, 30, 12), legR: air(-0.42, 0.22, 0.1, -80, 20, 10) })
const SWEEP = from(CROUCH, { hips: [0.06, 0.46, 0], hipTurn: [44, -10, -10], chest: [20, 0, -8], head: [4, 8, 0], armL: [0.16, 0.86, -0.3, 34, 10], armR: [-0.36, 0.72, 0.24, 30, 20], legL: floor(0.12, -0.12, 56, 34, 16), legR: air(0.86, 0.15, 0.1, 0, 20, 14) })
const SWEEP_THROUGH = from(CROUCH, { hips: [0.06, 0.48, 0], hipTurn: [70, 4, 0], chest: [50, 12, 0], head: [10, 8, 0], armL: [0.1, 0.84, -0.3, 30, 10], armR: [0.2, 0.86, 0.28, 24, 20], legL: floor(0.12, -0.12, 70, 34, 16), legR: air(0.5, 0.19, -0.42, 60, 16, 12) })

const BOTH_LOAD = stand({ hips: [-0.06, 0.84, 0.02], hipTurn: [-20, 2, 0], chest: [-8, 0, 0], armL: [0.14, 1.12, -0.2, 26, 0], armR: [0.12, 1.12, 0.2, 26, 0] })
const BOTH = stand({ hips: [0.14, 0.85, 0.01], hipTurn: [-10, 12, 0], chest: [-4, 20, 0], head: [0, 2, 0], armL: [0.86, 1.32, -0.14, 30, 90], armR: [0.86, 1.28, 0.14, 30, 90], legL: floor(0.36, -0.1, -10, 0, 8), legR: floor(-0.26, 0.13, -36, 44, 4) })
const DOUBLE_KICK_LOAD = stand({ hips: [0, 1.02, 0.02], hipTurn: [-30, -10, 0], chest: [-28, 2, 0], armL: [0.26, 1.42, -0.24, 30, 20], armR: [0.06, 1.38, 0.26, 30, 20], legL: air(0.26, 0.62, -0.1, 0, 20, 8), legR: air(0.14, 0.56, 0.12, 0, 20, 8) })
const DOUBLE_KICK = stand({ hips: [0.02, 1.12, 0.02], hipTurn: [-34, -44, 0], chest: [-30, -40, 0], head: [-6, -6, 0], armL: [-0.02, 1.44, -0.36, 30, 20], armR: [-0.22, 1.3, 0.34, 30, 20], legL: air(0.88, 1.3, -0.09, 0, 10, 6), legR: air(0.86, 1.14, 0.09, 0, 10, 6) })
const GRAB = stand({ hips: [0.12, 0.86, 0.01], hipTurn: [-26, 10, 0], chest: [-16, 20, 0], head: [-4, 4, 0], armL: [0.72, 1.36, -0.16, 30, 30, 0, 1], armR: [0.7, 1.3, 0.14, 30, 30, 0, 1], legL: floor(0.38, -0.1, -12, 0, 8), legR: floor(-0.26, 0.13, -44, 40, 4) })
const HURT = stand({ hips: [-0.12, 0.86, 0.02], hipTurn: [-40, -8, 0], chest: [-26, -14, 4], head: [-30, -22, 10], armL: [0.3, 1.02, -0.26, 26, 20, 0, 0.6], armR: [0.02, 0.98, 0.26, 26, 20, 0, 0.6], legR: floor(-0.42, 0.14, -58, 20, 6) })
const TEAR = stand({ hips: [0.02, 0.86, 0.02], hipTurn: [-30, 4, 0], chest: [-22, 6, 0], armL: [0.42, 1.2, -0.4, 40, 20, 0, 0.3], armR: [0.4, 1.18, 0.42, 40, 20, 0, 0.3] })
const PARRY = from(DIP, { hips: [0.02, 0.6, 0.02], chest: [-24, 26, 0], armL: [0.5, 0.52, -0.1, 24, 60, 0, 1], armR: [0.46, 0.5, 0.16, 24, 60, 0, 1] })
const SWING_LOAD = stand({ hips: [-0.08, 0.86, 0.02], hipTurn: [-64, 0, 0], chest: [-82, 2, 0], head: [-10, 4, 0], armL: [0.36, 1.26, -0.14, 16, 10], armR: [-0.3, 1.3, 0.2, 50, 30] })
const SWING_MID = stand({ hips: [0.18, 0.79, 0], hipTurn: [8, 14, 0], chest: [40, 24, 0], head: [6, 0, 0], armL: [0.2, 1.14, -0.2, 20, 0], armR: [0.92, 1.12, 0.02, 40, 60], legL: floor(0.42, -0.1, -6, 0, 10), legR: floor(-0.28, 0.13, -16, 48, 4) })

const NAMED = {
  stand: STAND, crouch: CROUCH, lowGuard: LOW_GUARD, dip: DIP, guard: GUARD, block: BLOCK, backPush: BACK_PUSH, backAir: BACK_AIR, backLand: BACK_LAND, cancel: CANCEL,
  dashPush: DASH_PUSH, dashFly: DASH_FLY, dashLand: DASH_LAND, run: RUN, waveDip: WAVE_DIP, waveLow: WAVE_LOW, waveEnd: WAVE_END, sideOpen: SIDE_OPEN, sideCross: SIDE_CROSS, hop: HOP,
  jabLoad: JAB_LOAD, jab: JAB, straightLoad: STRAIGHT_LOAD, straight: STRAIGHT, kickLChamber: KICK_L_CHAMBER, kickL: KICK_L, kickRLoad: KICK_R_LOAD, kickRChamber: KICK_R_CHAMBER, kickR: KICK_R, kickRBack: KICK_R_BACK,
  lowPunchL: LOW_PUNCH_L, lowPunchR: LOW_PUNCH_R, lowKickL: LOW_KICK_L, lowKickR: LOW_KICK_R, lowKickRLoad: LOW_KICK_R_LOAD, riseLoadR: RISE_LOAD_R, riseMidR: RISE_MID_R, riseR: RISE_R, riseLoadL: RISE_LOAD_L, riseL: RISE_L,
  sweepLoad: SWEEP_LOAD, sweep: SWEEP, sweepThrough: SWEEP_THROUGH, bothLoad: BOTH_LOAD, both: BOTH, doubleKickLoad: DOUBLE_KICK_LOAD, doubleKick: DOUBLE_KICK, grab: GRAB, hurt: HURT, tear: TEAR, parry: PARRY, swingLoad: SWING_LOAD, swingMid: SWING_MID,
} satisfies Record<string, Stance>
type PoseName = keyof typeof NAMED
export const POSES = Object.fromEntries(Object.entries(NAMED).map(([name, stance]) => [name, pack(stance)])) as Record<PoseName, Pose>

type Keyframes = readonly (readonly [frame: number, pose: PoseName])[]

/** Each hit is fully stretched on its hit frame, so what you see matches what the trainer judges. */
export const KEYFRAMES: Partial<Record<ActionName, Keyframes>> = {
  crouch: [[0, 'dip'], [5, 'crouch']],
  lowGuard: [[0, 'dip'], [5, 'lowGuard']],
  rise: [[0, 'crouch'], [5, 'dip'], [10, 'stand']],
  dash: [[0, 'dip'], [4, 'dashPush'], [10, 'dashFly'], [16, 'dashLand'], [24, 'stand']],
  backdash: [[0, 'dip'], [3, 'backPush'], [8, 'backAir'], [14, 'backLand'], [26, 'stand']],
  cancel: [[0, 'backLand'], [3, 'cancel']],
  crouchDash: [[0, 'dip'], [4, 'waveDip'], [10, 'waveLow'], [16, 'waveLow'], [24, 'waveEnd']],
  dashCancel: [[0, 'waveEnd'], [6, 'dashFly'], [11, 'dashLand']],
  sidestep: [[0, 'sideOpen'], [6, 'sideCross'], [13, 'sideOpen'], [20, 'stand']],
  hop: [[0, 'dip'], [5, 'crouch'], [13, 'hop'], [22, 'dip'], [28, 'stand']],
  punchL: [[0, 'stand'], [4, 'jabLoad'], [9, 'jab'], [13, 'jab'], [26, 'stand']],
  punchR: [[0, 'stand'], [4, 'straightLoad'], [10, 'straight'], [15, 'straight'], [30, 'stand']],
  kickL: [[0, 'stand'], [7, 'kickLChamber'], [12, 'kickL'], [17, 'kickL'], [24, 'kickLChamber'], [34, 'stand']],
  kickR: [[0, 'stand'], [4, 'kickRLoad'], [9, 'kickRChamber'], [13, 'kickR'], [18, 'kickR'], [27, 'kickRBack'], [38, 'stand']],
  lowPunchL: [[0, 'crouch'], [4, 'crouch'], [9, 'lowPunchL'], [13, 'lowPunchL'], [26, 'crouch']],
  lowPunchR: [[0, 'crouch'], [4, 'crouch'], [10, 'lowPunchR'], [15, 'lowPunchR'], [30, 'crouch']],
  lowKickL: [[0, 'crouch'], [6, 'crouch'], [12, 'lowKickL'], [17, 'lowKickL'], [32, 'crouch']],
  lowKickR: [[0, 'crouch'], [6, 'lowKickRLoad'], [12, 'lowKickR'], [17, 'lowKickR'], [34, 'crouch']],
  bothPunch: [[0, 'stand'], [5, 'bothLoad'], [11, 'both'], [17, 'both'], [32, 'stand']],
  bothKick: [[0, 'dip'], [5, 'crouch'], [10, 'doubleKickLoad'], [15, 'doubleKick'], [21, 'doubleKick'], [28, 'doubleKickLoad'], [35, 'dip'], [42, 'stand']],
  wgf: [[0, 'waveLow'], [4, 'riseLoadR'], [8, 'riseMidR'], [12, 'riseR'], [21, 'riseR'], [33, 'dip'], [40, 'stand']],
  ewgf: [[0, 'waveLow'], [3, 'riseLoadR'], [7, 'riseMidR'], [10, 'riseR'], [20, 'riseR'], [30, 'dip'], [36, 'stand']],
  riseR: [[0, 'crouch'], [4, 'riseLoadR'], [8, 'riseMidR'], [13, 'riseR'], [21, 'riseR'], [34, 'dip'], [42, 'stand']],
  riseL: [[0, 'crouch'], [6, 'riseLoadL'], [14, 'riseL'], [23, 'riseL'], [38, 'dip'], [46, 'stand']],
  sweep: [[0, 'waveLow'], [7, 'sweepLoad'], [16, 'sweep'], [20, 'sweep'], [28, 'sweepThrough'], [40, 'crouch'], [49, 'stand']],
  block: [[0, 'guard'], [3, 'block'], [16, 'guard']],
  hurt: [[0, 'stand'], [3, 'hurt'], [13, 'hurt'], [26, 'stand']],
  reach: [[0, 'dip'], [5, 'grab'], [28, 'grab'], [34, 'stand']],
  swingMid: [[0, 'stand'], [9, 'swingLoad'], [16, 'swingMid'], [21, 'swingMid'], [38, 'stand']],
  swingLow: [[0, 'dip'], [8, 'lowKickRLoad'], [16, 'lowKickR'], [21, 'lowKickR'], [38, 'stand']],
  breakThrow: [[0, 'guard'], [4, 'block'], [11, 'tear'], [17, 'tear'], [30, 'stand']],
  parry: [[0, 'crouch'], [6, 'parry'], [15, 'parry'], [28, 'stand']],
}

/** Smooth through every key without swinging past it, so a held pose really holds. */
const fromKeyframes = (keys: Keyframes, at: number): Pose => {
  const last = keys.length - 1
  if (at <= keys[0][0]) return POSES[keys[0][1]]
  if (at >= keys[last][0]) return POSES[keys[last][1]]
  const index = keys.findIndex(([frame]) => frame > at) - 1
  const [t0, name0] = keys[index]
  const [t1, name1] = keys[index + 1]
  const [p0, p1] = [POSES[name0], POSES[name1]]
  const before = index > 0 ? keys[index - 1] : null
  const after = index + 1 < last ? keys[index + 2] : null
  const h = t1 - t0
  const t = (at - t0) / h
  const slopeAt = (left: number, right: number, hl: number, hr: number): number => (left * right <= 0 ? 0 : ((hl + hr) * 3) / ((2 * hr + hl) / left + (hr + 2 * hl) / right))
  return p0.map((value, slot) => {
    const slope = (p1[slot] - value) / h
    const m0 = before ? slopeAt((value - POSES[before[1]][slot]) / (t0 - before[0]), slope, t0 - before[0], h) : 0
    const m1 = after ? slopeAt(slope, (POSES[after[1]][slot] - p1[slot]) / (after[0] - t1), h, after[0] - t1) : 0
    const [t2, t3] = [t * t, t * t * t]
    return value * (2 * t3 - 3 * t2 + 1) + m0 * h * (t3 - 2 * t2 + t) + p1[slot] * (3 * t2 - 2 * t3) + m1 * h * (t3 - t2)
  })
}

/** The pose of an action at one of its frames, before anything is mixed in. */
export const keyedPose = (action: ActionName, at: number): Pose | null => {
  const keys = KEYFRAMES[action]
  return keys ? fromKeyframes(keys, at) : null
}

interface Gait {
  base: PoseName
  /** Metres for a left and a right step together. */
  cycle: number
  lift: number
  /** Part of the time that each foot is on the floor. */
  duty: number
  bob: number
}
const GAITS: Record<'walkF' | 'walkB' | 'run', Gait> = {
  walkF: { base: 'stand', cycle: 0.56, lift: 0.07, duty: 0.6, bob: 0.012 },
  walkB: { base: 'guard', cycle: 0.52, lift: 0.06, duty: 0.6, bob: 0.01 },
  run: { base: 'run', cycle: 1.9, lift: 0.36, duty: 0.38, bob: 0.05 },
}
/** The feet follow the distance, so a foot on the floor stays exactly where it is. */
const walk = (kind: keyof typeof GAITS, travelled: number): Pose => {
  const { base, cycle, lift, duty, bob } = GAITS[kind]
  const pose = [...POSES[base]]
  const step = (offset: number, shift: number): void => {
    const phase = (((travelled / cycle + shift) % 1) + 1) % 1
    const reach = (cycle * duty) / 2
    if (phase < duty) {
      pose[offset] += reach - phase * cycle
      if (kind === 'run') pose[offset + 4] += Math.max(0, phase / duty - 0.6) * 90
      return
    }
    const t = (phase - duty) / (1 - duty)
    pose[offset] += -reach + (3 * t * t - 2 * t * t * t) * reach * 2
    pose[offset + 1] += Math.sin(Math.PI * Math.min(1, t * 1.05)) * lift * (kind === 'run' ? 1.35 - t * 0.6 : 1)
    pose[offset + 4] += Math.sin(Math.PI * t) * (kind === 'run' ? 55 : 14)
  }
  step(AT.legL, 0)
  step(AT.legR, 0.5)
  const swing = Math.sin((travelled / cycle) * Math.PI * 2)
  pose[AT.hips + 1] += Math.abs(swing) * bob - bob / 2
  if (kind !== 'run') {
    pose[AT.chestTurn] += swing * 3
    return pose
  }
  pose[AT.hipTurn] += swing * 9
  pose[AT.chestTurn] -= swing * 16
  for (const [arm, sign, side] of [[AT.armL, 1, -1], [AT.armR, -1, 1]] as const) {
    pose[arm] = 0.2 - swing * sign * 0.3
    pose[arm + 1] = 1.17 - swing * sign * 0.13
    pose[arm + 2] = side * 0.2
    pose[arm + 3] = 14
  }
  return pose
}

const targetPose = (action: ActionName, actionFrame: number, frame: number, x: number, z: number): Pose => {
  if (action === 'walkF' || action === 'walkB' || action === 'run') return walk(action, x)
  if (action === 'sidewalk') return fromKeyframes([[0, 'sideOpen'], [1, 'sideCross'], [2, 'sideOpen']], Math.abs(z * 6 + actionFrame / 9) % 2)
  const keyframes = KEYFRAMES[action]
  if (keyframes) return fromKeyframes(keyframes, actionFrame)
  // Standing: the light bounce of someone who is ready to move.
  const pose = [...POSES.stand]
  const beat = Math.sin(frame * 0.118)
  const breath = Math.sin(frame * 0.118 - 0.9)
  pose[AT.hips + 1] += beat * 0.011 - 0.006
  pose[AT.hips] += Math.sin(frame * 0.059) * 0.012
  pose[AT.chestTurn + 1] += breath * 1.1
  pose[AT.chestTurn] += Math.sin(frame * 0.059) * 1.6
  for (const arm of [AT.armL, AT.armR]) {
    pose[arm + 1] += breath * 0.016
    pose[arm] += Math.sin(frame * 0.059 - 0.5) * 0.012
  }
  return pose
}

/** Frames until a new action has fully taken over. Attacks must be sharp, everything else flows. */
const TAKEOVER: Partial<Record<ActionName, number>> = {
  ewgf: 4, wgf: 4, riseR: 4, riseL: 5, punchL: 4, punchR: 4, kickL: 5, kickR: 5, lowPunchL: 4, lowPunchR: 4, lowKickL: 5, lowKickR: 5, bothPunch: 5, sweep: 6, crouchDash: 5, cancel: 4, backdash: 5, dash: 5, hurt: 3, block: 3, swingMid: 6, swingLow: 6, stand: 12, walkF: 9, walkB: 9,
}
const MAX_SLIP = 0.42

/** Keeps the pose continuous when one action cuts into another, without softening the action itself. */
export class Animator {
  pose: Pose = [...POSES.stand]
  previous: Pose = [...POSES.stand]
  private offset: Pose = new Array<number>(POSE_SIZE).fill(0)
  private length = 1
  private age = 1
  private action: ActionName = 'stand'
  private actionFrame = 0
  private x = 0
  /** How far each foot stays behind because it stands on the floor. */
  private slip = [0, 0]

  step(action: ActionName, actionFrame: number, frame: number, x: number, z: number): void {
    this.previous = this.pose
    const target = targetPose(action, actionFrame, frame, x, z)
    const moved = Math.abs(x - this.x) > 0.5 ? 0 : x - this.x
    this.x = x
    ;[AT.gripL, AT.gripR].forEach((grip, index) => {
      this.slip[index] = Math.max(-MAX_SLIP, Math.min(MAX_SLIP, (this.slip[index] - moved * target[grip]) * (1 - 0.3 * (1 - target[grip]))))
    })
    target[AT.legL] += this.slip[0]
    target[AT.legR] += this.slip[1]
    if (action !== this.action || actionFrame < this.actionFrame) {
      // What is left of the old movement fades out from here.
      this.offset = this.previous.map((value, index) => value - target[index])
      this.length = TAKEOVER[action] ?? 7
      this.age = 0
    }
    this.action = action
    this.actionFrame = actionFrame
    this.age++
    const t = Math.min(1, this.age / this.length)
    const left = 1 - t * t * (3 - 2 * t)
    this.pose = left > 0 ? target.map((value, index) => value + this.offset[index] * left) : target
  }

  /** Pose between two frames, for displays faster than 60 Hz. */
  at(fraction: number): Pose {
    return this.pose.map((value, index) => this.previous[index] + (value - this.previous[index]) * fraction)
  }
}
