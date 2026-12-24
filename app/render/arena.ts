import type { Side } from '@/types/input'
import type { FighterView } from '@/engine/simulation/fighterActor'
import type { StageLimits } from '@/engine/simulation/fighterSim'
import type { Verdict } from '@/types/result'
import { jointsOf, solveBody, type Body, type Joint } from '@/engine/simulation/skeleton'
import { LIMB_JOINTS, STRIKES, strikePath, strikePower, type Strike } from '@/engine/simulation/strikes'
import { drawFighter, GHOST_PALETTE, PARTNER_PALETTE, PLAYER_PALETTE } from './fighter'
import type { FighterStage, Role, StagePerson } from './fighter/fighterStage'
import { projectPoint, type Lens } from './fighter/lens'
import { LEFT_COLOR, RIGHT_COLOR } from './fighter/outfits'
import { STAGE_ART, type Stage, type StageId, type StageView } from './stages'

export const QUALITIES = ['low', 'medium', 'high'] as const
export type Quality = (typeof QUALITIES)[number]

export interface ArenaSettings {
  stage: StageId
  quality: Quality
  zoom: number
  brightness: number
  isCameraFixed: boolean
  hasParticles: boolean
  hasShake: boolean
  hasGrid: boolean
  hasTrails: boolean
  /** Colour, trail and name on the hand or leg that attacks. */
  hasLimbMarks: boolean
  ghostOpacity: number
  isMotionReduced: boolean
}

export interface ArenaTag {
  text: string
  hand?: 'L' | 'R'
}

export interface ArenaScene {
  side: Side
  me: FighterView
  partner: { view: FighterView; x: number } | null
  ghost: FighterView | null
  /** Draw the ghost as the main fighter, for demos. */
  isDemo: boolean
  limits: StageLimits | null
  tags: ArenaTag[]
  /** Set for a few frames after an electric. */
  strike: { verdict: Verdict; at: number } | null
  wallHitAt: number
  /** Pixels of floor to keep free under the feet. */
  floorRoom: number
}

interface Puff {
  x: number
  bornAt: number
  drift: number
  rise: number
  size: number
}

interface Trail {
  view: FighterView
  bornAt: number
}

const QUALITY_RATIO: Record<Quality, number> = { low: 1, medium: 1.5, high: 2 }
/** Metres that a full sidestep goes toward the background. */
const LANE_DEPTH = 0.95
const PALETTES = { hero: PLAYER_PALETTE, partner: PARTNER_PALETTE, ghost: GHOST_PALETTE, trail: GHOST_PALETTE } as const

type StageModule = typeof import('./fighter/fighterStage')
let stageModule: Promise<StageModule> | null = null
/** The 3D part is only loaded when a stage needs it. */
const loadStage = (): Promise<StageModule> => (stageModule ??= import('./fighter/fighterStage'))

/** Everyone on the stage with solved bones, ready to be drawn in either way. */
interface Person extends StagePerson {
  view: FighterView
  joints: Record<Joint, [number, number, number]>
}

const TRAIL_MS = 190
const TRAIL_GAP_MS = 80
/** How long the name of an attack can still be read after it is over. */
const NAME_STAYS_MS = 650
const DASHES = new Set(['backdash', 'dash', 'crouchDash'])

/** Draws the training stage. It reads a scene and keeps only short-lived effects of its own. */
export class ArenaRenderer {
  private readonly c: CanvasRenderingContext2D
  private readonly backdrop = document.createElement('canvas')
  private backdropKey = ''
  private camera = 0
  private isCameraSet = false
  private puffs: Puff[] = []
  private trails: Trail[] = []
  private lastDash = ''
  private limbName: { strike: Strike; at: [number, number, number]; seen: number } | null = null
  private lastNow = 0
  private fighters: FighterStage | null = null
  private canDraw3d = true
  private isLoading = false
  private isGone = false
  private readonly bodies = new WeakMap<FighterView['pose'], Body>()

  constructor(private readonly canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d', { alpha: false })
    if (!context) throw new Error('This browser cannot draw the arena')
    this.c = context
  }

