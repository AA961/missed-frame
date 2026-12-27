import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  Path,
  Quaternion,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { ControlDef, DeviceDef } from "@/types/device";
import type { HandPlan, LabPose } from "@/engine/hands/motionPlan";
import type { Vec3 } from "@/engine/hands/math3";
import { ARMS, pressedArms } from "./arms";
import { Legends } from "./legends";
import { boxCap, keyCap, roundCap, slab } from "./loft";
import { padBody } from "./padBody";

export interface Palette {
  background: string;
  desk: string;
  case: string;
  plate: string;
  dark: string;
  cap: string;
  capUsed: string;
  legend: string;
}

/** What the picture should say about a control right now. */
export interface ControlMark {
  color: string;
  /** 0 is a hint, 1 is fully lit. */
  strength: number;
}

const UP = new Vector3(0, 1, 0);

interface Part {
  control: ControlDef;
  holder: Object3D;
  cap: Mesh<BufferGeometry, MeshStandardMaterial>;
  base: Color;
}

const capFor = (control: ControlDef, round: boolean): BufferGeometry => {
  const { shape, w, d, h, kind } = control;
  if (kind === "key") return keyCap(w, d, h);
  if (kind === "face") return roundCap(w, h, 0.16);
  if (shape === "round") return roundCap(w, h, 0.13);
  if (shape === "cross") return crossCap(w, h);
  return boxCap(w, d, h, round ? Math.min(w, d) * 0.3 : 0.25);
};

/** The plus shape of a d-pad, slightly hollow in the middle. */
const crossCap = (w: number, h: number): BufferGeometry => {
  const arm = w * 0.34;
  const parts = [boxCap(w, arm, h, 0.18), boxCap(arm, w, h, 0.18)];
  const merged = mergeGeometries(parts)!;
  parts.forEach((part) => part.dispose());
  return merged;
};

/** A device built from its description. Controls in use move on their own, everything else is one mesh. */
/** Set to look into the case of an arcade stick. */
export interface InsideView {
  threshold: number;
  throw: number;
}

const SWITCH_DEPTH = 1;
const GATE_DEPTH = 1.9;
const FOOT = 2.3;
const FOOT_RADIUS = 0.55;

export class DeviceModel {
  readonly group = new Group();
  readonly device: DeviceDef;
  private readonly parts = new Map<string, Part>();
  private readonly legends: Legends;
  private readonly arms: {
    mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
    x: number;
    y: number;
  }[] = [];
  private readonly garbage: { dispose: () => void }[] = [];
  private lever: Group | null = null;
  private readonly glow = new Color();
  private readonly switches: {
    material: MeshStandardMaterial;
    axis: 0 | 1;
    sign: 1 | -1;
  }[] = [];
  private readonly inside: InsideView | null;

