import type { Joint, LimbSide } from '@/engine/simulation/skeleton'
import { HERO, LEFT_COLOR, PARTNER, RIGHT_COLOR, type Outfit } from './fighter/outfits'

export interface FlatPalette {
  skin: string
  skinShade: string
  leg: string
  legShade: string
  belt: string
  hair: string
  left: string
  right: string
}
const shaded = (colour: string, amount: number): string => `#${[1, 3, 5].map((at) => Math.round(parseInt(colour.slice(at, at + 2), 16) * amount).toString(16).padStart(2, '0')).join('')}`
const flat = ({ colors }: Outfit): FlatPalette => ({ skin: colors.skin, skinShade: shaded(colors.skin, 0.74), leg: colors.trousers, legShade: shaded(colors.trousers, 0.78), belt: colors.belt, hair: colors.hair, left: LEFT_COLOR, right: RIGHT_COLOR })
export const PLAYER_PALETTE = flat(HERO)
export const PARTNER_PALETTE = flat(PARTNER)
export const GHOST_PALETTE: FlatPalette = { skin: '#9be8f2', skinShade: '#5fb9c9', leg: '#6accdc', legShade: '#3d97a8', belt: '#e8fcff', hair: '#2f8596', left: '#a8e6ee', right: '#e8fcff' }

type Point = readonly [number, number]

/** The simple drawing for slow computers. It uses the same joints as the 3D fighter, so every pose is the same. */
export const drawFighter = (c: CanvasRenderingContext2D, joints: Record<Joint, Point>, scale: number, face: 1 | -1, palette: FlatPalette): void => {
  const disc = ([x, y]: Point, radius: number): void => {
    c.beginPath()
    c.arc(x, y, radius, 0, Math.PI * 2)
    c.fill()
  }
  /** A limb that narrows from one joint to the next. */
  const limb = (from: Point, to: Point, startWidth: number, endWidth: number, colour: string): void => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1
    const nx = -(to[1] - from[1]) / length
    const ny = (to[0] - from[0]) / length
    const a = (startWidth * scale) / 2
    const b = (endWidth * scale) / 2
    c.fillStyle = colour
    c.beginPath()
    c.moveTo(from[0] + nx * a, from[1] + ny * a)
    c.lineTo(to[0] + nx * b, to[1] + ny * b)
    c.lineTo(to[0] - nx * b, to[1] - ny * b)
    c.lineTo(from[0] - nx * a, from[1] - ny * a)
    c.closePath()
    c.fill()
    disc(from, a)
    disc(to, b)
  }
  const middle = (a: Point, b: Point, share: number): Point => [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share]
  const arm = (side: LimbSide, isNear: boolean): void => {
    const skin = isNear ? palette.skin : palette.skinShade
    const glove = side === 'L' ? palette.left : palette.right
    limb(joints[`shoulder${side}`], joints[`elbow${side}`], 0.16, 0.115, skin)
    limb(joints[`elbow${side}`], joints[`wrist${side}`], 0.11, 0.075, skin)
    limb(middle(joints[`elbow${side}`], joints[`wrist${side}`], 0.62), joints[`wrist${side}`], 0.1, 0.09, glove)
    limb(joints[`wrist${side}`], joints[`fist${side}`], 0.09, 0.12, glove)
  }
  const leg = (side: LimbSide, isNear: boolean): void => {
    const cloth = isNear ? palette.leg : palette.legShade
    const guard = side === 'L' ? palette.left : palette.right
    const shin = middle(joints[`knee${side}`], joints[`ankle${side}`], 0.55)
    limb(shin, joints[`ankle${side}`], 0.1, 0.085, guard)
    limb(joints[`ankle${side}`], joints[`toes${side}`], 0.1, 0.055, guard)
    limb(joints[`hip${side}`], joints[`knee${side}`], 0.24, 0.2, cloth)
    limb(joints[`knee${side}`], shin, 0.2, 0.22, cloth)
  }
  // The right side is close to the camera while the fighter looks right.
  const near: LimbSide = face === 1 ? 'R' : 'L'
  const far: LimbSide = near === 'R' ? 'L' : 'R'
  arm(far, false)
  leg(far, false)

  const { hips, neck, head, crown } = joints
  c.fillStyle = palette.skin
  c.beginPath()
  c.moveTo(hips[0] - 0.14 * scale, hips[1] - 0.02 * scale)
  c.quadraticCurveTo(hips[0] - 0.13 * scale, (hips[1] + neck[1]) / 2, Math.min(joints.shoulderL[0], joints.shoulderR[0]) - 0.02 * scale, Math.min(joints.shoulderL[1], joints.shoulderR[1]) - 0.03 * scale)
  c.lineTo(neck[0], neck[1] - 0.04 * scale)
  c.lineTo(Math.max(joints.shoulderL[0], joints.shoulderR[0]) + 0.02 * scale, Math.min(joints.shoulderL[1], joints.shoulderR[1]) - 0.03 * scale)
  c.quadraticCurveTo(hips[0] + 0.13 * scale, (hips[1] + neck[1]) / 2, hips[0] + 0.14 * scale, hips[1] - 0.02 * scale)
  c.closePath()
  c.fill()
  leg(near, true)
  limb([hips[0] - 0.12 * scale, hips[1] - 0.06 * scale], [hips[0] + 0.12 * scale, hips[1] - 0.06 * scale], 0.07, 0.07, palette.belt)
  limb(neck, head, 0.12, 0.1, palette.skinShade)
  const tilt = Math.atan2(crown[0] - neck[0], neck[1] - crown[1])
  c.save()
  c.translate((head[0] + crown[0]) / 2 - 0.05 * face * scale, (head[1] * 1.35 + crown[1] * 0.65) / 2)
  c.rotate(tilt * 0.5)
  c.fillStyle = palette.skin
  c.beginPath()
  c.ellipse(0, 0.02 * scale, 0.088 * scale, 0.115 * scale, 0, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = palette.hair
  c.beginPath()
  c.ellipse(-0.022 * face * scale, -0.05 * scale, 0.1 * scale, 0.075 * scale, -0.25 * face, 0, Math.PI * 2)
  c.fill()
  for (const [dx, dy] of [[-0.2, -0.06], [-0.17, -0.13], [-0.18, 0.0]] as const) {
    c.beginPath()
    c.moveTo(-0.02 * face * scale, -0.11 * scale)
    c.lineTo(dx * face * scale, dy * scale)
    c.lineTo(-0.07 * face * scale, 0.01 * scale)
    c.fill()
  }
  c.fillRect((face === 1 ? 0.04 : -0.08) * scale, -0.004 * scale, 0.04 * scale, 0.016 * scale)
  c.restore()
  arm(near, true)
}