  render(scene: ArenaScene, settings: ArenaSettings, now: number): void {
    const { c, canvas } = this
    const width = canvas.clientWidth
    const height = canvas.clientHeight
    if (!width || !height) return
    const ratio = Math.min(QUALITY_RATIO[settings.quality], window.devicePixelRatio || 1)
    this.fit(width, height, ratio)
    const elapsed = Math.min(100, now - this.lastNow)
    this.lastNow = now

    const stage = STAGE_ART[settings.stage]
    const facing: 1 | -1 = scene.side === 'p1' ? 1 : -1
    const ground = Math.min(height * 0.88, height - scene.floorRoom)
    const scale = Math.min(height * 0.41, width / 2.4, ground / 2.02) * settings.zoom
    const horizon = ground - height * 0.17
    const half = width / scale / 2
    this.follow(scene, settings, half, elapsed)
    const camera = this.camera * facing
    const screenX = (metres: number): number => width / 2 + (metres * facing - camera) * scale
    const lens: Lens = { width, height, ratio, scale, originX: width / 2 - camera * scale, groundY: ground }

    c.setTransform(ratio, 0, 0, ratio, 0, 0)
    const shake = this.shakeOffset(scene, settings, now)
    if (shake) c.translate(shake, shake * 0.6)
    this.drawBackdrop(stage, settings, width, height, horizon, scale, camera, ratio)
    this.drawFloor(stage, settings, scene, width, height, horizon, ground, scale, camera, facing)

    const away: 1 | -1 = facing === 1 ? -1 : 1
    const heroView = scene.isDemo && scene.ghost ? scene.ghost : scene.me
    const hero = this.person('hero', heroView, heroView.x, facing, facing, settings)
    const partner = scene.partner ? this.person('partner', scene.partner.view, scene.partner.x, away, facing, settings) : null
    const ghost = scene.ghost && !scene.isDemo ? this.person('ghost', scene.ghost, scene.ghost.x, facing, facing, settings) : null
    const solid = partner ? [partner, hero] : [hero]
    if (settings.quality !== 'low') this.start3d()

    if (settings.quality === 'high') this.drawMood(stage, scene.limits !== null, lens, hero, horizon)
    this.addEffects(heroView, settings, now)
    this.drawWalls(stage, scene, width, height, horizon, scale, facing, screenX, now)
    if (this.trails.length) this.drawTrails(facing, lens, settings, now)
    if (ghost) {
      c.globalAlpha = settings.ghostOpacity
      this.drawPeople([ghost], lens, settings, now)
      c.globalAlpha = 1
    }
    if (settings.hasLimbMarks) for (const person of ghost ? [ghost, hero] : [hero]) this.drawSwing(person, lens, person === ghost ? settings.ghostOpacity * 0.6 : 1)
    this.drawPeople(solid, lens, settings, now)
    this.drawPuffs(stage, screenX, ground, scale, now)
    if (partner) this.drawTags(scene, partner, lens)
    this.drawStrike(scene, settings, hero, lens, now)
    if (settings.hasLimbMarks) this.drawLimbName(hero, lens, now)
    if (settings.hasParticles && !settings.isMotionReduced) this.drawWeather(stage, width, height, camera * scale, now)
  }

  /** Frees the 3D part. The canvas itself needs no clean-up. */
  dispose(): void {
    this.isGone = true
    this.fighters?.dispose()
    this.fighters = null
  }

  private start3d(): void {
    if (this.fighters || this.isLoading || !this.canDraw3d) return
    this.isLoading = true
    void loadStage().then(({ FighterStage: Made, canUseWebGl }) => {
      if (this.isGone) return
      if (canUseWebGl()) this.fighters = new Made()
      else this.canDraw3d = false
    }, () => (this.canDraw3d = false)).finally(() => (this.isLoading = false))
  }

  private person(role: Role, view: FighterView, x: number, face: 1 | -1, facing: 1 | -1, settings: ArenaSettings): Person {
    let body = this.bodies.get(view.pose)
    if (!body) {
      body = solveBody(view.pose)
      this.bodies.set(view.pose, body)
    }
    const strike = STRIKES[view.action]
    const power = strike && settings.hasLimbMarks ? strikePower(strike, view.actionFrame) : 0
    const glow = (['handL', 'handR', 'legL', 'legR'] as const).map((limb) => (strike?.limbs.includes(limb) ? power : 0)) as [number, number, number, number]
    return { role, view, pose: view.pose, body, joints: jointsOf(body), x: x * facing, depth: view.z * LANE_DEPTH, face, glow }
  }

