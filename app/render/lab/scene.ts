import { frameStats } from "../frameStats";
import {
  CanvasTexture,
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  Vector3,
} from "three";
import {
  acquire,
  canUseWebGl,
  release,
  type SceneRenderer,
} from "@/render/shared3d";
import type { DeviceDef } from "@/types/device";
import type { HandPlan, LabPose } from "@/engine/hands/motionPlan";
import {
  FINGERS,
  FINGER_NAMES,
  HAND_SIDES,
  type HandSide,
} from "@/engine/hands/rig";
import {
  DeviceModel,
  type ControlMark,
  type InsideView,
  type Palette,
} from "./deviceModel";
import { HandModel, type HandLook } from "./handModel";
import { eyeOf, fieldFor, type Orbit } from "./orbit";

export { canUseWebGl };

export interface Quality {
  /** Rounds of smoothing on the hand mesh. */
  handDetail: 0 | 1 | 2;
  shadowSize: 0 | 1024 | 2048;
  hasReflections: boolean;
  hasContactShadows: boolean;
  pixelRatio: number;
  bodyDetail: number;
}

const blobTexture = (): CanvasTexture => {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const fade = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  fade.addColorStop(0, "rgba(0,0,0,0.75)");
  fade.addColorStop(0.5, "rgba(0,0,0,0.32)");
  fade.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 64, 64);
  return new CanvasTexture(canvas);
};

export interface SceneOptions {
  quality: Quality;
  palette: Palette;
  hand: HandLook;
  shownHands: readonly HandSide[];
  inside: InsideView | null;
}

export interface FrameState {
  pose: LabPose;
  plan: HandPlan;
  orbit: Orbit;
  marks: ReadonlyMap<string, ControlMark>;
  /** Colour and strength for every finger that should stand out. */
  lights: ReadonlyMap<string, ControlMark>;
}

/** Device, hands and light for one picture. */
export class ControllerScene {
  private readonly shared: SceneRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(28, 1, 1, 400);
  private readonly sun = new DirectionalLight("#fff1e0", 2.1);
  private readonly rim = new DirectionalLight("#b9d4ff", 0.7);
  private readonly sky = new HemisphereLight("#e8f0ff", "#3a3632", 0.75);
  private readonly desk: Mesh<PlaneGeometry, MeshStandardMaterial>;
  private readonly blobs: Mesh<PlaneGeometry, MeshBasicMaterial>[] = [];
  private readonly blobPicture = blobTexture();
  private model: DeviceModel | null = null;
  private hands: Partial<Record<HandSide, HandModel>> = {};
  private options: SceneOptions;
  private deviceKey = "";
  private handDetail = -1;
  private generation = 0;

  /** Without a renderer of its own it uses the graphics card, together with every other view. */
  constructor(
    options: SceneOptions,
    private readonly own: SceneRenderer | null = null,
  ) {
    this.shared = own ?? acquire();
    this.options = options;
    this.generation = this.shared.generation;
    this.desk = new Mesh(
      new PlaneGeometry(260, 260),
      new MeshStandardMaterial({ roughness: 0.95 }),
    );
    this.desk.rotation.x = -Math.PI / 2;
    this.desk.receiveShadow = true;
    this.desk.userData.role = "desk";
    this.scene.add(this.desk, this.sun, this.sun.target, this.rim, this.sky);
    const plane = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    for (let i = 0; i < FINGERS.length; i++) {
      const blob = new Mesh(
        plane,
        new MeshBasicMaterial({
          map: this.blobPicture,
          color: "#000000",
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        }),
      );
      blob.renderOrder = 2;
      this.blobs.push(blob);
      this.scene.add(blob);
    }
    this.applyOptions(options);
  }

  /** The browser took the graphics card away for a while. */
  get isLost(): boolean {
    return this.shared.isLost;
  }

  revive(): void {
    this.shared.revive();
  }

