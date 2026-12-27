import {
  Bone,
  Color,
  CylinderGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Quaternion,
  Skeleton,
  SkinnedMesh,
  Vector2,
  Vector3,
  Vector4,
  type BufferGeometry,
  type WebGLProgramParametersWithUniforms,
} from "three";
import {
  BIND_FRAMES,
  BONES,
  FINGER_NAMES,
  type FingerName,
  type HandSide,
} from "@/engine/hands/rig";
import type { HandPose } from "@/engine/hands/motionPlan";
import type { Frame } from "@/engine/hands/math3";
import { FINGER_COLORS } from "@/engine/hands/fingerAssignment";
import { handGeometry } from "./handMesh";

export interface HandLook {
  skin: string;
  /** Fabric or plastic instead of skin: no nails, no blood under the surface. */
  isGlove: boolean;
  /** See-through in the middle and clear at the edge, so the buttons under the hand stay readable. */
  isGlass?: boolean;
  /** Fine lines over the surface, so bent joints can be read. */
  hasMesh?: boolean;
  /** Few flat faces. Quick to draw. */
  isFacet?: boolean;
  /** Only fingers that do something can be seen. */
  isMarks?: boolean;
  /** How strongly each finger wears its own colour. */
  tint: number;
  opacity: number;
  palmOpacity: number;
  /** Only the last bones stay visible. */
  hasTipsOnly: boolean;
  sleeve: string;
}

/** What it takes to draw the skin without the shader below. */
export interface HandShading {
  isMirrored: boolean;
  material: MeshStandardMaterial;
  uniforms: HandModel["uniforms"];
}

const bindInverse = BIND_FRAMES.map(({ o, x, y, z }) =>
  new Matrix4()
    .set(
      x[0],
      y[0],
      z[0],
      o[0],
      x[1],
      y[1],
      z[1],
      o[1],
      x[2],
      y[2],
      z[2],
      o[2],
      0,
      0,
      0,
      1,
    )
    .invert(),
);
const setFrame = (matrix: Matrix4, { o, x, y, z }: Frame): Matrix4 =>
  matrix.set(
    x[0],
    y[0],
    z[0],
    o[0],
    x[1],
    y[1],
    z[1],
    o[1],
    x[2],
    y[2],
    z[2],
    o[2],
    0,
    0,
    0,
    1,
  );

const HEAD = /* glsl */ `
attribute vec2 finger;
attribute vec3 nail;
attribute float knuckle;
varying vec2 vFinger;
varying vec3 vNail;
varying float vKnuckle;
varying float vAlong;
`;
const FRAGMENT_HEAD = /* glsl */ `
varying vec2 vFinger;
varying vec3 vNail;
varying float vKnuckle;
varying float vAlong;
uniform vec3 uFingerColor[5];
uniform vec4 uLight[5];
uniform float uTint;
uniform float uGlove;
uniform float uTips;
uniform float uGlass;
uniform float uMarks;
uniform float uPalm;
uniform vec2 uNail[5];
`;

/** One animated hand with a forearm. The skin follows the solved joints and nothing else. */
export class HandModel {
  readonly group = new Group();
  readonly side: HandSide;
  private readonly skeleton: Skeleton;
  private readonly skin: SkinnedMesh;
  private readonly veil: SkinnedMesh;
  private readonly mesh: SkinnedMesh;
  private readonly lines: MeshBasicMaterial;
  private readonly arm: Group;
  private readonly material: MeshStandardMaterial;
  private readonly hidden: MeshBasicMaterial;
  private readonly sleeveMaterial: MeshStandardMaterial;
  readonly uniforms = {
    uFingerColor: {
      value: FINGER_NAMES.map((name) => new Color(FINGER_COLORS[name])),
    },
    uLight: { value: FINGER_NAMES.map(() => new Vector4(0, 0, 0, 0)) },
    uTint: { value: 0 },
    uGlove: { value: 0 },
    uTips: { value: 0 },
    uGlass: { value: 0 },
    uMarks: { value: 0 },
    uPalm: { value: 1 },
    // Half width and length of each nail.
    uNail: {
      value: [
        [0.62, 0.86],
        [0.48, 0.7],
        [0.5, 0.74],
        [0.46, 0.7],
        [0.38, 0.6],
      ].map(([w, l]) => new Vector2(w, l)),
    },
  };
  private readonly armGeometry: BufferGeometry[];
  private readonly scratch = new Matrix4();

