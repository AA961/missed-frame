import {
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
} from "three";
import { solveBody, type Body, type Pose } from "@/engine/simulation/skeleton";
import { FRAME_MS } from "@/engine/timing/constants";
import { frameStats } from "@/render/frameStats";
import type { GraphicsPlan } from "@/render/graphics";
import type { StageId } from "@/render/stages";
import { acquire, canUseWebGl, release } from "@/render/shared3d";
import { BeltCloth } from "./beltCloth";
import { ContactShadow } from "./contactShadow";
import { FighterModel, type LimbGlow } from "./fighterModel";
import { CAMERA_AWAY, CAMERA_HEIGHT, NEAR, type Lens } from "./lens";
import { HERO, PARTNER, type Outfit } from "./outfits";

export { canUseWebGl };

export type Role = "hero" | "partner" | "ghost" | "trail";

/** Where a fighter was in the frames before. The cloth of a replay is worked out from these alone. */
export interface Past {
  /** Number of the frame that is shown. */
  frame: number;
  at: (frame: number) => { pose: Pose; x: number; z: number };
}

export interface StagePerson {
  role: Role;
  pose: Pose;
  body: Body;
  /** Metres along the stage and toward the background, seen from the camera. */
  x: number;
  depth: number;
  face: 1 | -1;
  glow: LimbGlow;
  /** The clock of this fighter in milliseconds. It stands still while a replay is paused. */
  time: number;
  past: Past | null;
  /** Turns metres of the past into metres of this picture. */
  facing: 1 | -1;
}

interface Light {
  key: string;
  power: number;
  sky: string;
  ground: string;
  rim: string;
  rimPower: number;
  counter: string;
}
const LIGHTS: Record<StageId, Light> = {
  execution: {
    key: "#eaf3f4",
    power: 2.5,
    sky: "#c6dbe4",
    ground: "#232c38",
    rim: "#38e0cf",
    rimPower: 2.6,
    counter: "#ffc46b",
  },
  studio: {
    key: "#fff8ee",
    power: 2.6,
    sky: "#eef1f4",
    ground: "#8b8f96",
    rim: "#ffffff",
    rimPower: 1.6,
    counter: "#cfdcf0",
  },
  dojo: {
    key: "#ffe6c8",
    power: 2.7,
    sky: "#ffe9d6",
    ground: "#6b4a38",
    rim: "#ffb070",
    rimPower: 2.2,
    counter: "#8fb4ff",
  },
  chamber: {
    key: "#fff1de",
    power: 2.6,
    sky: "#e4ecf6",
    ground: "#4b4540",
    rim: "#a9cbff",
    rimPower: 2,
    counter: "#ffcf9e",
  },
  rooftop: {
    key: "#dfe9ff",
    power: 2.3,
    sky: "#b9ccee",
    ground: "#2c3442",
    rim: "#7fb0ff",
    rimPower: 2.6,
    counter: "#ff8fb0",
  },
  snow: {
    key: "#f6f8ff",
    power: 2.7,
    sky: "#e6f0ff",
    ground: "#7a8696",
    rim: "#cfe4ff",
    rimPower: 1.8,
    counter: "#ffdcb8",
  },
  industrial: {
    key: "#ffe0b6",
    power: 2.4,
    sky: "#a9b6c8",
    ground: "#35302c",
    rim: "#ff9a4a",
    rimPower: 2.5,
    counter: "#6fa8ff",
  },
  grid: {
    key: "#f2f7ff",
    power: 2.5,
    sky: "#d2e6f6",
    ground: "#2a343e",
    rim: "#5fd8ff",
    rimPower: 2.4,
    counter: "#b79bff",
  },
};

const SHADOW_SIZE = 2048;
/** Frames that the cloth of a replay is worked out from. */
const CATCH_UP = 18;

interface Actor {
  model: FighterModel;
  cloth: BeltCloth;
  shadow: ContactShadow;
}
const OUTFITS: Record<Role, Outfit> = {
  hero: HERO,
  partner: PARTNER,
  ghost: HERO,
  trail: HERO,
};