  applyOptions(options: SceneOptions): void {
    const { quality, palette, hand } = options;
    const detail = hand.isFacet ? 0 : quality.handDetail;
    const didDetailChange = detail !== this.handDetail;
    this.handDetail = detail;
    this.options = options;
    this.scene.background = new Color(palette.background);
    this.desk.material.color.set(palette.desk);
    this.scene.environment = quality.hasReflections ? this.shared.room : null;
    this.scene.environmentIntensity = 0.34;
    this.scene.userData.hasRoom = quality.hasReflections;
    this.sky.intensity = quality.hasReflections ? 0.55 : 1.35;
    this.sun.castShadow = quality.shadowSize > 0;
    if (
      quality.shadowSize &&
      this.sun.shadow.mapSize.x !== quality.shadowSize
    ) {
      this.sun.shadow.mapSize.set(quality.shadowSize, quality.shadowSize);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    if (didDetailChange) this.dropHands();
    for (const side of HAND_SIDES) {
      if (options.shownHands.includes(side) && !this.hands[side]) {
        const made = new HandModel(side, detail);
        this.hands[side] = made;
        this.scene.add(made.group);
      }
      this.hands[side]?.setLook(hand);
    }
  }

  setDevice(device: DeviceDef, used: ReadonlySet<string>): void {
    const key = `${device.id}/${[...used].sort().join()}/${JSON.stringify(this.options.palette)}/${this.options.quality.bodyDetail}/${device.lever ? JSON.stringify(this.options.inside) : ""}/${device.isCustom ? JSON.stringify(device.controls) + JSON.stringify(device.body) : ""}`;
    if (key === this.deviceKey) return;
    this.deviceKey = key;
    this.model?.dispose();
    this.model = new DeviceModel(
      device,
      used,
      this.options.palette,
      this.options.quality.bodyDetail,
      this.options.inside,
    );
    this.scene.add(this.model.group);
    const { target, distance } = device.view;
    const reach = distance * 0.62;
    this.sun.target.position.set(...target);
    this.sun.position.set(target[0] - 14, 46, target[2] - 15);
    this.rim.position.set(target[0] + 30, 24, target[2] + 26);
    const { camera } = this.sun.shadow;
    Object.assign(camera, {
      left: -reach,
      right: reach,
      top: reach * 0.8,
      bottom: -reach * 0.8,
      near: 8,
      far: 100,
    });
    camera.updateProjectionMatrix();
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    this.sun.shadow.radius = 5;
  }

  draw(
    { pose, plan, orbit, marks, lights }: FrameState,
    width: number,
    height: number,
    onto: CanvasRenderingContext2D,
  ): boolean {
    if (this.shared.isLost || !this.model) return false;
    if (this.generation !== this.shared.generation) {
      this.generation = this.shared.generation;
      this.applyOptions(this.options);
    }
    this.model.update(pose, plan, marks);
    for (const side of HAND_SIDES) {
      const model = this.hands[side];
      const hand = pose.hands[side];
      if (!model) continue;
      model.group.visible =
        hand !== undefined &&
        this.options.shownHands.includes(side) &&
        this.options.hand.opacity > 0.01;
      if (!hand) continue;
      model.update(hand);
      for (const name of FINGER_NAMES) {
        const light = lights.get(`${side}-${name}`);
        model.light(name, light?.color ?? "#000000", light?.strength ?? 0);
      }
    }
    this.placeBlobs(pose);
    this.camera.fov = fieldFor(width, height);
    this.camera.aspect = width / height;
    this.camera.position.set(...eyeOf(orbit));
    this.camera.lookAt(new Vector3(...orbit.target));
    this.camera.updateProjectionMatrix();
    this.shared.draw(this.scene, this.camera, width, height, onto);
    const { render } = this.shared.renderer.info;
    frameStats.handCalls += render.calls;
    frameStats.handTriangles += render.triangles;
    for (const side of HAND_SIDES)
      if (this.hands[side]?.group.visible) frameStats.handModels++;
    return true;
  }

  /** A small dark spot under every fingertip, darkest when it touches. */
  private placeBlobs(pose: LabPose): void {
    FINGERS.forEach((id, index) => {
      const blob = this.blobs[index];
      const finger = pose.fingers[id];
      const side = id.startsWith("left") ? "left" : "right";
      const isShown =
        this.options.quality.hasContactShadows &&
        this.options.hand.opacity > 0.25 &&
        finger !== undefined &&
        finger.control !== null &&
        this.options.shownHands.includes(side);
      blob.visible = false;
      if (!isShown || !this.model) return;
      const control = this.model.device.controls.find(
        (item) => item.id === finger.control,
      );
      if (
        !control ||
        control.kind === "lever" ||
        control.kind === "stick" ||
        control.normal[1] < 0.8
      )
        return;
      const top =
        control.at[1] - control.travel * (pose.depth[control.id] ?? 0);
      const height = Math.max(0, finger.tip[1] - finger.radius - top);
      const size = finger.radius * (2.3 + height * 1.6);
      blob.visible = height < 1.6;
      blob.position.set(finger.tip[0], top + 0.02, finger.tip[2]);
      blob.scale.set(size, 1, size);
      blob.material.opacity =
        0.75 * (1 - height / 1.6) * Math.min(1, this.options.hand.opacity);
    });
  }

  private dropHands(): void {
    for (const side of HAND_SIDES) this.hands[side]?.dispose();
    this.hands = {};
  }

  dispose(): void {
    this.dropHands();
    this.model?.dispose();
    this.desk.geometry.dispose();
    this.desk.material.dispose();
    this.blobs[0]?.geometry.dispose();
    this.blobs.forEach((blob) => blob.material.dispose());
    this.blobPicture.dispose();
    this.sun.shadow.map?.dispose();
    this.sun.dispose();
    if (!this.own) release();
  }
}
