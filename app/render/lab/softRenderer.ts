import {
  Mesh,
  MeshBasicMaterial,
  Vector3,
  type BufferGeometry,
  type CanvasTexture,
  type DirectionalLight,
  type HemisphereLight,
  type MeshStandardMaterial,
  type PerspectiveCamera,
  type Scene,
  type SkinnedMesh,
} from "three";
import type { SceneRenderer } from "@/render/shared3d";
import type { HandShading } from "./handModel";
import { handGeometry } from "./handMesh";
import {
  Corners,
  Raster,
  SoftTexture,
  blur,
  fillPicture,
  fillTriangle,
} from "./softRaster";

/** More pixels than this are worked out smaller and drawn larger. */
const MOST_PIXELS = 640_000;
/** Places on the shadow of everything that never moves, and on that of the hands. */
const STILL_SHADOW = 1024;
const HAND_SHADOW = 512;
const SHADOW_BIAS = 0.14;
/** A camera that stands still this long gets a picture with smooth edges. */
const REFINE_MS = 120;
/** A picture may take this long on average. Otherwise the next ones get fewer pixels. */
const WANTED_MS = 13;
const MEASURED = 24;
const LEAST_PIXELS = 240_000;
const KEPT_VIEWS = 3;
/** What the room gives from all sides, and how much of it shines back from a surface, in place of its reflections. */
const ROOM_LIGHT = 0.58;
const ROOM_SHINE = 0.31;

type Vec = readonly [number, number, number];
const unitOf = (x: number, y: number, z: number): Vec => {
  const size = Math.hypot(x, y, z) || 1;
  return [x / size, y / size, z / size];
};

// From light to what a screen shows: the soft highlights of the 3D view, then the curve of a screen.
const CURVE = Uint8ClampedArray.from({ length: 4097 }, (_, index) => {
  const value = index / 4096;
  return Math.round(
    (value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055) *
      255,
  );
});
const EXPOSURE = 0.92;
const START = 0.76;
const out = new Float32Array(3);
const toScreen = (red: number, green: number, blue: number): void => {
  let r = red * EXPOSURE;
  let g = green * EXPOSURE;
  let b = blue * EXPOSURE;
  const low = Math.min(r, g, b);
  const offset = low < 0.08 ? low - 6.25 * low * low : 0.04;
  r -= offset;
  g -= offset;
  b -= offset;
  const peak = Math.max(r, g, b);
  if (peak > START) {
    const room = 1 - START;
    const next = 1 - (room * room) / (peak + room - START);
    const share = 1 - 1 / (0.15 * (peak - next) + 1);
    r = ((r * next) / peak) * (1 - share) + next * share;
    g = ((g * next) / peak) * (1 - share) + next * share;
    b = ((b * next) / peak) * (1 - share) + next * share;
  }
  out[0] = CURVE[Math.max(0, Math.min(4096, Math.round(r * 4096)))];
  out[1] = CURVE[Math.max(0, Math.min(4096, Math.round(g * 4096)))];
  out[2] = CURVE[Math.max(0, Math.min(4096, Math.round(b * 4096)))];
};

interface Lights {
  sun: Vec;
  sunColor: Vec;
  rim: Vec;
  rimColor: Vec;
  sky: Vec;
  ground: Vec;
  room: number;
}
/** How a surface answers to light. */
interface Surface {
  red: number;
  green: number;
  blue: number;
  roughness: number;
  metalness: number;
}
/** Light the surface gives off by itself. */
const DARK: Vec = [0, 0, 0];

/** The shine of a lamp on a rough surface, as the 3D view works it out. */
const shineOf = (
  lamp: Vec,
  facing: number,
  nx: number,
  ny: number,
  nz: number,
  vx: number,
  vy: number,
  vz: number,
  looking: number,
  spread: number,
): number => {
  if (facing <= 0) return 0;
  const hx = lamp[0] + vx;
  const hy = lamp[1] + vy;
  const hz = lamp[2] + vz;
  const half = Math.max(
    0,
    (nx * hx + ny * hy + nz * hz) / Math.hypot(hx, hy, hz),
  );
  const bend = half * half * (spread - 1) + 1;
  return (
    (spread / (bend * bend)) *
    (0.5 /
      (facing * Math.sqrt(spread + (1 - spread) * looking * looking) +
        looking * Math.sqrt(spread + (1 - spread) * facing * facing) +
        1e-5)) *
    facing
  );
};

/**
 * Writes the colour of a point at `at`. `n` is where the surface looks, `v` where the camera is, both one long.
 * Returns how much of the colour is left without the sun.
 */
