import {
  Color,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
  Vector4,
} from "three";
import { BONE_NAMES, type Body } from "@/engine/simulation/skeleton";

const SHADOW_VERTEX = /* glsl */ `
varying vec2 vAt;
void main() {
  vec4 place = modelMatrix * vec4(position, 1.0);
  vAt = place.xz;
  gl_Position = projectionMatrix * viewMatrix * place;
}
`;
const SHADOW_FRAGMENT = /* glsl */ `
uniform vec4 uSpots[3];
uniform vec3 uInk;
varying vec2 vAt;
void main() {
  float dark = 0.0;
  for (int index = 0; index < 3; index++) {
    vec4 spot = uSpots[index];
    vec2 off = (vAt - spot.xy) / vec2(spot.z, spot.z * 0.62);
    dark = max(dark, spot.w * (1.0 - smoothstep(0.35, 1.0, length(off))));
  }
  gl_FragColor = vec4(uInk, dark);
}
`;

const FEET = [
  BONE_NAMES.indexOf("footL"),
  BONE_NAMES.indexOf("footR"),
] as const;
const ROOT = BONE_NAMES.indexOf("root");

/** A soft shadow under both feet and the hips. It costs one flat shape and no shadow map. */
export class ContactShadow {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly spots = [new Vector4(), new Vector4(), new Vector4()];
  private readonly at = new Vector3();

  constructor() {
    this.mesh = new Mesh(
      new PlaneGeometry(3.2, 2).rotateX(-Math.PI / 2),
      new ShaderMaterial({
        vertexShader: SHADOW_VERTEX,
        fragmentShader: SHADOW_FRAGMENT,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        uniforms: {
          uSpots: { value: this.spots },
          uInk: { value: new Color().setStyle("#02060c", "") },
        },
      }),
    );
    this.mesh.renderOrder = -1;
  }

  follow({
    body,
    x,
    depth,
    face,
  }: {
    body: Body;
    x: number;
    depth: number;
    face: 1 | -1;
  }): void {
    const [left, right, hips] = this.spots;
    const place = (bone: number): Vector3 =>
      this.at.set(
        x + body[bone].at[0] * face,
        body[bone].at[1],
        body[bone].at[2] * face - depth,
      );
    let middle = 0;
    for (const [spot, bone] of [
      [left, FEET[0]],
      [right, FEET[1]],
    ] as const) {
      const at = place(bone);
      spot.set(at.x, at.z, 0.26 + at.y * 0.3, Math.max(0.1, 0.75 - at.y * 1.4));
      middle += at.x / 2;
    }
    const at = place(ROOT);
    hips.set(at.x, at.z, 0.62, Math.max(0.12, 0.62 - at.y * 0.36));
    this.mesh.position.set(middle, 0.003, -depth);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