  constructor(
    device: DeviceDef,
    used: ReadonlySet<string>,
    palette: Palette,
    detail: number,
    inside: InsideView | null = null,
  ) {
    this.device = device;
    this.inside = device.lever ? inside : null;
    this.legends = new Legends(device.controls);
    const make = (
      color: string,
      roughness: number,
      metalness = 0,
    ): MeshStandardMaterial =>
      this.keep(new MeshStandardMaterial({ color, roughness, metalness }));
    const tones = {
      case: make(palette.case, 0.52, 0.12),
      plate: make(palette.plate, 0.6, 0.1),
      dark: make(palette.dark, 0.7),
      screen: make("#10151b", 0.15, 0.2),
    };
    if (this.inside)
      for (const item of [tones.case, tones.plate])
        Object.assign(item, {
          transparent: true,
          opacity: 0.16,
          depthWrite: false,
        });
    if (device.body.kind === "slabs") {
      for (const item of device.body.slabs) {
        const mesh = new Mesh(
          this.keep(slab(item.w, item.d, item.from, item.to, item.radius)),
          tones[item.tone],
        );
        mesh.position.set(item.x, 0, item.z);
        if (item.turn) mesh.rotation.y = (item.turn * Math.PI) / 180;
        mesh.castShadow = !this.inside;
        mesh.receiveShadow = !this.inside;
        mesh.userData.role = "still";
        this.group.add(mesh);
      }
    } else {
      const mesh = new Mesh(
        this.keep(padBody(device.body.style, detail)),
        make(palette.case, 0.46, 0.04),
      );
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.role = "still";
      this.group.add(mesh);
    }

    const signs = this.keep(
      new MeshBasicMaterial({
        map: this.legends.texture,
        transparent: true,
        depthWrite: false,
        color: palette.legend,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      }),
    );
    const still: BufferGeometry[] = [];
    const stillSigns: BufferGeometry[] = [];
    for (const control of device.controls) {
      const holder = new Object3D();
      holder.position.set(...control.at);
      holder.quaternion.setFromUnitVectors(UP, new Vector3(...control.normal));
      if (control.turn)
        holder.quaternion.multiply(
          new Quaternion().setFromAxisAngle(UP, (control.turn * Math.PI) / 180),
        );
      holder.updateMatrix();
      if (control.kind === "lever") {
        this.buildLever(control, palette, make);
        continue;
      }
      if (control.kind === "stick") {
        this.buildStick(control, holder, palette, used, signs);
        continue;
      }
      const geometry = capFor(control, device.body.kind === "pad");
      const signSize =
        control.kind === "key"
          ? Math.min(1.25, control.h > 0.5 ? 1.12 : 1.2)
          : Math.min(control.w, control.d) *
            (control.kind === "face" ? 0.92 : 0.72);
      const sign = this.legends.sign(control, signSize);
      if (sign && control.kind === "key")
        sign.translate(0, 0, control.h > 0.5 ? -0.08 : 0);
      if (used.has(control.id)) {
        const { cap } = this.addPart(
          control,
          holder,
          geometry,
          sign,
          signs,
          control.tint ?? palette.capUsed,
        );
        if (control.id === device.mover && control.shape === "cross")
          this.addArms(control, cap);
      } else {
        still.push(geometry.applyMatrix4(holder.matrix));
        if (sign) stillSigns.push(sign.applyMatrix4(holder.matrix));
      }
    }
    if (still.length) this.addStill(still, make(palette.cap, 0.62), true);
    if (stillSigns.length)
      this.addStill(
        stillSigns,
        this.keep(
          new MeshBasicMaterial({
            map: this.legends.texture,
            transparent: true,
            depthWrite: false,
            opacity: 0.55,
            color: palette.legend,
            polygonOffset: true,
            polygonOffsetFactor: -1,
          }),
        ),
        false,
      );
    if (device.body.kind === "slabs") this.addRims(tones.dark);
  }

  private keep<T extends { dispose: () => void }>(item: T): T {
    this.garbage.push(item);
    return item;
  }

  private addStill(
    pieces: BufferGeometry[],
    material: MeshStandardMaterial | MeshBasicMaterial,
    isSolid: boolean,
  ): void {
    const merged = this.keep(mergeGeometries(pieces)!);
    pieces.forEach((piece) => piece.dispose());
    const mesh = new Mesh(merged, material);
    mesh.castShadow = isSolid;
    mesh.receiveShadow = isSolid;
    if (!isSolid) mesh.renderOrder = 1;
    mesh.userData.role = "still";
    this.group.add(mesh);
  }

  /** Plates on the arms of a d-pad, so the pressed side can be told from the rest. */
  private addArms(control: ControlDef, cap: Mesh): void {
    const width = control.w * 0.34;
    const length = (control.w - width) / 2;
    for (const [x, y] of ARMS) {
      const mesh = new Mesh(
        this.keep(
          boxCap(
            x ? length : width * 0.9,
            x ? width * 0.9 : length,
            0.08,
            0.12,
          ),
        ),
        this.keep(new MeshStandardMaterial({ roughness: 0.5 })),
      );
      mesh.position.set(
        (x * (width + length)) / 2,
        0.05,
        (-y * (width + length)) / 2,
      );
      mesh.visible = false;
      cap.add(mesh);
      this.arms.push({ mesh, x, y });
    }
  }