const paintInto = (
  colors: Float32Array,
  at: number,
  lights: Lights,
  nx: number,
  ny: number,
  nz: number,
  vx: number,
  vy: number,
  vz: number,
  { red, green, blue, roughness, metalness }: Surface,
  [er, eg, eb]: Vec = DARK,
): number => {
  const { sun, sunColor, rim, rimColor, sky, ground, room } = lights;
  const facing = Math.max(0, nx * sun[0] + ny * sun[1] + nz * sun[2]);
  const side = Math.max(0, nx * rim[0] + ny * rim[1] + nz * rim[2]);
  const looking = Math.max(0.02, nx * vx + ny * vy + nz * vz);
  const spread = roughness ** 4;
  const up = ny * 0.5 + 0.5;
  const around = room * (0.75 + 0.25 * ny);
  const sunShine = shineOf(
    sun,
    facing,
    nx,
    ny,
    nz,
    vx,
    vy,
    vz,
    looking,
    spread,
  );
  const rimShine = shineOf(rim, side, nx, ny, nz, vx, vy, vz, looking, spread);
  const mirror = room > 0 ? ROOM_SHINE : 0;
  const matte = 1 - metalness;
  const gloss = 0.04 * matte;
  const [fr, fg, fb] = [
    gloss + red * metalness,
    gloss + green * metalness,
    gloss + blue * metalness,
  ];
  const r =
    red *
      matte *
      (side * rimColor[0] + ground[0] + (sky[0] - ground[0]) * up + around) +
    rimShine * rimColor[0] * fr +
    (fr * 0.8 + 0.02) * mirror +
    er;
  const g =
    green *
      matte *
      (side * rimColor[1] + ground[1] + (sky[1] - ground[1]) * up + around) +
    rimShine * rimColor[1] * fg +
    (fg * 0.8 + 0.02) * mirror +
    eg;
  const b =
    blue *
      matte *
      (side * rimColor[2] + ground[2] + (sky[2] - ground[2]) * up + around) +
    rimShine * rimColor[2] * fb +
    (fb * 0.8 + 0.02) * mirror +
    eb;
  toScreen(r, g, b);
  const dark = out[0] + out[1] + out[2];
  toScreen(
    r + (red * matte * facing + sunShine * fr) * sunColor[0],
    g + (green * matte * facing + sunShine * fg) * sunColor[1],
    b + (blue * matte * facing + sunShine * fb) * sunColor[2],
  );
  colors[at] = out[0];
  colors[at + 1] = out[1];
  colors[at + 2] = out[2];
  return Math.min(1, dark / Math.max(1, out[0] + out[1] + out[2]));
};
const surfaceOf = ({
  color: { r, g, b },
  roughness,
  metalness,
}: MeshStandardMaterial): Surface => ({
  red: r,
  green: g,
  blue: b,
  roughness,
  metalness,
});

/** Straight down on the scene from the sun, for shadows. */
interface SunView {
  right: Vec;
  up: Vec;
  toward: Vec;
  origin: Vec;
  left: number;
  bottom: number;
  width: number;
  height: number;
}
const sunViewOf = (sun: DirectionalLight): SunView => {
  const {
    position,
    target,
    shadow: { camera },
  } = sun;
  const toward = unitOf(
    position.x - target.position.x,
    position.y - target.position.y,
    position.z - target.position.z,
  );
  const right = unitOf(toward[2], 0, -toward[0]);
  const up: Vec = [
    toward[1] * right[2] - toward[2] * right[1],
    toward[2] * right[0] - toward[0] * right[2],
    toward[0] * right[1] - toward[1] * right[0],
  ];
  return {
    right,
    up,
    toward,
    origin: [target.position.x, target.position.y, target.position.z],
    left: camera.left,
    bottom: camera.bottom,
    width: camera.right - camera.left,
    height: camera.top - camera.bottom,
  };
};
/** Heights are lifted, because the raster takes 0 for nothing. */
const LIFT = 200;

/** Everything that never moves, and its shadow. */
interface Still {
  key: string;
  points: Float32Array;
  normals: Float32Array;
  pieces: {
    indices: Uint32Array;
    from: number;
    to: number;
    surface: Surface;
    opacity: number;
  }[];
  signs: Mesh<BufferGeometry, MeshBasicMaterial>[];
  shadow: Float32Array;
  desk: Surface;
}
/** One look at the still part. */
interface View {
  key: string;
  isFine: boolean;
  words: Uint32Array;
  /** The same without the letters on the keys. They do not show through the hands. */
  plain: Uint32Array;
  near: Float32Array;
  /** What is left of a colour in full shadow, and where to look that up in the shadow of the hands. */
  shares: Float32Array;
  places: Int32Array;
}
interface Eye {
  at: Vec;
  right: Vec;
  up: Vec;
  forward: Vec;
  focal: number;
  width: number;
  height: number;
}

const edgesOf = new Map<BufferGeometry, Uint32Array>();
/** Every edge once, with the two triangles beside it: a, b, first, second. */
const edgesIn = (geometry: BufferGeometry): Uint32Array => {
  const known = edgesOf.get(geometry);
  if (known) return known;
  const index = geometry.index!.array;
  const found = new Map<number, number[]>();
  for (let i = 0; i < index.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const [a, b] = [index[i + k], index[i + ((k + 1) % 3)]];
      const key = Math.min(a, b) * 65536 + Math.max(a, b);
      const edge = found.get(key);
      if (edge) edge[3] = i / 3;
      else found.set(key, [a, b, i / 3, i / 3]);
    }
  const list = Uint32Array.from([...found.values()].flat());
  edgesOf.set(geometry, list);
  return list;
};

/**
 * Draws the scene of the Controller Lab without a graphics card. It reads the same models and lights as the 3D view, so the hands look the same.
 * The controller is worked out once for each camera. After that only the keys in use, the shadow and the hands are drawn.
 */
export class SoftRenderer implements SceneRenderer {
  readonly isLost = false;
  readonly generation = 0;
  readonly room = null;
  readonly renderer = { info: { render: { calls: 0, triangles: 0 } } };
  private readonly frame = new Raster();
  private readonly layer = new Raster();
  private readonly canvas = document.createElement("canvas");
  private readonly ctx = this.canvas.getContext("2d")!;
  private image: ImageData | null = null;
  private still: Still | null = null;
  /** Views with smooth edges, newest first, and the one of a camera that still moves. */
  private views: View[] = [];
  private rough: View | null = null;
  private readonly bakery = new Raster();
  private readonly stillCorners = new Corners();
  private readonly textures = new WeakMap<object, SoftTexture>();
  private readonly corners = new Corners();
  private readonly lineCorners = new Corners();
  private readonly shadowCorners = new Corners();
  private readonly handShadow = new Raster();
  private mask = new Float32Array(HAND_SHADOW * HAND_SHADOW);
  private readonly scratch = new Float32Array(HAND_SHADOW * HAND_SHADOW);
  private points = new Float32Array(0);
  private normals = new Float32Array(0);
  private lastKey = "";
  private lastChange = 0;
  private budget = MOST_PIXELS;
  private spent = 0;
  private drawn = 0;
  /** The last picture had smooth edges. */
  isFine = false;