  /** Light that falls on the floor around the player, a shine from the back and darker corners. */
  private drawMood(stage: Stage, hasWalls: boolean, lens: Lens, hero: Person, horizon: number): void {
    const { c } = this
    const { width, height, groundY, scale } = lens
    const shine = c.createLinearGradient(0, horizon, 0, height)
    shine.addColorStop(0, stage.label)
    shine.addColorStop(0.55, 'transparent')
    c.globalAlpha = 0.16
    c.fillStyle = shine
    c.fillRect(-20, horizon + 2, width + 40, height - horizon)
    const [x] = projectPoint([0, 0, 0], hero, lens)
    c.save()
    c.translate(x, groundY)
    c.scale(1, 0.2)
    const pool = c.createRadialGradient(0, 0, 0, 0, 0, scale * 2.6)
    pool.addColorStop(0, '#fff4e0')
    pool.addColorStop(1, 'transparent')
    c.globalAlpha = 0.17
    c.fillStyle = pool
    c.fillRect(-scale * 3, -scale * 3, scale * 6, scale * 6)
    c.restore()
    const corners = c.createRadialGradient(width / 2, height * 0.55, Math.min(width, height) * 0.45, width / 2, height * 0.55, Math.hypot(width, height) * 0.58)
    corners.addColorStop(0, 'transparent')
    corners.addColorStop(1, '#05070b')
    c.globalAlpha = hasWalls ? 0.45 : 0.6
    c.fillStyle = corners
    c.fillRect(-20, -20, width + 40, height + 40)
    c.globalAlpha = 1
  }

  private drawPeople(people: readonly Person[], lens: Lens, settings: ArenaSettings, now: number): void {
    const { c, fighters } = this
    if (settings.quality !== 'low' && fighters && !fighters.isLost) return fighters.draw(people, lens, c, settings.stage, settings.quality, settings.brightness, now)
    for (const person of people) {
      const shown = Object.fromEntries(Object.entries(person.joints).map(([name, point]) => [name, projectPoint(point, person, lens)])) as unknown as Record<Joint, [number, number]>
      if (person.role === 'hero' || person.role === 'partner') {
        const [x, y] = projectPoint([person.joints.hips[0], 0, 0], person, lens)
        c.fillStyle = 'rgba(8,8,14,.42)'
        c.beginPath()
        c.ellipse(x, y + 3, 0.5 * lens.scale, 0.06 * lens.scale, 0, 0, Math.PI * 2)
        c.fill()
      }
      drawFighter(c, shown, lens.scale, person.face, PALETTES[person.role])
    }
  }

  /** The path of the attacking hand or leg, as a bright ribbon behind the fighter. */
  private drawSwing(person: Person, lens: Lens, strength: number): void {
    const { c } = this
    const { action, actionFrame } = person.view
    const strike = STRIKES[action]
    if (!strike) return
    const age = Math.max(0, actionFrame - strike.hit - 1) / 7
    if (age >= 1) return
    for (const limb of strike.limbs) {
      const path = strikePath(action, actionFrame, limb).map(({ tip, inner }) => ({ tip: projectPoint(tip, person, lens), inner: projectPoint(inner, person, lens) }))
      if (path.length < 3) continue
      c.fillStyle = limb.endsWith('L') ? LEFT_COLOR : RIGHT_COLOR
      for (let index = 1; index < path.length; index++) {
        const [a, b] = [path[index - 1], path[index]]
        const share = index / (path.length - 1)
        c.globalAlpha = strength * (1 - age) * 0.62 * share ** 1.6
        c.beginPath()
        c.moveTo(...a.tip)
        c.lineTo(...b.tip)
        c.lineTo(b.tip[0] + (b.inner[0] - b.tip[0]) * 0.5, b.tip[1] + (b.inner[1] - b.tip[1]) * 0.5)
        c.lineTo(a.tip[0] + (a.inner[0] - a.tip[0]) * 0.5, a.tip[1] + (a.inner[1] - a.tip[1]) * 0.5)
        c.closePath()
        c.fill()
      }
    }
    c.globalAlpha = 1
  }