  private addPart(
    control: ControlDef,
    holder: Object3D,
    geometry: BufferGeometry,
    sign: BufferGeometry | null,
    signs: MeshBasicMaterial,
    color: string,
  ): Part {
    const material = this.keep(
      new MeshStandardMaterial({ color, roughness: 0.5 }),
    );
    const cap = new Mesh(this.keep(geometry), material);
    cap.castShadow = true;
    cap.receiveShadow = true;
    holder.add(cap);
    if (sign) {
      const mesh = new Mesh(this.keep(sign), signs);
      mesh.renderOrder = 1;
      cap.add(mesh);
    }
    this.group.add(holder);
    const part = { control, holder, cap, base: new Color(color) };
    this.parts.set(control.id, part);
    return part;
  }

  /** The dark ring that an arcade button sits in. */
  private addRims(material: MeshStandardMaterial): void {
    const rims = this.device.controls
      .filter((item) => item.kind === "button" && item.shape === "round")
      .map((item) => {
        const rim = new TorusGeometry(item.w / 2 + 0.08, 0.13, 8, 36);
        rim.rotateX(Math.PI / 2);
        rim.translate(item.at[0], item.at[1] - item.h, item.at[2]);
        return rim;
      });
    if (rims.length) this.addStill(rims, material, true);
  }