  revive(): void {
    // There is nothing to lose here.
  }

  draw(
    scene: Scene,
    camera: PerspectiveCamera,
    width: number,
    height: number,
    onto: CanvasRenderingContext2D,
  ): void {
    const start = performance.now();
    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    const scale = Math.min(1, Math.sqrt(this.budget / (width * height)));
    const [w, h] = [
      Math.max(2, Math.round(width * scale)),
      Math.max(2, Math.round(height * scale)),
    ];
    const eye = eyeOf(camera, w, h);
    const parts = sortParts(scene);
    const { lights, sun } = readLights(parts, scene);
    const sunView = sunViewOf(sun);
    if (this.still?.key !== parts.key) {
      this.still = this.gather(parts, sunView);
      this.views = [];
      this.rough = null;
    }
    this.renderer.info.render.triangles = 0;

    const { frame, layer } = this;
    frame.resize(w, h);
    if (layer.resize(w, h)) this.image = null;
    const view = this.viewOf(eye, lights, sunView);
    this.isFine = view.isFine;
    layer.near.fill(0);
    layer.words.fill(0);
    for (const hand of parts.hands) this.drawSkin(hand, eye, lights);
    frame.words.set(view.words);
    frame.near.set(view.near);
    const cover = parts.isVeiled ? layer.near : null;
    if (cover)
      for (let pixel = 0; pixel < cover.length; pixel++)
        if (cover[pixel] > 0) frame.words[pixel] = view.plain[pixel];
    this.castShadow(parts, sunView);
    this.shade(view);
    for (const mesh of parts.moving) this.drawSolid(mesh, eye, lights, sunView);
    for (const sign of parts.signs) this.drawSign(frame, sign, eye, cover);
    for (const mesh of parts.sleeves) this.drawSleeve(mesh, eye, lights);
    this.layHands();

    if (!this.image) {
      Object.assign(this.canvas, { width: w, height: h });
      this.image = new ImageData(
        frame.pixels as Uint8ClampedArray<ArrayBuffer>,
        w,
        h,
      );
    }
    this.ctx.putImageData(this.image, 0, 0);
    onto.drawImage(this.canvas, 0, 0, w, h, 0, 0, width, height);
    for (const lines of parts.lines)
      this.drawLines(lines, eye, onto, width / w);
    this.keepPace(performance.now() - start, w * h);
  }

  /** Fewer pixels when this processor cannot keep up. */
  private keepPace(ms: number, pixels: number): void {
    this.spent += ms;
    if (++this.drawn < MEASURED) return;
    const isSlow = this.spent / this.drawn > WANTED_MS;
    this.spent = 0;
    this.drawn = 0;
    if (isSlow && pixels > LEAST_PIXELS)
      this.budget = Math.max(LEAST_PIXELS, pixels * 0.75);
  }

  private textureOf(texture: CanvasTexture): SoftTexture {
    const known = this.textures.get(texture);
    if (known) return known;
    const made = new SoftTexture(texture.image as HTMLCanvasElement);
    this.textures.set(texture, made);
    return made;
  }

