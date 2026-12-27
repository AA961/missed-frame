import type { Side } from "@/types/input";
import type { FighterView } from "@/engine/simulation/fighterActor";
import type { StageLimits } from "@/engine/simulation/fighterSim";
import type { Verdict } from "@/types/result";
import { jointsOf, solveBody, type Joint } from "@/engine/simulation/skeleton";
import {
  LIMB_JOINTS,
  STRIKES,
  strikePath,
  strikePower,
  type Strike,
} from "@/engine/simulation/strikes";
import {
  AVATARS,
  CLASSIC_PARTNER,
  colorsOf,
  GHOST_LOOK,
  isDrawn,
  type AvatarColors,
  type AvatarId,
  type FighterSettings,
} from "./avatars";
import { drawElectric } from "./electricalEffects";
import { drawFigure, type FigureJoints } from "./figure";
import type {
  FighterStage,
  Past,
  Role,
  StagePerson,
} from "./fighter/fighterStage";
import {
  NEAR,
  projectPoint,
  projectStage,
  toEye,
  type Lens,
} from "./fighter/lens";
import { LEFT_COLOR, RIGHT_COLOR } from "./fighter/outfits";
import { frameStats } from "./frameStats";
import {
  autoQuality,
  planGraphics,
  ratioFor,
  type GraphicsChoices,
  type GraphicsPlan,
  type Quality,
} from "./graphics";
import { STAGE_ART, type Stage, type StageId, type StageView } from "./stages";
import { frameView, type CameraSettings, sideStep } from "./view";

export interface ArenaSettings {
  stage: StageId;
  quality: Quality;
  zoom: number;
  brightness: number;
  isCameraFixed: boolean;
  hasParticles: boolean;
  hasShake: boolean;
  hasGrid: boolean;
  hasTrails: boolean;
  /** Colour, trail and name on the hand or leg that attacks. */
  hasLimbMarks: boolean;
  ghostOpacity: number;
  isMotionReduced: boolean;
  camera: CameraSettings;
  fighter: FighterSettings;
  graphics: GraphicsChoices;
}

export interface ArenaTag {
  text: string;
  hand?: "L" | "R";
}

export interface ArenaScene {
  side: Side;
  me: FighterView;
  partner: { view: FighterView; x: number } | null;
  ghost: FighterView | null;
  /** Draw the ghost as the main fighter, for demos. */
  isDemo: boolean;
  limits: StageLimits | null;
  tags: ArenaTag[];
  /** Set for a few frames after an electric. */
  strike: { verdict: Verdict; at: number } | null;
  wallHitAt: number;
  /** Pixels of floor to keep free under the feet. */
  floorRoom: number;
  /** Keeps the fighter in the middle, for a preview without an opponent. */
  isCentred?: boolean;
  /** Share of the width that a small view in a corner lies over, negative at the left. */
  covered?: number;
  /** Set while a replay is open: its own clock, and where both fighters were before. */
  replay?: {
    /** Milliseconds of fighting time. Everything that moves follows it, so a pause stops all of it. */
    time: number;
    isStill: boolean;
    me: Past;
    ghost: Past;
  };
}

interface Puff {
  x: number;
  bornAt: number;
  drift: number;
  rise: number;
  size: number;
}

interface Trail {
  view: FighterView;
  bornAt: number;
}

/** Metres that a full sidestep goes toward the background. */
const LANE_DEPTH = 0.95;

type StageModule = typeof import("./fighter/fighterStage");
let stageModule: Promise<StageModule> | null = null;
/** The 3D part is only loaded when a stage needs it. */
const loadStage = (): Promise<StageModule> =>
  (stageModule ??= import("./fighter/fighterStage"));

/** Everyone on the stage with solved bones, ready to be drawn in either way. */
interface Person extends StagePerson {
  view: FighterView;
  avatar: AvatarId;
  colors: AvatarColors;
  joints: Record<Joint, [number, number, number]>;
  /** How far each arm or leg is out in an attack, whether or not it is coloured. */
  power: [number, number, number, number];
}

const TRAIL_MS = 190;
const TRAIL_GAP_MS = 80;
/** How long the name of an attack can still be read after it is over. */
const NAME_STAYS_MS = 650;
/** How far the floor lines go, in metres from the middle of the picture. */
const FLOOR_REACH = 13;
const NEAR_CAMERAS = new Set(["close", "feet", "upper"]);
const DASHES = new Set(["backdash", "dash", "crouchDash"]);