  private buildLever(
    control: ControlDef,
    palette: Palette,
    make: (
      color: string,
      roughness: number,
      metalness?: number,
    ) => MeshStandardMaterial,
  ): void {
    const def = this.device.lever!;
    const arm = def.height + def.pivot;
    const lever = new Group();
    lever.position.set(control.at[0], control.at[1] - arm, control.at[2]);
    const add = (
      geometry: BufferGeometry,
      material: MeshStandardMaterial,
    ): Mesh<BufferGeometry, MeshStandardMaterial> => {
      const mesh = new Mesh(this.keep(geometry), material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      lever.add(mesh);
      return mesh;
    };
    const shaft = new CylinderGeometry(0.4, 0.4, arm - 0.6, 20);
    shaft.translate(0, (arm - 0.6) / 2, 0);
    add(shaft, make("#c9ced3", 0.28, 0.85));
    const washer = new CylinderGeometry(1.7, 1.75, 0.14, 40);
    washer.translate(0, def.pivot + 0.12, 0);
    add(washer, make(palette.dark, 0.55));
    const top =
      def.top === "ball"
        ? new SphereGeometry(1.75, 40, 28).translate(0, arm, 0)
        : new LatheGeometry(
            [
              [0.0, 1.95],
              [0.7, 1.86],
              [1.2, 1.5],
              [1.42, 0.9],
              [1.4, 0.2],
              [1.2, -0.8],
              [0.86, -1.9],
              [0.62, -2.6],
              [0.6, -2.9],
              [0.0, -2.95],
            ]
              .reverse()
              .map(([x, y]) => new Vector2(x, y)),
            36,
          ).translate(0, arm, 0);
    const material = this.keep(
      new MeshStandardMaterial({
        color: control.tint ?? "#c8323c",
        roughness: 0.22,
      }),
    );
    const cap = add(top, material);
    this.lever = lever;
    this.group.add(lever);
    if (this.inside) this.buildInside(control, palette, make, add);
    this.parts.set(control.id, {
      control,
      holder: lever,
      cap,
      base: new Color(control.tint ?? "#c8323c"),
    });
  }

  /** The shaft below the pivot, the four switches and the gate. A simulation of how such a lever is built. */
  private buildInside(
    control: ControlDef,
    palette: Palette,
    make: (
      color: string,
      roughness: number,
      metalness?: number,
    ) => MeshStandardMaterial,
    add: (geometry: BufferGeometry, material: MeshStandardMaterial) => Mesh,
  ): void {
    const def = this.device.lever!;
    const view = this.inside!;
    const arm = def.height + def.pivot;
    const base: Vec3 = [control.at[0], control.at[1] - arm, control.at[2]];
    const foot = new CylinderGeometry(
      FOOT_RADIUS,
      FOOT_RADIUS,
      FOOT,
      24,
    ).translate(0, -FOOT / 2, 0);
    add(foot, make("#e8e2d0", 0.5));
    const reachAt = (share: number, depth: number): number =>
      Math.tan(
        Math.asin(Math.min(0.6, (share * def.throw * view.throw) / arm)),
      ) * depth;
    const push = reachAt(view.threshold, SWITCH_DEPTH);
    for (const [axis, sign] of [
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
    ] as const) {
      const material = make("#39424b", 0.6);
      const mesh = new Mesh(
        this.keep(
          axis === 0
            ? new BoxGeometry(0.7, 0.8, 1.9)
            : new BoxGeometry(1.9, 0.8, 0.7),
        ),
        material,
      );
      // The foot moves against the top, so the switch for right sits on the left.
      const offset = -sign * (FOOT_RADIUS + push + 0.35);
      mesh.position.set(
        base[0] + (axis === 0 ? offset : 0),
        base[1] - SWITCH_DEPTH,
        base[2] - (axis === 1 ? offset : 0),
      );
      this.group.add(mesh);
      this.switches.push({ material, axis, sign });
    }
    const plate = new Shape();
    const half = 3.1;
    plate
      .moveTo(-half, -half)
      .lineTo(half, -half)
      .lineTo(half, half)
      .lineTo(-half, half)
      .closePath();
    const hole = new Path();
    const straight = reachAt(1, GATE_DEPTH) + FOOT_RADIUS;
    const share =
      def.gate === "square" ? 1 : def.gate === "octagon" ? 0.707 * 1.08 : 0.707;
    if (def.gate === "circle")
      hole.absarc(0, 0, straight, 0, Math.PI * 2, true);
    else {
      const d = straight * share;
      const corners =
        def.gate === "square"
          ? [
              [1, 1],
              [-1, 1],
              [-1, -1],
              [1, -1],
            ].map(([x, y]) => [x * straight, y * straight])
          : [
              [straight, 0],
              [d, d],
              [0, straight],
              [-d, d],
              [-straight, 0],
              [-d, -d],
              [0, -straight],
              [d, -d],
            ];
      corners.forEach(([x, y], index) =>
        index ? hole.lineTo(x, y) : hole.moveTo(x, y),
      );
      hole.closePath();
    }
    plate.holes.push(hole);
    const gate = new Mesh(
      this.keep(
        new ExtrudeGeometry(plate, { depth: 0.3, bevelEnabled: false }).rotateX(
          -Math.PI / 2,
        ),
      ),
      make(palette.capUsed, 0.6),
    );
    gate.position.set(base[0], base[1] - GATE_DEPTH - 0.15, base[2]);
    gate.userData.role = "still";
    this.group.add(gate);
  }

  private buildStick(
    control: ControlDef,
    holder: Object3D,
    palette: Palette,
    used: ReadonlySet<string>,
    signs: MeshBasicMaterial,
  ): void {
    const arm = 1.9;
    const pivot = new Group();
    pivot.position
      .copy(holder.position)
      .addScaledVector(new Vector3(...control.normal), -arm);
    const r = control.w / 2;
    const cap = new LatheGeometry(
      [
        [0, -0.62],
        [r * 0.5, -0.6],
        [r * 0.86, -0.42],
        [r, -0.22],
        [r, -0.06],
        [r * 0.93, 0.02],
        [r * 0.8, 0],
        [r * 0.55, -0.07],
        [0, -0.1],
      ].map(([x, y]) => new Vector2(x, y)),
      36,
    ).translate(0, arm, 0);
    const material = this.keep(
      new MeshStandardMaterial({
        color: used.has(control.id) ? palette.capUsed : palette.cap,
        roughness: 0.75,
      }),
    );
    const mesh = new Mesh(this.keep(cap), material);
    const neck = new Mesh(
      this.keep(
        new CylinderGeometry(0.42, 0.62, arm, 18).translate(
          0,
          arm / 2 - 0.3,
          0,
        ),
      ),
      material,
    );
    for (const item of [mesh, neck]) {
      item.castShadow = true;
      item.receiveShadow = true;
      pivot.add(item);
    }
    const socket = new Mesh(
      this.keep(new TorusGeometry(r * 1.2, 0.2, 10, 40).rotateX(Math.PI / 2)),
      this.keep(
        new MeshStandardMaterial({ color: palette.dark, roughness: 0.6 }),
      ),
    );
    socket.position
      .copy(holder.position)
      .addScaledVector(new Vector3(...control.normal), -0.95);
    socket.userData.role = "still";
    this.group.add(socket);
    const sign = this.legends.sign(control, control.w * 0.5);
    if (sign) {
      const plate = new Mesh(this.keep(sign), signs);
      plate.position.y = arm - 0.06;
      plate.renderOrder = 1;
      pivot.add(plate);
    }
    this.group.add(pivot);
    this.parts.set(control.id, {
      control,
      holder: pivot,
      cap: mesh,
      base: material.color.clone(),
    });
  }

  /** Moves every control to match a pose, and lights the ones that matter. */
  update(
    pose: LabPose,
    plan: HandPlan,
    marks: ReadonlyMap<string, ControlMark>,
  ): void {
    this.lightSwitches(pose);
    for (const { control, holder, cap, base } of this.parts.values()) {
      const isMover = control === plan.mover;
      if (control.kind === "lever" || control.kind === "stick") {
        const { axis, angle } = isMover
          ? plan.leanOf(pose.lean)
          : { axis: [1, 0, 0] as const, angle: 0 };
        holder.quaternion.setFromAxisAngle(
          new Vector3(axis[0], axis[1], axis[2]),
          angle,
        );
        if (control.kind === "stick")
          cap.position.y = -(pose.depth[control.id] ?? 0) * 0.15;
      } else {
        cap.position.y = -control.travel * (pose.depth[control.id] ?? 0);
        if (isMover) {
          const { axis, angle } = plan.leanOf(pose.lean);
          cap.quaternion.setFromAxisAngle(
            new Vector3(axis[0], axis[1], axis[2]),
            angle,
          );
        }
      }
      const mark = marks.get(control.id);
      const { material } = cap;
      material.color.copy(base);
      material.emissive.setRGB(0, 0, 0);
      const hasArms = isMover && this.arms.length > 0;
      if (hasArms) this.lightArms(pose, mark);
      if (mark && !hasArms) {
        this.glow.set(mark.color);
        material.color.lerp(this.glow, 0.18 + 0.72 * mark.strength);
        material.emissive
          .copy(this.glow)
          .multiplyScalar(0.06 + 0.3 * mark.strength);
      }
    }
  }

  private lightArms(pose: LabPose, mark: ControlMark | undefined): void {
    const pressed = pressedArms(pose.lean);
    for (const { mesh, x, y } of this.arms) {
      mesh.visible =
        mark !== undefined && pressed.some(([px, py]) => px === x && py === y);
      if (!mesh.visible) continue;
      mesh.material.color.set(mark!.color);
      mesh.material.emissive.set(mark!.color).multiplyScalar(0.35);
    }
  }

  private lightSwitches(pose: LabPose): void {
    for (const { material, axis, sign } of this.switches) {
      const isClosed = pose.lean[axis] * sign >= this.inside!.threshold - 0.01;
      material.color.set(isClosed ? "#58d68d" : "#39424b");
      material.emissive.set(isClosed ? "#1f6b40" : "#000000");
    }
  }

  get hasLever(): boolean {
    return this.lever !== null;
  }

  dispose(): void {
    this.garbage.forEach((item) => item.dispose());
    this.legends.dispose();
    this.group.removeFromParent();
  }
}