  constructor(side: HandSide, level: number) {
    this.side = side;
    const geometry = handGeometry(level, side === "right");
    const bones = Array.from({ length: BONES }, () => {
      const bone = new Bone();
      bone.matrixAutoUpdate = false;
      bone.matrixWorldAutoUpdate = false;
      return bone;
    });
    this.skeleton = new Skeleton(bones, bindInverse);
    this.material = new MeshStandardMaterial({
      roughness: 0.58,
      transparent: true,
    });
    this.material.onBeforeCompile = (shader) => this.extend(shader);
    this.hidden = new MeshBasicMaterial({ colorWrite: false });
    const build = (
      material: MeshStandardMaterial | MeshBasicMaterial,
      shape = geometry,
    ): SkinnedMesh => {
      const mesh = new SkinnedMesh(shape, material);
      mesh.bind(this.skeleton, new Matrix4());
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return mesh;
    };
    // Drawing the depth first keeps see-through hands clean: the far side of a finger never shows.
    this.veil = build(this.hidden);
    this.veil.renderOrder = 4;
    this.veil.userData.role = "veil";
    this.skin = build(this.material);
    this.skin.renderOrder = 5;
    this.skin.castShadow = true;
    this.skin.receiveShadow = true;
    this.skin.userData = {
      role: "skin",
      hand: {
        isMirrored: side === "right",
        material: this.material,
        uniforms: this.uniforms,
      } satisfies HandShading,
    };

    this.lines = new MeshBasicMaterial({
      color: "#dcebff",
      wireframe: true,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    });
    this.lines.onBeforeCompile = (shader) => {
      // Just above the skin, so the lines are not cut up by it.
      shader.vertexShader = shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\ntransformed += normal * 0.025;",
      );
    };
    this.mesh = build(this.lines, handGeometry(0, side === "right"));
    this.mesh.renderOrder = 6;
    this.mesh.userData.role = "lines";

