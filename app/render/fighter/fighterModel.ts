import {
  Bone,
  BufferAttribute,
  BufferGeometry,
  Color,
  Matrix4,
  MeshDepthMaterial,
  MeshStandardMaterial,
  Quaternion,
  RGBADepthPacking,
  Skeleton,
  SkinnedMesh,
  Vector3,
  Vector4,
  type WebGLProgramParametersWithUniforms,
} from "three";
import meta from "@/assets/fighter/fighter.json";
import {
  AT,
  BONE_NAMES,
  solveBody,
  type Body,
  type Pose,
} from "@/engine/simulation/skeleton";
import { fighterGeometry, PART_NAMES } from "./asset";
import { MUSCLES } from "./muscles";
import type { Outfit } from "./outfits";

const rest = meta.joints as unknown as Record<string, [number, number, number]>;
const inverses = BONE_NAMES.map((name) =>
  new Matrix4().makeTranslation(-rest[name][0], -rest[name][1], -rest[name][2]),
);

const painted = (outfit: Outfit): BufferGeometry => {
  const base = fighterGeometry();
  const geometry = new BufferGeometry();
  geometry.setIndex(base.getIndex());
  for (const name of Object.keys(base.attributes))
    geometry.setAttribute(name, base.getAttribute(name));
  const info = base.getAttribute("info");
  const colors = PART_NAMES.map((name) => new Color(outfit.colors[name]));
  const rough = PART_NAMES.map((name) => outfit.rough[name] ?? 0.6);
  const color = new Float32Array(info.count * 3);
  const surface = new Float32Array(info.count * 2);
  for (let index = 0; index < info.count; index++) {
    const part = info.getX(index);
    const paint = info.getZ(index) / 255;
    colors[part].toArray(color, index * 3);
    for (let axis = 0; axis < 3; axis++) color[index * 3 + axis] *= paint;
    surface[index * 2] = rough[part];
    surface[index * 2 + 1] =
      PART_NAMES[part] === "skin" || PART_NAMES[part] === "lips" ? 1 : 0;
  }
  geometry.setAttribute("color", new BufferAttribute(color, 3));
  geometry.setAttribute("surface", new BufferAttribute(surface, 2));
  return geometry;
};

const VERTEX_HEAD = /* glsl */ `
attribute vec4 info;
attribute vec3 openHand;
attribute vec4 limb;
uniform vec2 uOpen;
uniform vec3 uCloth[2];
`;
const OPEN_HAND = /* glsl */ `
transformed += openHand * (position.z < 0.0 ? uOpen.x : uOpen.y);
`;
/** Loose cloth trails behind the legs. */
const CLOTH = /* glsl */ `
transformed += uCloth[position.z < 0.0 ? 0 : 1] * (info.w / 255.0);
`;

export type LimbGlow = [
  left: number,
  right: number,
  leftLeg: number,
  rightLeg: number,
];

/** One fighter: the solved bones move the skin and nothing else does. */
export class FighterModel {
  readonly mesh: SkinnedMesh;
  body: Body | null = null;
  private readonly skeleton: Skeleton;
  private readonly material: MeshStandardMaterial;
  private readonly uniforms = {
    uOpen: { value: [0, 0] },
    uCloth: { value: [new Vector3(), new Vector3()] },
    uGlow: { value: new Vector4() },
    uGlowLeft: { value: new Color("#2f9bff") },
    uGlowRight: { value: new Color("#ff4d3d") },
    uRim: { value: new Color("#cfe2ff") },
    uRimPower: { value: 0.55 },
    uGhost: { value: 0 },
    uGhostColor: { value: new Color("#7fe3f2") },
  };
  private readonly at = new Vector3();
  private readonly turn = new Quaternion();
  private readonly one = new Vector3(1, 1, 1);

  constructor(outfit: Outfit) {
    const bones = BONE_NAMES.map(() => {
      const bone = new Bone();
      bone.matrixAutoUpdate = false;
      bone.matrixWorldAutoUpdate = false;
      return bone;
    });
    this.skeleton = new Skeleton(bones, inverses);
    this.material = new MeshStandardMaterial({
      vertexColors: true,
      roughness: 1,
      metalness: 0,
    });
    this.material.onBeforeCompile = (shader) => this.extend(shader);
    this.mesh = new SkinnedMesh(painted(outfit), this.material);
    this.mesh.bindMode = "detached";
    this.mesh.bind(this.skeleton, new Matrix4());
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
    depth.onBeforeCompile = (shader) => this.extendVertex(shader);
    this.mesh.customDepthMaterial = depth;
  }