  /** The button and the name of the hand or leg, right where it hits. It stays a moment longer than the attack, so there is time to read it. */
  private drawLimbName(person: Person, lens: Lens, now: number): void {
    const { c } = this
    const current = STRIKES[person.view.action]
    const frame = person.view.actionFrame
    if (current && frame > 0) {
      const tip = person.joints[LIMB_JOINTS[current.limbs[0]].tip]
      const isOut = frame > current.hit && this.limbName?.strike === current
      this.limbName = { strike: current, at: isOut ? this.limbName!.at : tip, seen: now }
    }
    if (!this.limbName || now - this.limbName.seen > NAME_STAYS_MS) return
    const { strike, at, seen } = this.limbName
    const [x, y] = projectPoint(at, person, lens)
    const size = Math.max(18, Math.min(28, lens.height * 0.064))
    c.globalAlpha = Math.min(1, (NAME_STAYS_MS - (now - seen)) / 180)
    c.font = `700 ${size}px "Saira Condensed", sans-serif`
    c.textAlign = 'left'
    c.textBaseline = 'middle'
    const badge = size * 1.45
    const badges = strike.button.split('+')
    const words = c.measureText(strike.name).width
    const width = badge * badges.length + words + size * 1.1
    const left = Math.max(6, Math.min(lens.width - width - 6, x - width / 2 + person.face * lens.scale * 0.16))
    const top = Math.max(50, Math.min(lens.height - badge - 6, y - lens.scale * 0.27 - badge))
    c.fillStyle = 'rgba(13,17,22,.88)'
    c.beginPath()
    c.roundRect(left, top, width, badge, 5)
    c.fill()
    badges.forEach((button, index) => {
      c.fillStyle = button === '1' || button === '3' ? LEFT_COLOR : RIGHT_COLOR
      c.beginPath()
      c.roundRect(left + index * badge, top, badge, badge, 5)
      c.fill()
      c.fillStyle = '#fff'
      c.textAlign = 'center'
      c.fillText(button, left + (index + 0.5) * badge, top + badge / 2 + 1)
    })
    c.textAlign = 'left'
    c.fillStyle = '#fff'
    c.fillText(strike.name, left + badge * badges.length + size * 0.5, top + badge / 2 + 1)
    c.textBaseline = 'alphabetic'
    c.globalAlpha = 1
  }

  private fit(width: number, height: number, ratio: number): void {
    const { canvas } = this
    const w = Math.round(width * ratio)
    const h = Math.round(height * ratio)
    if (canvas.width === w && canvas.height === h) return
    canvas.width = w
    canvas.height = h
    this.backdropKey = ''
  }

  private follow(scene: ArenaScene, settings: ArenaSettings, half: number, elapsed: number): void {
    const hero = scene.isDemo && scene.ghost ? scene.ghost : scene.me
    const partnerX = scene.partner ? Math.min(scene.partner.x, hero.x + half * 1.3) : hero.x + 0.8
    let target = (hero.x + partnerX) / 2
    if (settings.isCameraFixed) target = scene.limits ? (scene.limits.back + scene.limits.front) / 2 : 0
    if (scene.limits) {
      const low = scene.limits.back - 1.5 + half
      const high = scene.limits.front + 2.6 - half
      target = low > high ? (low + high) / 2 : Math.max(low, Math.min(high, target))
    }
    const isJump = !this.isCameraSet || Math.abs(target - this.camera) > 3
    this.camera = isJump ? target : this.camera + (target - this.camera) * Math.min(1, elapsed / 90)
    this.isCameraSet = true
  }