    this.arm = new Group();
    this.arm.matrixAutoUpdate = false;
    this.sleeveMaterial = new MeshStandardMaterial({
      roughness: 0.92,
      transparent: true,
    });
    const sleeve = new CylinderGeometry(3.05, 4.5, 26, 28, 6, true);
    sleeve.translate(0, -13 - 1.35, 0);
    const cuff = new CylinderGeometry(3.13, 3.16, 1.5, 28, 1, true);
    cuff.translate(0, -1.95, 0);
    const hem = new CylinderGeometry(3.05, 2.55, 0.3, 28, 1, true);
    hem.translate(0, -1.2 + 0.12, 0);
    this.armGeometry = [sleeve, cuff, hem];
    for (const piece of this.armGeometry) {
      const mesh = new Mesh(piece, this.sleeveMaterial);
      mesh.renderOrder = 6;
      mesh.castShadow = true;
      mesh.userData.role = "sleeve";
      this.arm.add(mesh);
    }
    this.group.add(this.arm);
  }

  private extend(shader: WebGLProgramParametersWithUniforms): void {
    Object.assign(shader.uniforms, this.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${HEAD}`)
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvFinger = finger; vNail = nail; vKnuckle = knuckle; vAlong = position.z;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${FRAGMENT_HEAD}`)
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        int fingerIndex = int(vFinger.x + 0.5);
        float isFinger = smoothstep(0.55, 0.9, vFinger.y);
        vec2 nailSize = uNail[fingerIndex];
        // The nail lies on the back of the last bone, near its end.
        vec2 onNail = vec2(vNail.x / nailSize.x, (vNail.z + nailSize.y * 0.55 + (fingerIndex == 0 ? 1.15 : 1.05)) / nailSize.y);
        float corner = pow(abs(onNail.x), 3.2) + pow(abs(onNail.y), 3.2);
        float isNail = (1.0 - smoothstep(0.86, 1.0, corner)) * step(0.05, vNail.y) * isFinger * (1.0 - uGlove);
        float rim = smoothstep(0.62, 0.9, corner) * isNail;
        // Creases over the middle joints and a little more blood in the tips and knuckles.
        float crease = (1.0 - smoothstep(0.0, 0.07, abs(abs(vKnuckle) - 0.16))) * step(0.0, vNail.y + 2.0) * isFinger * (1.0 - uGlove);
        float blush = (1.0 - smoothstep(0.2, 1.1, abs(vKnuckle))) * 0.35 + smoothstep(-0.4, -1.9, vNail.z) * 0.55;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.04, 0.84, 0.8), blush * isFinger * (1.0 - uGlove));
        diffuseColor.rgb *= 1.0 - crease * 0.10;
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, vec3(0.93, 0.74, 0.7), 0.55), isNail);
        diffuseColor.rgb *= 1.0 - rim * 0.16;
        diffuseColor.rgb = mix(diffuseColor.rgb, uFingerColor[fingerIndex], uTint * isFinger * (1.0 - isNail * 0.35));
        vec4 lit = uLight[fingerIndex];
        float isOuter = smoothstep(-4.2, -7.5, vAlong) * isFinger;
        diffuseColor.rgb = mix(diffuseColor.rgb, lit.rgb, lit.a * 0.72 * isOuter);
        float isTip = smoothstep(0.5, -0.1, vNail.z) * isFinger;
        diffuseColor.a *= mix(mix(uPalm, 1.0, isFinger), isTip, uTips);
        float turned = 1.0 - clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0.0, 1.0);
        diffuseColor.a *= mix(1.0, 0.42 + 1.5 * turned * turned + 0.35 * lit.a * isOuter, uGlass);
        diffuseColor.a *= mix(1.0, lit.a * isFinger * smoothstep(-2.5, -5.5, vAlong), uMarks);
        if (diffuseColor.a < 0.02) discard;`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.28, isNail);",
      )
      .replace(
        "#include <emissivemap_fragment>",
        /* glsl */ `#include <emissivemap_fragment>
        totalEmissiveRadiance += lit.rgb * lit.a * 0.16 * isOuter;
        // Light bleeding through skin at grazing angles.
        float edge = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 3.0);
        totalEmissiveRadiance += diffuseColor.rgb * vec3(0.5, 0.16, 0.1) * edge * (1.0 - uGlove) * 0.55;
        totalEmissiveRadiance += diffuseColor.rgb * turned * uGlass * 0.45;`,
      );
  }

  setLook(look: HandLook): void {
    this.material.color.set(look.skin);
    this.material.roughness = look.isGlove ? 0.8 : 0.56;
    this.material.opacity = look.opacity;
    this.uniforms.uTint.value = look.tint;
    this.uniforms.uGlove.value = look.isGlove ? 1 : 0;
    this.uniforms.uTips.value = look.hasTipsOnly ? 1 : 0;
    this.uniforms.uGlass.value = look.isGlass ? 1 : 0;
    this.uniforms.uMarks.value = look.isMarks ? 1 : 0;
    this.uniforms.uPalm.value = look.palmOpacity;
    this.mesh.visible =
      look.hasMesh === true && !look.hasTipsOnly && look.palmOpacity > 0.5;
    this.lines.opacity = 0.2 * look.opacity;
    if (this.material.flatShading !== (look.isFacet === true)) {
      this.material.flatShading = look.isFacet === true;
      this.material.needsUpdate = true;
    }
    this.sleeveMaterial.color.set(look.sleeve);
    this.sleeveMaterial.opacity =
      look.hasTipsOnly || look.isMarks
        ? 0
        : Math.min(1, look.opacity * look.palmOpacity) *
          (look.isGlass ? 0.55 : 1);
    this.arm.visible = this.sleeveMaterial.opacity > 0.02;
    this.veil.visible =
      !look.hasTipsOnly && !look.isMarks && look.palmOpacity > 0.98;
    const isSolid =
      look.opacity > 0.98 &&
      look.palmOpacity > 0.98 &&
      !look.hasTipsOnly &&
      !look.isGlass &&
      !look.isMarks;
    this.material.transparent = !isSolid;
    this.sleeveMaterial.transparent = !isSolid;
    this.material.depthWrite = !look.hasTipsOnly && !look.isMarks;
    this.skin.castShadow =
      look.opacity > 0.3 && !look.hasTipsOnly && !look.isMarks;
  }

  /** Lights a finger in its colour, from 0 to 1. */
  light(name: FingerName, color: string, strength: number): void {
    const target = this.uniforms.uLight.value[FINGER_NAMES.indexOf(name)];
    const { r, g, b } = lightColor.set(color);
    target.set(r, g, b, strength);
  }

  update(pose: HandPose): void {
    pose.bones.forEach((frame, index) =>
      setFrame(this.skeleton.bones[index].matrixWorld, frame),
    );
    const { palm, elbow, size } = pose;
    // The forearm leaves the wrist toward the elbow, so arm and hand always meet.
    const wrist = new Vector3(...palm.o);
    const reach = new Vector3(...elbow).sub(wrist).normalize();
    const turn = new Quaternion().setFromUnitVectors(DOWN, reach);
    this.arm.matrix.compose(
      wrist.addScaledVector(reach, 0.2 * size),
      turn,
      new Vector3(size, size, size),
    );
    this.arm.matrix.multiply(this.scratch.makeScale(1, 1, 0.84));
    this.arm.matrixWorldNeedsUpdate = true;
  }

  dispose(): void {
    this.material.dispose();
    this.hidden.dispose();
    this.lines.dispose();
    this.sleeveMaterial.dispose();
    this.armGeometry.forEach((piece) => piece.dispose());
    this.skeleton.dispose();
    this.group.removeFromParent();
  }
}

const DOWN = new Vector3(0, -1, 0);
const lightColor = new Color();