  private extendVertex(shader: WebGLProgramParametersWithUniforms): void {
    Object.assign(shader.uniforms, this.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>${VERTEX_HEAD}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>${OPEN_HAND}`)
      .replace(
        "#include <skinning_vertex>",
        `#include <skinning_vertex>${CLOTH}`,
      );
  }

  private extend(shader: WebGLProgramParametersWithUniforms): void {
    this.extendVertex(shader);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute vec2 surface;\nvarying vec2 vSurface;\nvarying float vShade;\nvarying vec4 vLimb;\nvarying vec3 vRest;\nvarying float vFront;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvSurface = surface; vShade = info.y / 255.0; vLimb = limb; vRest = position; vFront = normal.x;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
varying vec2 vSurface; varying float vShade; varying vec4 vLimb; varying vec3 vRest; varying float vFront;
uniform vec4 uGlow; uniform vec3 uGlowLeft; uniform vec3 uGlowRight; uniform vec3 uRim; uniform float uRimPower; uniform float uGhost; uniform vec3 uGhostColor;
${MUSCLES}`,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
float sky = clamp(vShade * 1.25, 0.0, 1.0);
float relief = vSurface.y > 0.5 ? muscles(vRest, vFront) : 0.0;
// Light that gets under the skin leaves the folds warm instead of grey.
diffuseColor.rgb *= mix(vec3(mix(0.3, 1.0, sky)), pow(vec3(max(sky, 0.02)), vec3(0.55, 0.95, 1.1)) * 0.92 + 0.08, vSurface.y);
diffuseColor.rgb *= 1.0 + relief * vec3(0.26, 0.34, 0.36);`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        /* glsl */ `if (vSurface.y > 0.5) {
  vec2 slope = vec2(muscles(vRest + dFdx(vRest), vFront) - relief, muscles(vRest + dFdy(vRest), vFront) - relief) * 0.0065;
  normal = bent(-vViewPosition, normal, slope, faceDirection);
}`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        "float roughnessFactor = vSurface.x;",
      )
      .replace(
        "#include <emissivemap_fragment>",
        /* glsl */ `#include <emissivemap_fragment>
float edge = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 3.2);
totalEmissiveRadiance += uRim * edge * uRimPower * (0.35 + 0.65 * sky);
float left = max(vLimb.x * uGlow.x, vLimb.z * uGlow.z);
float right = max(vLimb.y * uGlow.y, vLimb.w * uGlow.w);
totalEmissiveRadiance += (uGlowLeft * left + uGlowRight * right) * (0.55 + edge * 1.4);`,
      )
      .replace(
        "#include <opaque_fragment>",
        /* glsl */ `outgoingLight = mix(outgoingLight, uGhostColor * (0.25 + 0.55 * dot(outgoingLight, vec3(0.4))) + uGhostColor * edge * 0.8, uGhost);
#include <opaque_fragment>`,
      );
  }

  /** Puts the fighter on the floor. `face` is 1 when the opponent is on the right. */
  place(x: number, z: number, face: 1 | -1): void {
    this.mesh.matrix
      .makeRotationY(face === 1 ? 0 : Math.PI)
      .setPosition(x, 0, z);
    this.mesh.matrixWorldNeedsUpdate = true;
  }

  setPose(pose: Pose, body: Body = solveBody(pose)): Body {
    this.body = body;
    body.forEach(({ at, turn }, index) => {
      this.skeleton.bones[index].matrixWorld.compose(
        this.at.set(...at),
        this.turn.set(...turn),
        this.one,
      );
    });
    this.uniforms.uOpen.value = [pose[AT.armL + 6], pose[AT.armR + 6]];
    return body;
  }

  setBone(index: number, at: Vector3, turn: Quaternion): void {
    this.skeleton.bones[index].matrixWorld.compose(at, turn, this.one);
  }
  /** How far the loose cloth of one leg stays behind. */
  setCloth(leg: number, lag: Vector3): void {
    this.uniforms.uCloth.value[leg].copy(lag);
  }

  setLook(
    glow: LimbGlow,
    rim: string,
    rimPower: number,
    isGhost: boolean,
  ): void {
    this.uniforms.uGlow.value.set(...glow);
    this.uniforms.uRim.value.set(rim);
    this.uniforms.uRimPower.value = rimPower;
    this.uniforms.uGhost.value = isGhost ? 0.85 : 0;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.mesh.customDepthMaterial?.dispose();
    this.skeleton.dispose();
  }
}