  /** Puts the points of a mesh into the world. Hands follow their bones. */
  private place(
    mesh: Mesh,
    geometry: BufferGeometry,
    isBent: boolean,
    lift = 0,
  ): number {
    const position = geometry.getAttribute("position").array;
    const normal = geometry.getAttribute("normal").array;
    const count = position.length / 3;
    if (this.points.length < position.length) {
      this.points = new Float32Array(position.length);
      this.normals = new Float32Array(position.length);
    }
    const { points, normals } = this;
    if (!isBent) {
      const m = mesh.matrixWorld.elements;
      for (let i = 0; i < count * 3; i += 3) {
        const x = position[i];
        const y = position[i + 1];
        const z = position[i + 2];
        const nx = normal[i];
        const ny = normal[i + 1];
        const nz = normal[i + 2];
        for (let k = 0; k < 3; k++) {
          points[i + k] = m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k];
          normals[i + k] = m[k] * nx + m[4 + k] * ny + m[8 + k] * nz;
        }
      }
      return count;
    }
    const { skeleton } = mesh as SkinnedMesh;
    skeleton.update();
    const bones = skeleton.boneMatrices!;
    const index = geometry.getAttribute("skinIndex").array;
    const weight = geometry.getAttribute("skinWeight").array;
    for (let i = 0; i < count; i++) {
      const p = i * 3;
      const nx = normal[p];
      const ny = normal[p + 1];
      const nz = normal[p + 2];
      const x = position[p] + nx * lift;
      const y = position[p + 1] + ny * lift;
      const z = position[p + 2] + nz * lift;
      let [px, py, pz, qx, qy, qz] = [0, 0, 0, 0, 0, 0];
      for (let k = i * 4; k < i * 4 + 4; k++) {
        const share = weight[k];
        if (!share) continue;
        const m = index[k] * 16;
        px +=
          share *
          (bones[m] * x + bones[m + 4] * y + bones[m + 8] * z + bones[m + 12]);
        py +=
          share *
          (bones[m + 1] * x +
            bones[m + 5] * y +
            bones[m + 9] * z +
            bones[m + 13]);
        pz +=
          share *
          (bones[m + 2] * x +
            bones[m + 6] * y +
            bones[m + 10] * z +
            bones[m + 14]);
        qx += share * (bones[m] * nx + bones[m + 4] * ny + bones[m + 8] * nz);
        qy +=
          share * (bones[m + 1] * nx + bones[m + 5] * ny + bones[m + 9] * nz);
        qz +=
          share * (bones[m + 2] * nx + bones[m + 6] * ny + bones[m + 10] * nz);
      }
      const size = Math.hypot(qx, qy, qz) || 1;
      points[p] = px;
      points[p + 1] = py;
      points[p + 2] = pz;
      normals[p] = qx / size;
      normals[p + 1] = qy / size;
      normals[p + 2] = qz / size;
    }
    return count;
  }

  private fillAll(
    into: Raster,
    corners: Corners,
    index: ArrayLike<number>,
    opacity = 1,
    isTwoSided = false,
  ): void {
    for (let i = 0; i < index.length; i += 3)
      fillTriangle(
        into,
        corners,
        index[i],
        index[i + 1],
        index[i + 2],
        opacity,
        isTwoSided,
      );
    this.renderer.info.render.triangles += index.length / 3;
  }

  /** Fills in the colours for points that were just put into the world. */
  private paint(
    corners: Corners,
    points: Float32Array,
    normals: Float32Array,
    from: number,
    to: number,
    eye: Eye,
    lights: Lights,
    surface: Surface,
    glow?: Vec,
  ): void {
    const { color } = corners;
    for (let i = from; i < to; i++) {
      const p = i * 3;
      const vx = eye.at[0] - points[p];
      const vy = eye.at[1] - points[p + 1];
      const vz = eye.at[2] - points[p + 2];
      const size = Math.hypot(vx, vy, vz);
      color[i * 4 + 3] =
        paintInto(
          color,
          i * 4,
          lights,
          normals[p],
          normals[p + 1],
          normals[p + 2],
          vx / size,
          vy / size,
          vz / size,
          surface,
          glow,
        ) * 255;
    }
  }

  private gather(parts: Parts, sunView: SunView): Still {
    const total = parts.still.reduce(
      (sum, mesh) => sum + mesh.geometry.getAttribute("position").count,
      0,
    );
    const points = new Float32Array(total * 3);
    const normals = new Float32Array(total * 3);
    const pieces: Still["pieces"] = [];
    let offset = 0;
    for (const mesh of parts.still) {
      const from = offset;
      const count = this.place(mesh, mesh.geometry, false);
      points.set(this.points.subarray(0, count * 3), from * 3);
      normals.set(this.normals.subarray(0, count * 3), from * 3);
      offset += count;
      pieces.push({
        indices: Uint32Array.from(
          indexOf(mesh.geometry),
          (value) => value + from,
        ),
        from,
        to: offset,
        surface: surfaceOf(mesh.material),
        opacity: mesh.material.opacity,
      });
    }
    const map = new Raster();
    map.resize(STILL_SHADOW, STILL_SHADOW);
    const corners = fromSun(
      new Corners(),
      points,
      total,
      sunView,
      STILL_SHADOW,
    );
    for (const { indices, opacity } of pieces)
      if (opacity === 1) this.fillAll(map, corners, indices);
    return {
      key: parts.key,
      points,
      normals,
      pieces,
      signs: parts.stillSigns,
      shadow: map.near,
      desk: surfaceOf(parts.desk.material),
    };
  }

  /** The still part from this camera. It comes quickly at first, and with smooth edges once the camera rests. */
  private viewOf(eye: Eye, lights: Lights, sunView: SunView): View {
    const key = [
      eye.width,
      eye.height,
      eye.focal.toFixed(2),
      ...eye.at.map((value) => value.toFixed(3)),
      ...eye.forward.map((value) => value.toFixed(4)),
    ].join();
    const now = performance.now();
    if (key !== this.lastKey) this.lastChange = now;
    this.lastKey = key;
    const known = this.views.find((item) => item.key === key);
    if (known) return known;
    if (this.rough?.key !== key || now - this.lastChange < REFINE_MS) {
      if (this.rough?.key !== key)
        this.rough = this.bake(key, eye, lights, sunView, false);
      return this.rough;
    }
    const view = this.bake(key, eye, lights, sunView, true);
    this.views = [view, ...this.views].slice(0, KEPT_VIEWS);
    return view;
  }

  private bake(
    key: string,
    eye: Eye,
    lights: Lights,
    sunView: SunView,
    isFine: boolean,
  ): View {
    const still = this.still!;
    const times = isFine ? 2 : 1;
    const large: Eye = {
      ...eye,
      width: eye.width * times,
      height: eye.height * times,
      focal: eye.focal * times,
    };
    const { width, height } = large;
    const raster = this.bakery;
    raster.resize(width, height);
    const { near, pixels, words } = raster;
    // The desk goes on to the horizon.
    const desk = new Float32Array(4);
    const deskShare = paintInto(
      desk,
      0,
      lights,
      0,
      1,
      0,
      -eye.forward[0],
      -eye.forward[1],
      -eye.forward[2],
      still.desk,
    );
    words.fill(
      ((Math.round(deskShare * 255) << 24) |
        (desk[2] << 16) |
        (desk[1] << 8) |
        desk[0]) >>>
        0,
    );
    for (let y = 0; y < height; y++) {
      // The camera never tilts to a side, so a whole row is equally far away.
      const down =
        eye.forward[1] + (eye.up[1] * (height / 2 - y - 0.5)) / large.focal;
      near.fill(
        down < -1e-3 ? -down / eye.at[1] : 1e-6,
        y * width,
        (y + 1) * width,
      );
    }
    const corners = fromEye(
      this.stillCorners,
      still.points,
      still.points.length / 3,
      large,
    );
    for (const { indices, from, to, surface, opacity } of still.pieces) {
      this.paint(
        corners,
        still.points,
        still.normals,
        from,
        to,
        eye,
        lights,
        surface,
      );
      this.fillAll(raster, corners, indices, opacity);
    }

    // A moving camera needs a new view for every picture, so those share their memory.
    const old =
      !isFine && this.rough?.shares.length === eye.width * eye.height
        ? this.rough
        : null;
    const shares = old?.shares ?? new Float32Array(eye.width * eye.height);
    const places = old?.places ?? new Int32Array(eye.width * eye.height);
    // Every pixel is looked up from the sun. `out + ahead` is the way from the eye to it, in the three directions of the sun.
    const { shadow } = still;
    const inSun = (way: Vec): Vec => [
      way[0] * sunView.right[0] +
        way[1] * sunView.right[1] +
        way[2] * sunView.right[2],
      way[0] * sunView.up[0] + way[1] * sunView.up[1] + way[2] * sunView.up[2],
      way[0] * sunView.toward[0] +
        way[1] * sunView.toward[1] +
        way[2] * sunView.toward[2],
    ];
    const [fromX, fromY, fromZ] = inSun([
      eye.at[0] - sunView.origin[0],
      eye.at[1] - sunView.origin[1],
      eye.at[2] - sunView.origin[2],
    ]);
    const [aheadX, aheadY, aheadZ] = inSun(eye.forward);
    const [sideX, sideY, sideZ] = inSun(eye.right);
    const [upX, upY, upZ] = inSun(eye.up);
    const [wide, high] = [sunView.width, sunView.height];
    for (let y = 0; y < height; y++) {
      const lift = (height / 2 - y - 0.5) / large.focal;
      const rowX = aheadX + upX * lift;
      const rowY = aheadY + upY * lift;
      const rowZ = aheadZ + upZ * lift;
      const isKept = y % times === 0;
      for (let x = 0; x < width; x++) {
        const pixel = y * width + x;
        const depth = 1 / near[pixel];
        const turn = (x + 0.5 - width / 2) / large.focal;
        const across =
          (fromX + (rowX + sideX * turn) * depth - sunView.left) / wide;
        const along =
          1 - (fromY + (rowY + sideY * turn) * depth - sunView.bottom) / high;
        const at4 = pixel * 4;
        let share = pixels[at4 + 3] / 255;
        let place = -1;
        if (
          across > 0.004 &&
          along > 0.004 &&
          across < 0.996 &&
          along < 0.996
        ) {
          const level =
            fromZ + (rowZ + sideZ * turn) * depth + LIFT + SHADOW_BIAS;
          const at =
            ((along * STILL_SHADOW) | 0) * STILL_SHADOW +
            ((across * STILL_SHADOW) | 0);
          const dark =
            ((shadow[at - 2] > level ? 1 : 0) +
              (shadow[at + 2] > level ? 1 : 0) +
              (shadow[at - STILL_SHADOW * 2] > level ? 1 : 0) +
              (shadow[at + STILL_SHADOW * 2] > level ? 1 : 0)) /
            4;
          if (dark > 0) {
            const left = 1 - (1 - share) * dark;
            pixels[at4] *= left;
            pixels[at4 + 1] *= left;
            pixels[at4 + 2] *= left;
            // The hands can only take away what is still there.
            share /= left;
          }
          place =
            ((along * HAND_SHADOW) | 0) * HAND_SHADOW +
            ((across * HAND_SHADOW) | 0);
        }
        pixels[at4 + 3] = 255;
        if (!isKept || x % times !== 0) continue;
        const small = (y / times) * eye.width + x / times;
        shares[small] = share;
        places[small] = place;
      }
    }
    if (isFine) {
      const { words: plain, near: far } = halfOf(raster, eye);
      for (const sign of still.signs) this.drawSign(raster, sign, large, null);
      return {
        key,
        isFine,
        words: halfOf(raster, eye).words,
        plain,
        near: far,
        shares,
        places,
      };
    }
    const plain = old?.plain ?? new Uint32Array(words.length);
    plain.set(words);
    for (const sign of still.signs) this.drawSign(raster, sign, large, null);
    const kept = old ?? {
      words: new Uint32Array(words.length),
      near: new Float32Array(near.length),
    };
    kept.words.set(words);
    kept.near.set(near);
    return {
      key,
      isFine,
      words: kept.words,
      plain,
      near: kept.near,
      shares,
      places,
    };
  }

  /** The hands keep the sun off the keys. Seen from the sun they are one soft patch. */
  private castShadow({ casters }: Parts, sunView: SunView): void {
    const { handShadow, mask } = this;
    handShadow.resize(HAND_SHADOW, HAND_SHADOW);
    handShadow.near.fill(0);
    for (const mesh of casters) {
      const { hand } = mesh.userData as { hand?: HandShading };
      const geometry = hand ? handGeometry(0, hand.isMirrored) : mesh.geometry;
      const count = this.place(mesh, geometry, hand !== undefined);
      this.fillAll(
        handShadow,
        fromSun(this.shadowCorners, this.points, count, sunView, HAND_SHADOW),
        indexOf(geometry),
        1,
        true,
      );
    }
    for (let index = 0; index < mask.length; index++)
      mask[index] = handShadow.near[index] > 0 ? 1 : 0;
    blur(mask, this.scratch, HAND_SHADOW, 3);
  }

  private shade({ shares, places }: View): void {
    const {
      frame: { pixels },
      mask,
    } = this;
    for (let pixel = 0; pixel < places.length; pixel++) {
      const place = places[pixel];
      if (place < 0) continue;
      const dark = mask[place];
      if (dark === 0) continue;
      const left = 1 - (1 - shares[pixel]) * dark;
      const at = pixel * 4;
      pixels[at] *= left;
      pixels[at + 1] *= left;
      pixels[at + 2] *= left;
    }
  }

  /** A key in use, which moves and lights up. */
  private drawSolid(
    mesh: Mesh<BufferGeometry, MeshStandardMaterial>,
    eye: Eye,
    lights: Lights,
    sunView: SunView,
  ): void {
    const count = this.place(mesh, mesh.geometry, false);
    const corners = fromEye(this.corners, this.points, count, eye);
    const { emissive, opacity } = mesh.material;
    const { points, normals, mask } = this;
    this.paint(
      corners,
      points,
      normals,
      0,
      count,
      eye,
      lights,
      surfaceOf(mesh.material),
      [emissive.r, emissive.g, emissive.b],
    );
    for (let i = 0; i < count; i++) {
      const share = corners.color[i * 4 + 3] / 255;
      const [px, py, pz] = [
        points[i * 3] - sunView.origin[0],
        points[i * 3 + 1] - sunView.origin[1],
        points[i * 3 + 2] - sunView.origin[2],
      ];
      const across = Math.floor(
        ((px * sunView.right[0] +
          py * sunView.right[1] +
          pz * sunView.right[2] -
          sunView.left) /
          sunView.width) *
          HAND_SHADOW,
      );
      const along = Math.floor(
        (1 -
          (px * sunView.up[0] +
            py * sunView.up[1] +
            pz * sunView.up[2] -
            sunView.bottom) /
            sunView.height) *
          HAND_SHADOW,
      );
      const dark =
        across >= 0 && along >= 0 && across < HAND_SHADOW && along < HAND_SHADOW
          ? mask[along * HAND_SHADOW + across]
          : 0;
      const left = 1 - (1 - share) * dark;
      for (let k = 0; k < 3; k++) corners.color[i * 4 + k] *= left;
      corners.color[i * 4 + 3] = 255;
    }
    this.fillAll(this.frame, corners, indexOf(mesh.geometry), opacity);
  }

  private drawSign(
    into: Raster,
    mesh: Mesh<BufferGeometry, MeshBasicMaterial>,
    eye: Eye,
    cover: Float32Array | null,
  ): void {
    const { material, geometry } = mesh;
    const texture = this.textureOf(material.map as CanvasTexture);
    const corners = fromEye(
      this.corners,
      this.points,
      this.place(mesh, geometry, false),
      eye,
    );
    const index = indexOf(geometry);
    const uv = geometry.getAttribute("uv").array;
    const tint = [
      toCurve(material.color.r),
      toCurve(material.color.g),
      toCurve(material.color.b),
    ] as const;
    for (let i = 0; i < index.length; i += 3)
      fillPicture(
        into,
        corners,
        uv,
        index[i],
        index[i + 1],
        index[i + 2],
        texture,
        tint,
        material.opacity,
        cover,
      );
  }

  private drawSleeve(
    mesh: Mesh<BufferGeometry, MeshStandardMaterial>,
    eye: Eye,
    lights: Lights,
  ): void {
    const count = this.place(mesh, mesh.geometry, false);
    const corners = fromEye(this.corners, this.points, count, eye);
    this.paint(
      corners,
      this.points,
      this.normals,
      0,
      count,
      eye,
      lights,
      surfaceOf(mesh.material),
    );
    for (let i = 0; i < count; i++)
      corners.color[i * 4 + 3] = mesh.material.opacity * 255;
    this.fillAll(this.layer, corners, indexOf(mesh.geometry));
  }

  /** The same recipe as in the shader of the hands, for every point instead of every pixel. */
  private drawSkin(mesh: SkinnedMesh, eye: Eye, lights: Lights): void {
    const { geometry } = mesh;
    const { material, uniforms } = (mesh.userData as { hand: HandShading })
      .hand;
    const count = this.place(mesh, geometry, true);
    const corners = fromEye(this.corners, this.points, count, eye);
    const { points, normals } = this;
    const finger = geometry.getAttribute("finger").array;
    const nail = geometry.getAttribute("nail").array;
    const rest = geometry.getAttribute("position").array;
    const { r, g, b } = material.color;
    const surface = surfaceOf(material);
    const [isGlass, isMarks, isTips, tint, palm] = [
      uniforms.uGlass.value,
      uniforms.uMarks.value,
      uniforms.uTips.value,
      uniforms.uTint.value,
      uniforms.uPalm.value,
    ];
    for (let i = 0; i < count; i++) {
      const p = i * 3;
      const which = Math.round(finger[i * 2]);
      const isFinger = step(0.55, 0.9, finger[i * 2 + 1]);
      const light = uniforms.uLight.value[which];
      const isOuter = step(-4.2, -7.5, rest[p + 2]) * isFinger;
      const own = uniforms.uFingerColor.value[which];
      const glow = light.w * isOuter;
      const mixTint = tint * isFinger;
      const mixLight = glow * 0.72;
      surface.red =
        (r + (own.r - r) * mixTint) * (1 - mixLight) + light.x * mixLight;
      surface.green =
        (g + (own.g - g) * mixTint) * (1 - mixLight) + light.y * mixLight;
      surface.blue =
        (b + (own.b - b) * mixTint) * (1 - mixLight) + light.z * mixLight;
      const [vx, vy, vz] = [
        eye.at[0] - points[p],
        eye.at[1] - points[p + 1],
        eye.at[2] - points[p + 2],
      ];
      const size = Math.hypot(vx, vy, vz);
      const turned =
        1 -
        Math.min(
          1,
          Math.abs(
            normals[p] * vx + normals[p + 1] * vy + normals[p + 2] * vz,
          ) / size,
        );
      let alpha = material.opacity;
      const isTip = step(0.5, -0.1, nail[p + 2]) * isFinger;
      if (isTips) alpha *= isTip;
      else alpha *= palm + (1 - palm) * isFinger;
      if (isGlass) alpha *= 0.42 + 1.5 * turned * turned + 0.35 * glow;
      if (isMarks) alpha *= light.w * isFinger * step(-2.5, -5.5, rest[p + 2]);
      const edge = turned * isGlass * 0.45;
      paintInto(
        corners.color,
        i * 4,
        lights,
        normals[p],
        normals[p + 1],
        normals[p + 2],
        vx / size,
        vy / size,
        vz / size,
        surface,
        [
          light.x * glow * 0.16 + surface.red * edge,
          light.y * glow * 0.16 + surface.green * edge,
          light.z * glow * 0.16 + surface.blue * edge,
        ],
      );
      corners.color[i * 4 + 3] = Math.min(1, alpha) * 255;
    }
    this.fillAll(this.layer, corners, indexOf(geometry));
  }

  /** Hands and sleeves are see-through, but never through each other. */
  private layHands(): void {
    const { frame, layer } = this;
    const { words, near, width } = layer;
    const last = words.length - width;
    for (let pixel = 0; pixel < words.length; pixel++) {
      if (words[pixel] === 0) {
        // The first pixel beside a hand gets a little of it, so that the edge is not a staircase.
        if (
          pixel < width ||
          pixel >= last ||
          !(
            words[pixel - 1] |
            words[pixel + 1] |
            words[pixel - width] |
            words[pixel + width]
          )
        )
          continue;
        this.soften(pixel, width);
        continue;
      }
      if (near[pixel] < frame.near[pixel]) continue;
      const at = pixel * 4;
      const alpha = layer.pixels[at + 3] / 255;
      frame.pixels[at] += (layer.pixels[at] - frame.pixels[at]) * alpha;
      frame.pixels[at + 1] +=
        (layer.pixels[at + 1] - frame.pixels[at + 1]) * alpha;
      frame.pixels[at + 2] +=
        (layer.pixels[at + 2] - frame.pixels[at + 2]) * alpha;
    }
  }

  private soften(pixel: number, width: number): void {
    const {
      frame,
      layer: { words, near, pixels },
    } = this;
    let [red, green, blue, alpha, sides] = [0, 0, 0, 0, 0];
    for (const beside of [pixel - 1, pixel + 1, pixel - width, pixel + width]) {
      if (words[beside] === 0 || near[beside] < frame.near[pixel]) continue;
      const from = beside * 4;
      red += pixels[from];
      green += pixels[from + 1];
      blue += pixels[from + 2];
      alpha += pixels[from + 3];
      sides++;
    }
    if (sides === 0) return;
    const share = (alpha / sides / 255) * Math.min(0.9, sides * 0.3);
    const at = pixel * 4;
    frame.pixels[at] += (red / sides - frame.pixels[at]) * share;
    frame.pixels[at + 1] += (green / sides - frame.pixels[at + 1]) * share;
    frame.pixels[at + 2] += (blue / sides - frame.pixels[at + 2]) * share;
  }

  /** Fine lines over the skin, wherever nothing of the hand lies in front of them. */
  private drawLines(
    mesh: SkinnedMesh,
    eye: Eye,
    onto: CanvasRenderingContext2D,
    scale: number,
  ): void {
    const { geometry } = mesh;
    const material = mesh.material as MeshBasicMaterial;
    const count = this.place(mesh, geometry, true, 0.025);
    const { x, y, near } = fromEye(this.lineCorners, this.points, count, eye);
    const {
      layer: { near: skin, width, height },
    } = this;
    const isSeen = (px: number, py: number, depth: number): boolean => {
      const [column, row] = [Math.floor(px), Math.floor(py)];
      if (column < 0 || row < 0 || column >= width || row >= height)
        return false;
      const cover = skin[row * width + column];
      return cover === 0 || 1 / depth < 1 / cover + 0.22;
    };
    const index = geometry.index!.array;
    const faces = new Uint8Array(index.length / 3);
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i], index[i + 1], index[i + 2]];
      faces[i / 3] =
        (x[b] - x[a]) * (y[c] - y[a]) - (x[c] - x[a]) * (y[b] - y[a]) < 0
          ? 1
          : 0;
    }
    const edges = edgesIn(geometry);
    onto.beginPath();
    for (let i = 0; i < edges.length; i += 4) {
      if (!faces[edges[i + 2]] && !faces[edges[i + 3]]) continue;
      const [a, b] = [edges[i], edges[i + 1]];
      if (near[a] <= 0 || near[b] <= 0) continue;
      if (
        !isSeen((x[a] + x[b]) / 2, (y[a] + y[b]) / 2, (near[a] + near[b]) / 2)
      )
        continue;
      onto.moveTo(x[a] * scale, y[a] * scale);
      onto.lineTo(x[b] * scale, y[b] * scale);
    }
    onto.strokeStyle = `rgba(214, 228, 246, ${(1 - (1 - material.opacity) ** 2).toFixed(3)})`;
    onto.lineWidth = 1;
    onto.stroke();
  }
}