  /** The scenery is redrawn only when the camera has moved, which keeps idle frames cheap. */
  private drawBackdrop(stage: Stage, settings: ArenaSettings, width: number, height: number, horizon: number, scale: number, camera: number, ratio: number): void {
    const step = settings.quality === 'low' ? 3 : 0.5
    const snapped = (Math.round((camera * scale) / step) * step) / scale
    const key = [settings.stage, settings.quality, width, height, scale.toFixed(1), snapped.toFixed(4), settings.brightness, ratio].join()
    if (key !== this.backdropKey) {
      this.backdropKey = key
      // On high the scenery is a little out of focus, like behind a real camera, so the fighters stand out.
      const size = settings.quality === 'low' ? 0.75 : settings.quality === 'high' ? 0.5 : ratio
      const w = Math.round(width * size)
      const h = Math.round(horizon * size) + 2
      if (this.backdrop.width !== w || this.backdrop.height !== h) {
        this.backdrop.width = w
        this.backdrop.height = h
      }
      const context = this.backdrop.getContext('2d', { alpha: false })
      if (!context) return
      context.setTransform(size, 0, 0, size, 0, 0)
      const view: StageView = {
        c: context, width, height, horizon, scale, camera: snapped, isDetailed: settings.quality !== 'low',
        repeat: (parallax, every, draw) => {
          const offset = snapped * scale * parallax
          const pitch = every * scale
          for (let index = Math.floor(offset / pitch) - 1; index * pitch - offset < width + pitch; index++) draw(index * pitch - offset, index)
        },
      }
      stage.paint(view)
      if (settings.brightness < 1) {
        context.globalAlpha = 1 - settings.brightness
        context.fillStyle = '#07080c'
        context.fillRect(0, 0, width, horizon + 2)
        context.globalAlpha = 1
      }
    }
    this.c.drawImage(this.backdrop, 0, 0, width, this.backdrop.height / (this.backdrop.width / width))
  }

  private drawFloor(stage: Stage, settings: ArenaSettings, scene: ArenaScene, width: number, height: number, horizon: number, ground: number, scale: number, camera: number, facing: 1 | -1): void {
    const { c } = this
    const fill = c.createLinearGradient(0, horizon, 0, height)
    fill.addColorStop(0, stage.floor[0])
    fill.addColorStop(1, stage.floor[1])
    c.fillStyle = fill
    c.fillRect(-20, horizon, width + 40, height - horizon + 20)
    c.fillStyle = stage.edge
    c.fillRect(-20, horizon, width + 40, 2)
    if (!settings.hasGrid) return
    const from = Math.floor(camera - width / scale) - 1
    const to = Math.ceil(camera + width / scale) + 1
    const project = (metres: number, spread: number): number => width / 2 + (metres - camera) * scale * spread
    c.strokeStyle = stage.line
    c.lineWidth = 1.25
    c.beginPath()
    for (let metre = from; metre < to; metre++) {
      c.moveTo(project(metre, 0.8), horizon)
      c.lineTo(project(metre, 1.16), height)
    }
    for (const y of [horizon + (ground - horizon) * 0.35, ground + (height - ground) * 0.45]) {
      c.moveTo(0, y)
      c.lineTo(width, y)
    }
    c.stroke()
    c.fillStyle = stage.label
    c.globalAlpha = 0.85
    c.font = '600 13px Saira, sans-serif'
    c.textAlign = 'center'
    for (let metre = from; metre < to; metre++) {
      const own = metre * facing
      const isInside = !scene.limits || (own >= scene.limits.back && own <= scene.limits.front)
      if (own % 2 === 0 && isInside) c.fillText(`${Math.abs(own)} m`, project(metre, 1.06), ground + 20)
    }
    c.globalAlpha = 1
  }

  private drawWalls(
    stage: Stage, scene: ArenaScene, width: number, height: number, horizon: number, scale: number, facing: 1 | -1, screenX: (metres: number) => number, now: number,
  ): void {
    if (!scene.limits) return
    const { c } = this
    const isHit = now - scene.wallHitAt < 260
    for (const [metres, name] of [[scene.limits.back - 0.55, 'Back wall'], [scene.limits.front + 1.7, 'Front wall']] as const) {
      const outward = (name === 'Back wall' ? -1 : 1) * facing
      const x = screenX(metres)
      if (x < -width || x > width * 2) continue
      const depth = 0.36 * scale
      c.fillStyle = stage.wall[0]
      c.fillRect(outward > 0 ? x : x - width * 2, -20, width * 2, height + 40)
      c.fillStyle = isHit ? stage.wall[2] : stage.wall[1]
      c.beginPath()
      c.moveTo(x, horizon)
      c.lineTo(x, -20)
      c.lineTo(x + outward * depth, -20)
      c.lineTo(x + outward * depth, height + 20)
      c.lineTo(x - outward * 0.12 * scale, height + 20)
      c.closePath()
      c.fill()
      c.fillStyle = stage.wall[2]
      c.fillRect(x + outward * depth * 0.5 - 1.5, height * 0.1, 3, height * 0.55)
      c.save()
      c.translate(x + outward * depth * 1.75, height * 0.42)
      c.rotate(-Math.PI / 2)
      c.font = '600 17px "Saira Condensed", sans-serif'
      c.textAlign = 'center'
      c.fillText(name, 0, 6)
      c.restore()
    }
  }