/** Draws the training stage. It reads a scene and keeps only short-lived effects of its own. */
export class ArenaRenderer {
  private readonly c: CanvasRenderingContext2D;
  private readonly backdrop = document.createElement("canvas");
  private backdropKey = "";
  /** For see-through fighters. */
  private readonly sheet = document.createElement("canvas");
  private camera = 0;
  private isCameraSet = false;
  private puffs: Puff[] = [];
  private trails: Trail[] = [];
  private lastDash = "";
  private limbName: {
    strike: Strike;
    at: [number, number, number];
    seen: number;
  } | null = null;
  private lastNow = 0;
  private lastTime = 0;
  private fighters: FighterStage | null = null;
  private canDraw3d = true;
  private isLoading = false;
  private isGone = false;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("This browser cannot draw the arena");
    this.c = context;
  }

  render(scene: ArenaScene, settings: ArenaSettings, now: number): void {
    const { c, canvas } = this;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const plan = planGraphics(
      settings.quality,
      settings.graphics,
      autoQuality.step,
    );
    const ratio = ratioFor(plan, width, height, window.devicePixelRatio || 1);
    this.fit(width, height, ratio);
    Object.assign(frameStats, {
      stageWidth: canvas.width,
      stageHeight: canvas.height,
      scale: plan.scale,
      ratio,
      autoStep: settings.quality === "auto" ? autoQuality.step : 0,
    });
    const elapsed = Math.min(100, now - this.lastNow);
    this.lastNow = now;
    const time = scene.replay?.time ?? now;
    if (time < this.lastTime) {
      // The replay went back, so nothing from later may still be in the air.
      this.puffs = [];
      this.trails = [];
      this.limbName = null;
    }
    this.lastTime = time;

    const stage = STAGE_ART[settings.stage];
    const facing: 1 | -1 = scene.side === "p1" ? 1 : -1;
    const usual = frameView(
      settings.camera,
      { width, height, ratio },
      settings.zoom,
      scene.floorRoom,
      0,
      facing,
    );
    this.follow(scene, settings, width / usual.lens.scale / 2, facing, elapsed);
    const camera = this.camera * facing;
    const { lens, horizon, scenery } = frameView(
      settings.camera,
      { width, height, ratio },
      settings.zoom,
      scene.floorRoom,
      camera,
      facing,
    );
    const { scale } = lens;

    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    const shake = this.shakeOffset(scene, settings, time);
    if (shake) c.translate(shake, shake * 0.6);
    this.drawBackdrop(stage, settings, plan, lens, horizon, camera + scenery);
    if (lens.orbit)
      this.drawFloorAround(
        stage,
        settings,
        scene,
        lens,
        horizon,
        camera,
        facing,
      );
    else
      this.drawFloor(
        stage,
        settings,
        scene,
        width,
        height,
        horizon,
        lens.groundY,
        scale,
        camera,
        facing,
      );

    const { fighter } = settings;
    const away: 1 | -1 = facing === 1 ? -1 : 1;
    const hasOrbit = lens.orbit !== undefined;
    const isDemo = scene.isDemo && scene.ghost !== null;
    const heroView = isDemo ? scene.ghost! : scene.me;
    const reference =
      fighter.reference === "same" ? fighter.avatar : fighter.reference;
    const hero = this.person(
      "hero",
      heroView,
      heroView.x,
      facing,
      facing,
      settings,
      isDemo ? reference : fighter.avatar,
      time,
      scene.replay?.me ?? null,
      hasOrbit,
    );
    const partner = scene.partner
      ? this.person(
          "partner",
          scene.partner.view,
          scene.partner.x,
          away,
          facing,
          settings,
          fighter.partner,
          time,
          null,
          hasOrbit,
        )
      : null;
    const ghost =
      scene.ghost && !isDemo
        ? this.person(
            "ghost",
            scene.ghost,
            scene.ghost.x,
            facing,
            facing,
            settings,
            reference,
            time,
            scene.replay?.ghost ?? null,
            hasOrbit,
          )
        : null;
    // Seen from the front the partner would stand in the way.
    const isBehind =
      partner !== null &&
      lens.orbit !== undefined &&
      lens.orbit.back[0] * facing > 0.72;
    const solid = partner && !isBehind ? [partner, hero] : [hero];
    if (
      plan.is3d &&
      [...solid, ghost].some((person) => person && !isDrawn(person.avatar))
    )
      this.start3d();

    if (plan.hasMood && !stage.isFlat)
      this.drawMood(stage, scene.limits !== null, lens, hero, horizon);
    this.addEffects(
      heroView,
      settings,
      plan,
      scene.replay?.isStill ?? false,
      time,
    );
    if (lens.orbit) this.drawWallsAround(stage, scene, lens, facing, time);
    else
      this.drawWalls(
        stage,
        scene,
        width,
        height,
        horizon,
        scale,
        facing,
        (metres) => width / 2 + (metres * facing - camera) * scale,
        time,
      );
    if (this.trails.length) this.drawTrails(facing, lens, settings, plan, time);
    if (ghost) {
      this.drawPeople([ghost], lens, settings, plan, settings.ghostOpacity);
    }
    if (settings.hasLimbMarks && settings.hasTrails)
      for (const person of ghost ? [ghost, hero] : [hero])
        this.drawSwing(
          person,
          lens,
          person === ghost ? settings.ghostOpacity * 0.6 : 1,
        );
    this.drawPeople(solid, lens, settings, plan);
    this.drawPuffs(stage, lens, facing, time);
    if (partner && !isBehind) this.drawTags(scene, partner, lens);
    if (settings.hasParticles) {
      drawElectric(
        c,
        hero.view,
        projectPoint(hero.joints.fistR, hero, lens),
        projectPoint(hero.joints.elbowR, hero, lens),
        scale,
        {
          level: fighter.effects,
          palette: AVATARS[hero.avatar].electric,
          isPerfect: this.isPerfect(scene, time),
          isCalm: fighter.isFlashReduced || settings.isMotionReduced,
          isStill: scene.replay?.isStill ?? false,
          hasSparks: plan.hasSparks,
        },
      );
    }
    if (settings.hasLimbMarks) this.drawLimbName(hero, lens, time);
    if (plan.hasWeather && settings.hasParticles && !settings.isMotionReduced)
      this.drawWeather(stage, width, height, camera * scale, time);
  }

  /** Only the real timing of the last electric counts. The animation alone never says "perfect". */
  private isPerfect({ strike }: ArenaScene, time: number): boolean {
    return strike?.verdict === "perfectElectric" && time - strike.at < 900;
  }

  /** Frees the 3D part. The canvas itself needs no clean-up. */
  dispose(): void {
    this.isGone = true;
    this.fighters?.dispose();
    this.fighters = null;
  }

  private start3d(): void {
    if (this.fighters || this.isLoading || !this.canDraw3d) return;
    this.isLoading = true;
    void loadStage()
      .then(
        ({ FighterStage: Made, canUseWebGl }) => {
          if (this.isGone) return;
          if (canUseWebGl()) this.fighters = new Made();
          else this.canDraw3d = false;
        },
        () => (this.canDraw3d = false),
      )
      .finally(() => (this.isLoading = false));
  }

  private person(
    role: Role,
    view: FighterView,
    x: number,
    face: 1 | -1,
    facing: 1 | -1,
    settings: ArenaSettings,
    avatar: AvatarId,
    time: number,
    past: Past | null,
    hasOrbit: boolean,
  ): Person {
    const { fighter } = settings;
    const { pose } = view;
    const body = solveBody(pose);
    const strike = STRIKES[view.action];
    const out = strike ? strikePower(strike, view.actionFrame) : 0;
    const power = (["handL", "handR", "legL", "legR"] as const).map((limb) =>
      strike?.limbs.includes(limb) ? out : 0,
    ) as [number, number, number, number];
    // The partner wears other colours, so two of the same fighter can be told apart.
    const wanted = (
      role === "partner" ? fighter.partnerColors : fighter.colors
    )[avatar];
    const joints = jointsOf(body);
    // Seen from the side, a drawn fighter is the same picture on both sides, only turned round: the front leg is always the one in front.
    if (isDrawn(avatar) && !hasOrbit && face === 1)
      for (const joint of Object.values(joints)) joint[2] *= -1;
    return {
      role,
      view,
      avatar,
      colors: colorsOf(avatar, wanted),
      pose,
      body,
      joints,
      power,
      x: x * facing,
      depth: view.z * LANE_DEPTH,
      face,
      glow: settings.hasLimbMarks ? power : [0, 0, 0, 0],
      time,
      past,
      facing,
    };
  }

  /** Light that falls on the floor around the player, a shine from the back and darker corners. */
  private drawMood(
    stage: Stage,
    hasWalls: boolean,
    lens: Lens,
    hero: Person,
    horizon: number,
  ): void {
    const { c } = this;
    const { width, height, groundY, scale } = lens;
    const shine = c.createLinearGradient(0, horizon, 0, height);
    shine.addColorStop(0, stage.label);
    shine.addColorStop(0.55, "transparent");
    c.globalAlpha = 0.16;
    c.fillStyle = shine;
    c.fillRect(-20, horizon + 2, width + 40, height - horizon);
    const [x] = projectPoint([0, 0, 0], hero, lens);
    c.save();
    c.translate(
      x,
      lens.orbit ? projectPoint([0, 0, 0], hero, lens)[1] : groundY,
    );
    c.scale(1, lens.orbit ? Math.max(0.12, lens.orbit.back[1]) : 0.2);
    const pool = c.createRadialGradient(0, 0, 0, 0, 0, scale * 2.6);
    pool.addColorStop(0, "#fff4e0");
    pool.addColorStop(1, "transparent");
    c.globalAlpha = 0.17;
    c.fillStyle = pool;
    c.fillRect(-scale * 3, -scale * 3, scale * 6, scale * 6);
    c.restore();
    const corners = c.createRadialGradient(
      width / 2,
      height * 0.55,
      Math.min(width, height) * 0.45,
      width / 2,
      height * 0.55,
      Math.hypot(width, height) * 0.58,
    );
    corners.addColorStop(0, "transparent");
    corners.addColorStop(1, "#05070b");
    c.globalAlpha = hasWalls ? 0.45 : 0.6;
    c.fillStyle = corners;
    c.fillRect(-20, -20, width + 40, height + 40);
    c.globalAlpha = 1;
  }

  private drawPeople(
    people: readonly Person[],
    lens: Lens,
    settings: ArenaSettings,
    plan: GraphicsPlan,
    alpha = 1,
  ): void {
    const { c, fighters } = this;
    // Only the classic fighter is a 3D model. Nothing is drawn for the short moment until it is there.
    const models =
      plan.is3d && this.canDraw3d && !fighters?.isLost
        ? people.filter((person) => !isDrawn(person.avatar))
        : [];
    if (models.length && fighters) {
      c.globalAlpha = alpha;
      fighters.draw(models, lens, c, settings.stage, plan, settings.brightness);
      c.globalAlpha = 1;
    }
    for (const person of people)
      if (!models.includes(person))
        this.drawFlat(person, lens, settings, plan, alpha);
  }

  /** A see-through fighter is painted whole on a sheet of its own first, so its arms and legs do not shine through each other. */
  private drawFlat(
    person: Person,
    lens: Lens,
    settings: ArenaSettings,
    plan: GraphicsPlan,
    alpha: number,
  ): void {
    const { c } = this;
    frameStats.fighters++;
    const { face, role } = person;
    const isSolid = role === "hero" || role === "partner";
    const back = lens.orbit?.back ?? [0, 0, 1];
    const place = {
      scale: lens.scale,
      ahead: (lens.orbit?.right[0] ?? 1) * face,
      isFromBehind: back[0] * face < -0.55,
      near: lens.orbit && back[2] * face >= 0 ? "R" : "L",
      power: person.power,
      hasMarks: settings.hasLimbMarks,
      time: person.time,
    } as const;
    const joints = Object.fromEntries(
      Object.entries(person.joints).map(([name, point]) => [
        name,
        projectPoint(point, person, lens),
      ]),
    ) as unknown as FigureJoints;
    const look = !isSolid
      ? GHOST_LOOK
      : role === "partner" && !isDrawn(person.avatar)
        ? CLASSIC_PARTNER
        : person.colors.look;
    if (isSolid) {
      const [x, y] = projectPoint([person.joints.hips[0], 0, 0], person, lens);
      if (!lens.orbit && plan.hasMirror) {
        // A faint mirror picture on the polished floor.
        c.save();
        c.beginPath();
        c.rect(0, y, lens.width, lens.height - y);
        c.clip();
        c.globalAlpha = 0.13;
        c.translate(0, 2 * y + 4);
        c.scale(1, -1);
        drawFigure(c, joints, look, place);
        c.restore();
      }
      c.fillStyle = "rgba(20,8,16,.42)";
      c.beginPath();
      c.ellipse(
        x,
        y + 3,
        0.52 * lens.scale,
        0.065 * lens.scale,
        0,
        0,
        Math.PI * 2,
      );
      c.fill();
    }
    if (alpha >= 1) return drawFigure(c, joints, look, place);
    const { sheet } = this;
    if (sheet.width !== c.canvas.width || sheet.height !== c.canvas.height) {
      sheet.width = c.canvas.width;
      sheet.height = c.canvas.height;
    }
    const onto = sheet.getContext("2d");
    if (!onto) return;
    onto.setTransform(1, 0, 0, 1, 0, 0);
    onto.clearRect(0, 0, sheet.width, sheet.height);
    onto.setTransform(lens.ratio, 0, 0, lens.ratio, 0, 0);
    drawFigure(onto, joints, look, place);
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = alpha;
    c.drawImage(sheet, 0, 0);
    c.restore();
  }

  /** The path of the attacking hand or leg, as a bright ribbon behind the fighter. */
  private drawSwing(person: Person, lens: Lens, strength: number): void {
    const { c } = this;
    const { action, actionFrame } = person.view;
    const strike = STRIKES[action];
    if (!strike) return;
    const age = Math.max(0, actionFrame - strike.hit - 1) / 7;
    if (age >= 1) return;
    for (const limb of strike.limbs) {
      const path = strikePath(action, actionFrame, limb).map(
        ({ tip, inner }) => ({
          tip: projectPoint(tip, person, lens),
          inner: projectPoint(inner, person, lens),
        }),
      );
      if (path.length < 3) continue;
      c.fillStyle = limb.endsWith("L") ? LEFT_COLOR : RIGHT_COLOR;
      for (let index = 1; index < path.length; index++) {
        const [a, b] = [path[index - 1], path[index]];
        const share = index / (path.length - 1);
        c.globalAlpha = strength * (1 - age) * 0.62 * share ** 1.6;
        c.beginPath();
        c.moveTo(...a.tip);
        c.lineTo(...b.tip);
        c.lineTo(
          b.tip[0] + (b.inner[0] - b.tip[0]) * 0.5,
          b.tip[1] + (b.inner[1] - b.tip[1]) * 0.5,
        );
        c.lineTo(
          a.tip[0] + (a.inner[0] - a.tip[0]) * 0.5,
          a.tip[1] + (a.inner[1] - a.tip[1]) * 0.5,
        );
        c.closePath();
        c.fill();
      }
    }
    c.globalAlpha = 1;
  }

  /** The button and the name of the hand or leg, right where it hits. It stays a moment longer than the attack, so there is time to read it. */
  private drawLimbName(person: Person, lens: Lens, now: number): void {
    const { c } = this;
    const current = STRIKES[person.view.action];
    const frame = person.view.actionFrame;
    if (current && frame > 0) {
      const tip = person.joints[LIMB_JOINTS[current.limbs[0]].tip];
      const isOut = frame > current.hit && this.limbName?.strike === current;
      this.limbName = {
        strike: current,
        at: isOut ? this.limbName!.at : tip,
        seen: now,
      };
    }
    if (!this.limbName || now - this.limbName.seen > NAME_STAYS_MS) return;
    const { strike, at, seen } = this.limbName;
    const [x, y] = projectPoint(at, person, lens);
    const size = Math.max(18, Math.min(28, lens.height * 0.064));
    c.globalAlpha = Math.min(1, (NAME_STAYS_MS - (now - seen)) / 180);
    c.font = `700 ${size}px "Saira Condensed", sans-serif`;
    c.textAlign = "left";
    c.textBaseline = "middle";
    const badge = size * 1.45;
    const badges = strike.button.split("+");
    const words = c.measureText(strike.name).width;
    const width = badge * badges.length + words + size * 1.1;
    const left = Math.max(
      6,
      Math.min(
        lens.width - width - 6,
        at[1] > 1.62
          ? person.face > 0
            ? x + lens.scale * 0.16
            : x - lens.scale * 0.16 - width
          : x - width / 2 + person.face * lens.scale * 0.16,
      ),
    );
    const top = Math.max(
      50,
      Math.min(lens.height - badge - 6, y - lens.scale * 0.27 - badge),
    );
    c.fillStyle = "rgba(13,17,22,.88)";
    c.beginPath();
    c.roundRect(left, top, width, badge, 5);
    c.fill();
    badges.forEach((button, index) => {
      c.fillStyle = button === "1" || button === "3" ? LEFT_COLOR : RIGHT_COLOR;
      c.beginPath();
      c.roundRect(left + index * badge, top, badge, badge, 5);
      c.fill();
      c.fillStyle = "#fff";
      c.textAlign = "center";
      c.fillText(button, left + (index + 0.5) * badge, top + badge / 2 + 1);
    });
    c.textAlign = "left";
    c.fillStyle = "#fff";
    c.fillText(
      strike.name,
      left + badge * badges.length + size * 0.5,
      top + badge / 2 + 1,
    );
    c.textBaseline = "alphabetic";
    c.globalAlpha = 1;
  }

  private fit(width: number, height: number, ratio: number): void {
    const { canvas } = this;
    const w = Math.round(width * ratio);
    const h = Math.round(height * ratio);
    if (canvas.width === w && canvas.height === h) return;
    canvas.width = w;
    canvas.height = h;
    this.backdropKey = "";
  }

  private follow(
    scene: ArenaScene,
    settings: ArenaSettings,
    half: number,
    facing: 1 | -1,
    elapsed: number,
  ): void {
    const hero = scene.isDemo && scene.ghost ? scene.ghost : scene.me;
    const partnerX = scene.partner
      ? Math.min(scene.partner.x, hero.x + half * 1.3)
      : hero.x + 0.8;
    let target = (hero.x + partnerX) / 2;
    // Close cameras belong to the player's own fighter.
    if (NEAR_CAMERAS.has(settings.camera.id)) target = hero.x + 0.28;
    else if (settings.camera.id === "front" || scene.isCentred) target = hero.x;
    // On a narrow screen the player's own fighter stays in the picture, and the other one gives way.
    else target = Math.min(target, hero.x + Math.max(0, half - 0.7));
    if (settings.isCameraFixed)
      target = scene.limits ? (scene.limits.back + scene.limits.front) / 2 : 0;
    if (scene.limits) {
      const low = scene.limits.back - 1.5 + half;
      const high = scene.limits.front + 2.6 - half;
      target =
        low > high ? (low + high) / 2 : Math.max(low, Math.min(high, target));
    }
    if (scene.covered)
      target += sideStep(scene.covered, half, facing, target, hero.x, partnerX);
    const isJump = !this.isCameraSet || Math.abs(target - this.camera) > 3;
    this.camera = isJump
      ? target
      : this.camera + (target - this.camera) * Math.min(1, elapsed / 90);
    this.isCameraSet = true;
  }

  /** The scenery is redrawn only when the camera has moved, which keeps idle frames cheap. */
  private drawBackdrop(
    stage: Stage,
    settings: ArenaSettings,
    plan: GraphicsPlan,
    { width, height, ratio, scale, orbit }: Lens,
    horizon: number,
    camera: number,
  ): void {
    if (horizon <= 0) return;
    const step = plan.hasSceneryDetail ? 0.5 : 3;
    const snapped = (Math.round((camera * scale) / step) * step) / scale;
    const key = [
      settings.stage,
      plan.hasSceneryDetail,
      plan.hasMood,
      width,
      height,
      scale.toFixed(1),
      Math.round(horizon),
      snapped.toFixed(4),
      settings.brightness,
      ratio,
    ].join();
    if (key !== this.backdropKey) {
      this.backdropKey = key;
      // A little out of focus, like behind a real camera, so the fighters stand out.
      const size = stage.isFlat
        ? Math.min(1.5, ratio)
        : !plan.is3d
          ? 0.75
          : plan.hasMood || orbit
            ? 0.5
            : Math.min(1, ratio);
      const w = Math.round(width * size);
      const h = Math.round(horizon * size) + 2;
      if (this.backdrop.width !== w || this.backdrop.height !== h) {
        this.backdrop.width = w;
        this.backdrop.height = h;
      }
      const context = this.backdrop.getContext("2d", { alpha: false });
      if (!context) return;
      context.setTransform(size, 0, 0, size, 0, 0);
      const view: StageView = {
        c: context,
        width,
        height,
        horizon,
        scale,
        camera: snapped,
        isDetailed: plan.hasSceneryDetail && plan.is3d,
        repeat: (parallax, every, draw) => {
          const offset = snapped * scale * parallax;
          const pitch = every * scale;
          for (
            let index = Math.floor(offset / pitch) - 1;
            index * pitch - offset < width + pitch;
            index++
          )
            draw(index * pitch - offset, index);
        },
      };
      stage.paint(view);
      if (settings.brightness < 1) {
        context.globalAlpha = 1 - settings.brightness;
        context.fillStyle = "#07080c";
        context.fillRect(0, 0, width, horizon + 2);
        context.globalAlpha = 1;
      }
    }
    this.c.drawImage(
      this.backdrop,
      0,
      0,
      width,
      this.backdrop.height / (this.backdrop.width / width),
    );
  }

  /** The floor for a camera that walks around: the same metre lines, seen from there. */
  private drawFloorAround(
    stage: Stage,
    settings: ArenaSettings,
    scene: ArenaScene,
    lens: Lens,
    horizon: number,
    camera: number,
    facing: 1 | -1,
  ): void {
    const { c } = this;
    const { width, height } = lens;
    const top = Math.max(0, horizon);
    const fill = c.createLinearGradient(0, top, 0, height);
    fill.addColorStop(0, stage.floor[0]);
    fill.addColorStop(1, stage.floor[1]);
    c.fillStyle = fill;
    c.fillRect(-20, top, width + 40, height - top + 20);
    c.fillStyle = stage.edge;
    c.fillRect(-20, horizon, width + 40, 2);
    if (!settings.hasGrid) return;
    c.save();
    c.beginPath();
    c.rect(-20, top, width + 40, height - top + 20);
    c.clip();
    const middle = Math.round(camera);
    c.strokeStyle = stage.line;
    c.lineWidth = 1.25;
    c.beginPath();
    for (let step = -FLOOR_REACH; step <= FLOOR_REACH; step++) {
      this.lineOnFloor(
        middle + step,
        -FLOOR_REACH,
        middle + step,
        FLOOR_REACH,
        lens,
      );
      this.lineOnFloor(
        middle - FLOOR_REACH,
        step,
        middle + FLOOR_REACH,
        step,
        lens,
      );
    }
    c.stroke();
    // The line the fighters move on keeps its direction readable from every side.
    c.strokeStyle = stage.label;
    c.globalAlpha = 0.55;
    c.lineWidth = 2;
    c.beginPath();
    this.lineOnFloor(middle - FLOOR_REACH, 0, middle + FLOOR_REACH, 0, lens);
    c.stroke();
    c.globalAlpha = 0.85;
    c.fillStyle = stage.label;
    c.font = "600 13px Saira, sans-serif";
    c.textAlign = "center";
    for (let metre = middle - 8; metre <= middle + 8; metre++) {
      const own = metre * facing;
      if (
        own % 2 !== 0 ||
        (scene.limits && (own < scene.limits.back || own > scene.limits.front))
      )
        continue;
      if (toEye(lens.orbit!, metre, 0, 0.55)[2] < 1.5) continue;
      const [x, y] = projectStage(metre, 0, 0.55, lens);
      c.fillText(`${Math.abs(own)} m`, x, y);
    }
    c.restore();
  }
  private lineOnFloor(
    ax: number,
    az: number,
    bx: number,
    bz: number,
    lens: Lens,
  ): void {
    const points = this.cutNear(
      [
        [ax, 0, az],
        [bx, 0, bz],
      ],
      lens,
      false,
    );
    if (points.length < 2) return;
    this.c.moveTo(...points[0]);
    this.c.lineTo(...points[1]);
  }
  /** Pixels of a line or a flat shape, without the part that lies behind the camera. */
  private cutNear(
    points: readonly (readonly [number, number, number])[],
    lens: Lens,
    isClosed: boolean,
  ): [number, number][] {
    const orbit = lens.orbit!;
    const shown: [number, number][] = [];
    const count = isClosed ? points.length : points.length - 1;
    const away = points.map(([x, y, z]) => toEye(orbit, x, y, z)[2] - NEAR);
    if (!isClosed && away[0] >= 0) shown.push(projectStage(...points[0], lens));
    for (let index = 0; index < count; index++) {
      const next = (index + 1) % points.length;
      const [a, b] = [away[index], away[next]];
      if (a * b < 0) {
        const share = a / (a - b);
        const [p, q] = [points[index], points[next]];
        shown.push(
          projectStage(
            p[0] + (q[0] - p[0]) * share,
            p[1] + (q[1] - p[1]) * share,
            p[2] + (q[2] - p[2]) * share,
            lens,
          ),
        );
      }
      if (b >= 0) shown.push(projectStage(...points[next], lens));
    }
    return shown;
  }

  private drawWallsAround(
    stage: Stage,
    scene: ArenaScene,
    lens: Lens,
    facing: 1 | -1,
    now: number,
  ): void {
    if (!scene.limits) return;
    const { c } = this;
    const isHit = now >= scene.wallHitAt && now - scene.wallHitAt < 260;
    for (const metres of [scene.limits.back - 0.55, scene.limits.front + 1.7]) {
      const x = metres * facing;
      const shape = this.cutNear(
        [
          [x, 0, -5],
          [x, 3.4, -5],
          [x, 3.4, 3],
          [x, 0, 3],
        ],
        lens,
        true,
      );
      if (shape.length < 3) continue;
      c.globalAlpha = 0.86;
      c.fillStyle = isHit ? stage.wall[2] : stage.wall[1];
      c.beginPath();
      shape.forEach((point, index) =>
        index ? c.lineTo(...point) : c.moveTo(...point),
      );
      c.closePath();
      c.fill();
      c.globalAlpha = 1;
      c.strokeStyle = stage.wall[2];
      c.lineWidth = 2;
      c.stroke();
    }
  }

  private drawFloor(
    stage: Stage,
    settings: ArenaSettings,
    scene: ArenaScene,
    width: number,
    height: number,
    horizon: number,
    ground: number,
    scale: number,
    camera: number,
    facing: 1 | -1,
  ): void {
    const { c } = this;
    const fill = c.createLinearGradient(0, horizon, 0, height);
    fill.addColorStop(0, stage.floor[0]);
    fill.addColorStop(1, stage.floor[1]);
    c.fillStyle = fill;
    c.fillRect(-20, horizon, width + 40, height - horizon + 20);
    c.fillStyle = stage.edge;
    c.fillRect(-20, horizon, width + 40, 2);
    if (!settings.hasGrid) return;
    const from = Math.floor(camera - width / scale) - 1;
    const to = Math.ceil(camera + width / scale) + 1;
    const project = (metres: number, spread: number): number =>
      width / 2 + (metres - camera) * scale * spread;
    c.strokeStyle = stage.line;
    c.lineWidth = 1.25;
    c.beginPath();
    for (let metre = from; metre < to; metre++) {
      c.moveTo(project(metre, 0.8), horizon);
      c.lineTo(project(metre, 1.16), height);
    }
    for (const y of [
      horizon + (ground - horizon) * 0.35,
      ground + (height - ground) * 0.45,
    ]) {
      c.moveTo(0, y);
      c.lineTo(width, y);
    }
    c.stroke();
    // At the far edge of the floor, where neither the steps nor their caption lie over the numbers.
    c.fillStyle = stage.label;
    c.globalAlpha = 0.85;
    c.font = "600 13px Saira, sans-serif";
    c.textAlign = "center";
    for (let metre = from; metre < to; metre++) {
      const own = metre * facing;
      const isInside =
        !scene.limits ||
        (own >= scene.limits.back && own <= scene.limits.front);
      if (own % 2 === 0 && isInside)
        c.fillText(`${Math.abs(own)} m`, project(metre, 0.86), horizon + 17);
    }
    c.globalAlpha = 1;
  }

  private drawWalls(
    stage: Stage,
    scene: ArenaScene,
    width: number,
    height: number,
    horizon: number,
    scale: number,
    facing: 1 | -1,
    screenX: (metres: number) => number,
    now: number,
  ): void {
    if (!scene.limits) return;
    const { c } = this;
    const isHit = now >= scene.wallHitAt && now - scene.wallHitAt < 260;
    for (const [metres, name] of [
      [scene.limits.back - 0.55, "Back wall"],
      [scene.limits.front + 1.7, "Front wall"],
    ] as const) {
      const outward = (name === "Back wall" ? -1 : 1) * facing;
      const x = screenX(metres);
      if (x < -width || x > width * 2) continue;
      const depth = 0.36 * scale;
      c.fillStyle = stage.wall[0];
      c.fillRect(outward > 0 ? x : x - width * 2, -20, width * 2, height + 40);
      c.fillStyle = isHit ? stage.wall[2] : stage.wall[1];
      c.beginPath();
      c.moveTo(x, horizon);
      c.lineTo(x, -20);
      c.lineTo(x + outward * depth, -20);
      c.lineTo(x + outward * depth, height + 20);
      c.lineTo(x - outward * 0.12 * scale, height + 20);
      c.closePath();
      c.fill();
      c.fillStyle = stage.wall[2];
      c.fillRect(
        x + outward * depth * 0.5 - 1.5,
        height * 0.1,
        3,
        height * 0.55,
      );
      c.save();
      c.translate(x + outward * depth * 1.75, height * 0.42);
      c.rotate(-Math.PI / 2);
      c.font = '600 17px "Saira Condensed", sans-serif';
      c.textAlign = "center";
      c.fillText(name, 0, 6);
      c.restore();
    }
  }

  private addEffects(
    hero: FighterView,
    settings: ArenaSettings,
    plan: GraphicsPlan,
    isStill: boolean,
    now: number,
  ): void {
    if (isStill) return;
    if (settings.isMotionReduced) {
      this.puffs = [];
      this.trails = [];
      return;
    }
    const isDash = DASHES.has(hero.action);
    const key = isDash && hero.actionFrame <= 2 ? hero.action : "";
    if (
      key &&
      key !== this.lastDash &&
      settings.hasParticles &&
      plan.hasSparks
    ) {
      const away = hero.action === "backdash" ? 1 : -1;
      for (let index = 0; index < 7; index++) {
        this.puffs.push({
          x: hero.x + away * 0.3,
          bornAt: now,
          drift: away * (0.0003 + 0.0004 * (index % 4)),
          rise: 0.0002 + 0.00012 * index,
          size: 0.05 + 0.012 * (index % 3),
        });
      }
    }
    this.lastDash = isDash ? hero.action : "";
    if (isDash && settings.hasTrails && plan.hasSparks) {
      const last = this.trails[this.trails.length - 1];
      if (!last || now - last.bornAt > TRAIL_GAP_MS)
        this.trails.push({ view: hero, bornAt: now });
    }
    this.puffs = this.puffs.filter((puff) => now - puff.bornAt < 380);
    this.trails = this.trails.filter((trail) => now - trail.bornAt < TRAIL_MS);
  }

  private drawTrails(
    facing: 1 | -1,
    lens: Lens,
    settings: ArenaSettings,
    plan: GraphicsPlan,
    now: number,
  ): void {
    for (const trail of this.trails) {
      const past = this.person(
        "trail",
        trail.view,
        trail.view.x,
        facing,
        facing,
        settings,
        settings.fighter.avatar,
        trail.bornAt,
        null,
        lens.orbit !== undefined,
      );
      this.drawPeople(
        [past],
        lens,
        settings,
        plan,
        0.2 * (1 - (now - trail.bornAt) / TRAIL_MS),
      );
    }
  }

  private drawPuffs(
    stage: Stage,
    lens: Lens,
    facing: 1 | -1,
    now: number,
  ): void {
    const { c } = this;
    for (const puff of this.puffs) {
      const age = now - puff.bornAt;
      const [x, y] = projectStage(
        (puff.x + puff.drift * age) * facing,
        puff.rise * age * 0.6,
        0,
        lens,
      );
      c.save();
      c.translate(x, y);
      // Dust lies low and has no edge.
      c.scale(
        puff.size * lens.scale * (1.6 + age / 180),
        puff.size * lens.scale * (0.8 + age / 420),
      );
      const soft = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      soft.addColorStop(0, stage.dust);
      soft.addColorStop(1, "transparent");
      c.fillStyle = soft;
      c.globalAlpha = 0.3 * (1 - age / 380);
      c.fillRect(-1, -1, 2, 2);
      c.restore();
    }
    c.globalAlpha = 1;
  }

  private drawTags(scene: ArenaScene, partner: Person, lens: Lens): void {
    const { c } = this;
    c.font = '700 20px "Saira Condensed", sans-serif';
    c.textAlign = "center";
    scene.tags.forEach((tag, index) => {
      const [x, handY] = projectPoint(
        tag.hand ? partner.joints[`fist${tag.hand}`] : [0, 1.98, 0],
        partner,
        lens,
      );
      const y = handY - (tag.hand ? 0.22 + index * 0.3 : 0) * lens.scale;
      const width = Math.max(30, c.measureText(tag.text).width + 18);
      c.fillStyle = "#f4f7fb";
      c.beginPath();
      c.roundRect(x - width / 2, y - 14, width, 28, 5);
      c.fill();
      c.fillStyle = "#11141a";
      c.fillText(tag.text, x, y + 7);
    });
  }

  private drawWeather(
    stage: Stage,
    width: number,
    height: number,
    offset: number,
    now: number,
  ): void {
    const { c } = this;
    if (!stage.weather) return;
    const seconds = now / 1000;
    const wrap = (value: number, size: number): number =>
      ((value % size) + size) % size;
    const tints = {
      petals: "#ffd0c4",
      snow: "#ffffff",
      rain: "#b9cdf0",
      sparks: "#ffb648",
    };
    c.fillStyle = tints[stage.weather];
    c.strokeStyle = tints[stage.weather];
    c.lineWidth = 1;
    const count =
      stage.weather === "rain" ? 70 : stage.weather === "sparks" ? 12 : 26;
    if (stage.weather === "rain") c.beginPath();
    for (let index = 0; index < count; index++) {
      const near = 0.5 + (index % 5) * 0.18;
      if (stage.weather === "rain") {
        const x =
          wrap(
            index * 173.3 - seconds * 60 * near - offset * near,
            width + 40,
          ) - 20;
        const y = wrap(index * 97.7 + seconds * 900 * near, height);
        c.moveTo(x, y);
        c.lineTo(x - 2.5, y + 15 * near);
        continue;
      }
      const isRising = stage.weather === "sparks";
      const x =
        wrap(
          index * 173.3 +
            seconds * 18 * near -
            offset * near * 0.6 +
            Math.sin(seconds + index) * 14,
          width + 40,
        ) - 20;
      const y = wrap(
        index * 97.7 + seconds * (isRising ? -44 : 30) * near,
        height,
      );
      c.globalAlpha = isRising ? 0.5 * (y / height) : 0.7;
      c.beginPath();
      if (stage.weather === "petals")
        c.ellipse(
          x,
          y,
          5 * near,
          2.6 * near,
          seconds * near + index,
          0,
          Math.PI * 2,
        );
      else c.arc(x, y, (isRising ? 1.4 : 2.6) * near, 0, Math.PI * 2);
      c.fill();
    }
    if (stage.weather === "rain") {
      c.globalAlpha = 0.35;
      c.stroke();
    }
    c.globalAlpha = 1;
  }

  private shakeOffset(
    scene: ArenaScene,
    settings: ArenaSettings,
    now: number,
  ): number {
    if (!settings.hasShake || settings.isMotionReduced || !scene.strike)
      return 0;
    const age = now - scene.strike.at;
    const isBig =
      scene.strike.verdict === "electric" ||
      scene.strike.verdict === "perfectElectric";
    if (!isBig || age < 90 || age > 330) return 0;
    return Math.sin(age * 0.09) * 5 * (1 - (age - 90) / 240);
  }
}