/** Four pixels become one, which gives smooth edges. */
const halfOf = (
  { pixels, near, width }: Raster,
  { width: w, height: h }: Eye,
): Raster => {
  const small = new Raster();
  small.resize(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const at = (y * 2 * width + x * 2) * 4;
      const below = at + width * 4;
      const to = (y * w + x) * 4;
      for (let k = 0; k < 4; k++)
        small.pixels[to + k] =
          (pixels[at + k] +
            pixels[at + 4 + k] +
            pixels[below + k] +
            pixels[below + 4 + k]) /
          4;
      small.near[to / 4] = near[at / 4];
    }
  return small;
};

const toCurve = (value: number): number => {
  toScreen(value, value, value);
  return out[0] / 255;
};
const step = (from: number, to: number, value: number): number => {
  const share = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return share * share * (3 - 2 * share);
};
const plain = new Map<number, Uint32Array>();
const indexOf = (geometry: BufferGeometry): ArrayLike<number> => {
  if (geometry.index) return geometry.index.array;
  const { count } = geometry.getAttribute("position");
  const known =
    plain.get(count) ??
    Uint32Array.from({ length: count }, (_, index) => index);
  plain.set(count, known);
  return known;
};

const axis = new Vector3();
const eyeOf = (
  camera: PerspectiveCamera,
  width: number,
  height: number,
): Eye => {
  const { matrixWorld } = camera;
  const column = (index: number, sign = 1): Vec => {
    axis.setFromMatrixColumn(matrixWorld, index).multiplyScalar(sign);
    return [axis.x, axis.y, axis.z];
  };
  return {
    at: column(3),
    right: column(0),
    up: column(1),
    forward: column(2, -1),
    focal: height / 2 / Math.tan((camera.fov * Math.PI) / 360),
    width,
    height,
  };
};
const fromEye = (
  corners: Corners,
  points: Float32Array,
  count: number,
  { at, right, up, forward, focal, width, height }: Eye,
): Corners => {
  const { x, y, near } = corners.resize(count);
  for (let i = 0; i < count; i++) {
    const px = points[i * 3] - at[0];
    const py = points[i * 3 + 1] - at[1];
    const pz = points[i * 3 + 2] - at[2];
    const depth = px * forward[0] + py * forward[1] + pz * forward[2];
    near[i] = depth > 1 ? 1 / depth : 0;
    x[i] =
      width / 2 +
      ((px * right[0] + py * right[1] + pz * right[2]) * focal) / depth;
    y[i] =
      height / 2 - ((px * up[0] + py * up[1] + pz * up[2]) * focal) / depth;
  }
  return corners;
};
const fromSun = (
  corners: Corners,
  points: Float32Array,
  count: number,
  { right, up, toward, origin, left, bottom, width, height }: SunView,
  size: number,
): Corners => {
  const { x, y, near } = corners.resize(count);
  for (let i = 0; i < count; i++) {
    const px = points[i * 3] - origin[0];
    const py = points[i * 3 + 1] - origin[1];
    const pz = points[i * 3 + 2] - origin[2];
    x[i] =
      ((px * right[0] + py * right[1] + pz * right[2] - left) / width) * size;
    y[i] =
      (1 - (px * up[0] + py * up[1] + pz * up[2] - bottom) / height) * size;
    near[i] = px * toward[0] + py * toward[1] + pz * toward[2] + LIFT;
  }
  return corners;
};