/** Draws the classic fighter in 3D onto the painted stage. */
export class FighterStage {
  private readonly shared = acquire();
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera();
  private readonly sun = new DirectionalLight();
  private readonly rim = new DirectionalLight();
  private readonly counter = new DirectionalLight();
  private readonly sky = new HemisphereLight();
  private readonly floor: Mesh<PlaneGeometry, ShadowMaterial>;
  private readonly actors: Partial<Record<Role, Actor>> = {};
  private lightKey = "";

  constructor() {
    this.floor = new Mesh(
      new PlaneGeometry(26, 26).rotateX(-Math.PI / 2),
      new ShadowMaterial({ opacity: 0.5 }),
    );
    this.floor.receiveShadow = true;
    this.sun.castShadow = true;
    Object.assign(this.sun.shadow.camera, {
      left: -3.4,
      right: 3.4,
      top: 3,
      bottom: -1.6,
      near: 0.5,
      far: 14,
    });
    Object.assign(this.sun.shadow, {
      bias: -0.0006,
      normalBias: 0.014,
      radius: 4,
    });
    this.sun.shadow.mapSize.set(SHADOW_SIZE, SHADOW_SIZE);
    this.scene.add(
      this.floor,
      this.sun,
      this.sun.target,
      this.rim,
      this.rim.target,
      this.counter,
      this.counter.target,
      this.sky,
    );
  }

  get isLost(): boolean {
    return this.shared.isLost;
  }

  /** One picture with everyone in `people`. See-through fighters are drawn on their own, with a lower alpha on the canvas. */
  draw(
    people: readonly StagePerson[],
    lens: Lens,
    onto: CanvasRenderingContext2D,
    stage: StageId,
    plan: GraphicsPlan,
    brightness: number,
  ): void {
    if (!people.length || this.shared.isLost) return;
    const from = performance.now();
    this.setLight(stage, plan, brightness);
    this.aim(lens);
    const isSolid = people.some(
      ({ role }) => role === "hero" || role === "partner",
    );
    const hasMap = plan.shadows === "real" && isSolid;
    this.floor.visible = hasMap;
    this.sun.castShadow = hasMap;
    const middle = people.reduce((sum, { x }) => sum + x, 0) / people.length;
    this.floor.position.set(middle, 0, 0);
    this.sun.position.set(middle + 1.7, 4.6, 3.1);
    this.sun.target.position.set(middle, 0.6, 0);
    this.rim.position.set(middle - 2.8, 2.9, -3.4);
    this.rim.target.position.set(middle, 1, 0);
    this.counter.position.set(middle + 3.4, 2, -2.6);
    this.counter.target.position.set(middle, 1, 0);
    for (const person of people) {
      const actor = (this.actors[person.role] ??= {
        model: new FighterModel(OUTFITS[person.role]),
        cloth: new BeltCloth(),
        shadow: new ContactShadow(),
      });
      this.show(actor, person, stage);
      if (isSolid && plan.shadows === "soft") {
        actor.shadow.follow(person);
        this.scene.add(actor.shadow.mesh);
      }
    }
    this.scene.environment = this.shared.room;
    const width = Math.round(lens.width * lens.ratio * plan.scale);
    const height = Math.round(lens.height * lens.ratio * plan.scale);
    const posed = performance.now();
    onto.save();
    onto.setTransform(1, 0, 0, 1, 0, 0);
    this.shared.render(this.scene, this.camera, width, height, true);
    const drawn = performance.now();
    const [fullWidth, fullHeight] = [onto.canvas.width, onto.canvas.height];
    if (isSolid && plan.hasMirror && !lens.orbit) {
      // A faint mirror picture on the polished floor.
      onto.save();
      onto.globalAlpha = 0.1;
      onto.translate(0, (lens.groundY * 2 + 4) * lens.ratio);
      onto.scale(1, -1);
      this.shared.copy(width, height, onto, fullWidth, fullHeight);
      onto.restore();
    }
    this.shared.copy(width, height, onto, fullWidth, fullHeight);
    onto.restore();
    for (const { role } of people) {
      const actor = this.actors[role];
      if (actor) this.scene.remove(actor.model.mesh, actor.shadow.mesh);
    }
    const { render } = this.shared.renderer.info;
    frameStats.animation += posed - from;
    frameStats.submit += drawn - posed;
    frameStats.copy += performance.now() - drawn;
    frameStats.calls += render.calls;
    frameStats.triangles += render.triangles;
    frameStats.fighters += people.length;
    frameStats.shadowMap = hasMap ? SHADOW_SIZE : 0;
    Object.assign(frameStats, { width, height });
  }