  private addEffects(hero: FighterView, settings: ArenaSettings, now: number): void {
    if (settings.isMotionReduced) {
      this.puffs = []
      this.trails = []
      return
    }
    const isDash = DASHES.has(hero.action)
    const key = isDash && hero.actionFrame <= 2 ? hero.action : ''
    if (key && key !== this.lastDash && settings.hasParticles) {
      const away = hero.action === 'backdash' ? 1 : -1
      for (let index = 0; index < 7; index++) {
        this.puffs.push({ x: hero.x + away * 0.3, bornAt: now, drift: away * (0.0004 + 0.0002 * (index % 4)), rise: 0.0002 + 0.00012 * index, size: 0.05 + 0.012 * (index % 3) })
      }
    }
    this.lastDash = isDash ? hero.action : ''
    if (isDash && settings.hasTrails && settings.quality === 'high') {
      const last = this.trails[this.trails.length - 1]
      if (!last || now - last.bornAt > TRAIL_GAP_MS) this.trails.push({ view: hero, bornAt: now })
    }
    this.puffs = this.puffs.filter((puff) => now - puff.bornAt < 380)
    this.trails = this.trails.filter((trail) => now - trail.bornAt < TRAIL_MS)
  }

  private drawTrails(facing: 1 | -1, lens: Lens, settings: ArenaSettings, now: number): void {
    const { c } = this
    for (const trail of this.trails) {
      c.globalAlpha = 0.2 * (1 - (now - trail.bornAt) / TRAIL_MS)
      this.drawPeople([this.person('trail', trail.view, trail.view.x, facing, facing, { ...settings, hasLimbMarks: false })], lens, settings, now)
    }
    c.globalAlpha = 1
  }

  private drawPuffs(stage: Stage, screenX: (metres: number) => number, ground: number, scale: number, now: number): void {
    const { c } = this
    c.fillStyle = stage.dust
    for (const puff of this.puffs) {
      const age = now - puff.bornAt
      c.globalAlpha = 0.45 * (1 - age / 380)
      c.beginPath()
      c.arc(screenX(puff.x + puff.drift * age), ground - puff.rise * age * scale, puff.size * scale * (1 + age / 260), 0, Math.PI * 2)
      c.fill()
    }
    c.globalAlpha = 1
  }

  private drawTags(scene: ArenaScene, partner: Person, lens: Lens): void {
    const { c } = this
    c.font = '700 20px "Saira Condensed", sans-serif'
    c.textAlign = 'center'
    scene.tags.forEach((tag, index) => {
      const [x, handY] = projectPoint(tag.hand ? partner.joints[`fist${tag.hand}`] : [0, 1.98, 0], partner, lens)
      const y = handY - (tag.hand ? 0.22 + index * 0.3 : 0) * lens.scale
      const width = Math.max(30, c.measureText(tag.text).width + 18)
      c.fillStyle = '#f4f7fb'
      c.beginPath()
      c.roundRect(x - width / 2, y - 14, width, 28, 5)
      c.fill()
      c.fillStyle = '#11141a'
      c.fillText(tag.text, x, y + 7)
    })
  }