type Solid = Mesh<BufferGeometry, MeshStandardMaterial>;
type Sign = Mesh<BufferGeometry, MeshBasicMaterial>;
interface Parts {
  key: string;
  desk: Solid;
  still: Solid[];
  stillSigns: Sign[];
  moving: Solid[];
  signs: Sign[];
  sleeves: Solid[];
  hands: SkinnedMesh[];
  lines: SkinnedMesh[];
  casters: Mesh[];
  suns: DirectionalLight[];
  sky: HemisphereLight | null;
  /** The hands hide the letters under them. */
  isVeiled: boolean;
}
/** What a mesh is for stands in its `userData.role`. Everything without one can move. */
const sortParts = (scene: Scene): Parts => {
  const parts: Parts = {
    key: "",
    desk: null!,
    still: [],
    stillSigns: [],
    moving: [],
    signs: [],
    sleeves: [],
    hands: [],
    lines: [],
    casters: [],
    suns: [],
    sky: null,
    isVeiled: false,
  };
  scene.traverseVisible((item) => {
    if ((item as DirectionalLight).isDirectionalLight)
      parts.suns.push(item as DirectionalLight);
    if ((item as HemisphereLight).isHemisphereLight)
      parts.sky = item as HemisphereLight;
    if (!(item instanceof Mesh)) return;
    const { role } = item.userData as { role?: string };
    if (role === "veil") parts.isVeiled = true;
    else if (role === "desk") parts.desk = item as Solid;
    else if (role === "skin") parts.hands.push(item as SkinnedMesh);
    else if (role === "lines") parts.lines.push(item as SkinnedMesh);
    else if (role === "sleeve") parts.sleeves.push(item as Solid);
    else if (item.material instanceof MeshBasicMaterial)
      (role === "still" ? parts.stillSigns : parts.signs).push(item as Sign);
    else (role === "still" ? parts.still : parts.moving).push(item as Solid);
    if (item.castShadow && (role === "skin" || role === "sleeve"))
      parts.casters.push(item);
  });
  parts.key = [
    parts.desk.material.color.getHexString(),
    parts.sky?.intensity,
    ...parts.still.map((item) => item.uuid),
  ].join();
  return parts;
};
const readLights = (
  { suns, sky }: Parts,
  scene: Scene,
): { lights: Lights; sun: DirectionalLight } => {
  const towards = ({ position, target }: DirectionalLight): Vec =>
    unitOf(
      position.x - target.position.x,
      position.y - target.position.y,
      position.z - target.position.z,
    );
  const colorOf = ({
    color,
    intensity,
  }: {
    color: { r: number; g: number; b: number };
    intensity: number;
  }): Vec =>
    [color.r, color.g, color.b].map(
      (value) => (value * intensity) / Math.PI,
    ) as unknown as Vec;
  const [sun, rim] = suns;
  return {
    sun,
    lights: {
      sun: towards(sun),
      sunColor: colorOf(sun),
      rim: towards(rim),
      rimColor: colorOf(rim),
      sky: colorOf(sky!),
      ground: colorOf({ color: sky!.groundColor, intensity: sky!.intensity }),
      room: (scene.userData as { hasRoom?: boolean }).hasRoom ? ROOM_LIGHT : 0,
    },
  };
};