  private show(
    { model, cloth }: Actor,
    person: StagePerson,
    stage: StageId,
  ): void {
    const isSeeThrough = person.role === "ghost" || person.role === "trail";
    model.setPose(person.pose, person.body);
    if (person.role !== "trail") {
      if (person.past && cloth.time !== person.time)
        this.replayCloth(model, cloth, person, person.past);
      cloth.hang(model, person.body, person.x, person.face, person.time);
    }
    model.place(person.x, -person.depth, person.face);
    model.setLook(
      person.glow,
      LIGHTS[stage].rim,
      isSeeThrough ? 0.9 : 0.24,
      isSeeThrough,
    );
    this.scene.add(model.mesh);
  }
  private replayCloth(
    model: FighterModel,
    cloth: BeltCloth,
    person: StagePerson,
    past: Past,
  ): void {
    cloth.reset();
    for (let ago = CATCH_UP; ago > 0; ago--) {
      const { pose, x } = past.at(past.frame - ago);
      cloth.hang(
        model,
        solveBody(pose),
        x * person.facing,
        person.face,
        (past.frame - ago) * FRAME_MS,
      );
    }
  }

  /** Straight at the fighters, the lens is shifted so metre 0 and the floor land on the wanted pixels. A free camera uses its own axes. */
  private aim({ width, height, scale, originX, groundY, orbit }: Lens): void {
    const far = 40;
    const { camera } = this;
    if (orbit) {
      const part = NEAR / orbit.focal;
      camera.matrixAutoUpdate = false;
      const { right, up, back, eye } = orbit;
      camera.matrix.set(
        right[0],
        up[0],
        back[0],
        eye[0],
        right[1],
        up[1],
        back[1],
        eye[1],
        right[2],
        up[2],
        back[2],
        eye[2],
        0,
        0,
        0,
        1,
      );
      camera.matrixWorld.copy(camera.matrix);
      camera.matrixWorldInverse.copy(camera.matrix).invert();
      camera.projectionMatrix.makePerspective(
        -orbit.centreX * part,
        (width - orbit.centreX) * part,
        orbit.centreY * part,
        (orbit.centreY - height) * part,
        NEAR,
        far,
      );
    } else {
      const centre = (width / 2 - originX) / scale;
      const part = NEAR / CAMERA_AWAY;
      camera.matrix.makeTranslation(centre, CAMERA_HEIGHT, CAMERA_AWAY);
      camera.matrixAutoUpdate = false;
      camera.matrixWorld.copy(camera.matrix);
      camera.matrixWorldInverse.copy(camera.matrix).invert();
      const half = width / 2 / scale;
      const top = groundY / scale - CAMERA_HEIGHT;
      camera.projectionMatrix.makePerspective(
        -half * part,
        half * part,
        top * part,
        (top - height / scale) * part,
        NEAR,
        far,
      );
    }
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  private setLight(
    stage: StageId,
    plan: GraphicsPlan,
    brightness: number,
  ): void {
    const key = `${stage}/${plan.shadows}/${brightness}`;
    if (key === this.lightKey) return;
    this.lightKey = key;
    const light = LIGHTS[stage];
    const level = 0.75 + brightness * 0.25;
    this.sun.color = new Color(light.key);
    this.sun.intensity = light.power * level;
    this.rim.color = new Color(light.rim);
    this.rim.intensity = light.rimPower;
    this.counter.color = new Color(light.counter);
    this.counter.intensity = 1.1;
    this.sky.color = new Color(light.sky);
    this.sky.groundColor = new Color(light.ground);
    this.sky.intensity = 0.8 * level;
    this.scene.environmentIntensity = 0.34;
  }

  dispose(): void {
    for (const { model, shadow } of Object.values(this.actors)) {
      model.dispose();
      shadow.dispose();
    }
    this.floor.geometry.dispose();
    this.floor.material.dispose();
    this.sun.shadow.map?.dispose();
    release();
  }
}