  private drawStrike(scene: ArenaScene, settings: ArenaSettings, person: Person, lens: Lens, now: number): void {
    const hero = person.view
    const { width, height, scale } = lens
    const isElectricPose = hero.action === 'ewgf' && hero.isCharged && hero.actionFrame >= 6 && hero.actionFrame < 26
    if (!settings.hasParticles || !isElectricPose) return
    const { c } = this
    const isPerfect = scene.strike?.verdict === 'perfectElectric' && now - scene.strike.at < 900
    const [x, y] = projectPoint(person.joints.fistR, person, lens)
    const life = 1 - (hero.actionFrame - 6) / 20
    const main = isPerfect ? '#ffd25e' : '#8fd4ff'
    if (hero.actionFrame < 13 && !settings.isMotionReduced) {
      c.globalAlpha = 0.14 * life
      c.fillStyle = main
      c.fillRect(-20, -20, width + 40, height + 40)
    }
    const halo = c.createRadialGradient(x, y, 0, x, y, scale * 0.6)
    halo.addColorStop(0, main)
    halo.addColorStop(1, 'transparent')
    c.globalAlpha = 0.75 * life
    c.fillStyle = halo
    c.fillRect(x - scale, y - scale, scale * 2, scale * 2)
    c.lineJoin = 'miter'
    const seed = hero.actionFrame >> 1
    const random = (value: number): number => {
      const wave = Math.sin((value + seed * 17) * 91.7) * 4375.5
      return wave - Math.floor(wave)
    }
    for (let bolt = 0; bolt < (settings.quality === 'low' ? 5 : 9); bolt++) {
      const angle = random(bolt) * Math.PI * 2
      const reach = scale * (0.25 + 0.5 * random(bolt + 40)) * (0.6 + life * 0.5)
      c.globalAlpha = life
      c.strokeStyle = isPerfect && bolt % 2 ? '#8fd4ff' : bolt % 3 ? main : '#f2fbff'
      c.lineWidth = 1 + 2.4 * life * random(bolt + 9)
      c.beginPath()
      c.moveTo(x, y)
      for (let part = 1; part <= 4; part++) {
        const along = (reach * part) / 4
        const wobble = (random(bolt * 7 + part) - 0.5) * scale * 0.18 * (part < 4 ? 1 : 0)
        c.lineTo(x + Math.cos(angle) * along - Math.sin(angle) * wobble, y + Math.sin(angle) * along + Math.cos(angle) * wobble)
      }
      c.stroke()
    }
    c.globalAlpha = 1
  }

  private drawWeather(stage: Stage, width: number, height: number, offset: number, now: number): void {
    const { c } = this
    if (!stage.weather) return
    const seconds = now / 1000
    const wrap = (value: number, size: number): number => ((value % size) + size) % size
    const tints = { petals: '#ffd0c4', snow: '#ffffff', rain: '#b9cdf0', sparks: '#ffb648' }
    c.fillStyle = tints[stage.weather]
    c.strokeStyle = tints[stage.weather]
    c.lineWidth = 1
    const count = stage.weather === 'rain' ? 70 : stage.weather === 'sparks' ? 12 : 26
    if (stage.weather === 'rain') c.beginPath()
    for (let index = 0; index < count; index++) {
      const near = 0.5 + (index % 5) * 0.18
      if (stage.weather === 'rain') {
        const x = wrap(index * 173.3 - seconds * 60 * near - offset * near, width + 40) - 20
        const y = wrap(index * 97.7 + seconds * 900 * near, height)
        c.moveTo(x, y)
        c.lineTo(x - 2.5, y + 15 * near)
        continue
      }
      const isRising = stage.weather === 'sparks'
      const x = wrap(index * 173.3 + seconds * 18 * near - offset * near * 0.6 + Math.sin(seconds + index) * 14, width + 40) - 20
      const y = wrap(index * 97.7 + seconds * (isRising ? -44 : 30) * near, height)
      c.globalAlpha = isRising ? 0.5 * (y / height) : 0.7
      c.beginPath()
      if (stage.weather === 'petals') c.ellipse(x, y, 5 * near, 2.6 * near, seconds * near + index, 0, Math.PI * 2)
      else c.arc(x, y, (isRising ? 1.4 : 2.6) * near, 0, Math.PI * 2)
      c.fill()
    }
    if (stage.weather === 'rain') {
      c.globalAlpha = 0.35
      c.stroke()
    }
    c.globalAlpha = 1
  }

  private shakeOffset(scene: ArenaScene, settings: ArenaSettings, now: number): number {
    if (!settings.hasShake || settings.isMotionReduced || !scene.strike) return 0
    const age = now - scene.strike.at
    const isBig = scene.strike.verdict === 'electric' || scene.strike.verdict === 'perfectElectric'
    if (!isBig || age < 90 || age > 330) return 0
    return Math.sin(age * 0.09) * 5 * (1 - (age - 90) / 240)
  }
}
