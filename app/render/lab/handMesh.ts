import { BufferAttribute, BufferGeometry } from "three";
import packed from "@/assets/hands/hand.bin?inline";
import { BIND_FRAMES, FINGER_NAMES, firstBone } from "@/engine/hands/rig";
import { toLocal } from "@/engine/hands/math3";

interface SkinVertex {
  at: [number, number, number];
  weights: Map<number, number>;
}
interface Skin {
  vertices: SkinVertex[];
  triangles: number[];
}

const unpack = (): Skin => {
  const text = atob(packed.slice(packed.indexOf(",") + 1));
  const bytes = Uint8Array.from(text, (letter) => letter.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  const count = view.getUint16(0, true);
  const size = view.getUint16(2, true);
  const bones = 4 + count * 6;
  const shares = bones + count * 4;
  const vertices = Array.from({ length: count }, (_, i): SkinVertex => {
    const weights = new Map<number, number>();
    for (let k = 0; k < 4; k++) {
      const share = bytes[shares + i * 4 + k];
      if (share) weights.set(bytes[bones + i * 4 + k], share / 255);
    }
    return {
      at: [0, 2, 4].map(
        (offset) => view.getInt16(4 + i * 6 + offset, true) / 1500,
      ) as SkinVertex["at"],
      weights,
    };
  });
  const triangles = Array.from({ length: size }, (_, i) =>
    view.getUint16(shares + count * 4 + i * 2, true),
  );
  return { vertices, triangles };
};

const blend = (parts: [SkinVertex, number][]): SkinVertex => {
  const at: SkinVertex["at"] = [0, 0, 0];
  const weights = new Map<number, number>();
  for (const [vertex, share] of parts) {
    for (let k = 0; k < 3; k++) at[k] += vertex.at[k] * share;
    for (const [bone, weight] of vertex.weights)
      weights.set(bone, (weights.get(bone) ?? 0) + weight * share);
  }
  return { at, weights };
};

/** One round of Loop subdivision: four triangles from one, with a rounder surface. */
const subdivide = ({ vertices, triangles }: Skin): Skin => {
  const edges = new Map<
    string,
    { ends: [number, number]; wings: number[]; index: number }
  >();
  const around: Set<number>[] = vertices.map(() => new Set());
  const keyOf = (a: number, b: number): string =>
    a < b ? `${a},${b}` : `${b},${a}`;
  for (let i = 0; i < triangles.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const [a, b, c] = [
        triangles[i + k],
        triangles[i + ((k + 1) % 3)],
        triangles[i + ((k + 2) % 3)],
      ];
      const key = keyOf(a, b);
      const edge = edges.get(key) ?? { ends: [a, b], wings: [], index: 0 };
      edge.wings.push(c);
      edges.set(key, edge);
      around[a].add(b);
      around[b].add(a);
    }
  }
  const rims = new Map<number, number[]>();
  for (const {
    ends: [a, b],
    wings,
  } of edges.values()) {
    if (wings.length > 1) continue;
    rims.set(a, [...(rims.get(a) ?? []), b]);
    rims.set(b, [...(rims.get(b) ?? []), a]);
  }
  const next = vertices.map((vertex, index) => {
    const rim = rims.get(index);
    if (rim)
      return rim.length === 2
        ? blend([
            [vertex, 0.75],
            [vertices[rim[0]], 0.125],
            [vertices[rim[1]], 0.125],
          ])
        : vertex;
    const near = [...around[index]];
    const share = near.length === 3 ? 3 / 16 : 3 / (8 * near.length);
    return blend([
      [vertex, 1 - share * near.length],
      ...near.map((other): [SkinVertex, number] => [vertices[other], share]),
    ]);
  });
  for (const edge of edges.values()) {
    const [a, b] = edge.ends;
    edge.index = next.length;
    next.push(
      edge.wings.length === 2
        ? blend([
            [vertices[a], 0.375],
            [vertices[b], 0.375],
            [vertices[edge.wings[0]], 0.125],
            [vertices[edge.wings[1]], 0.125],
          ])
        : blend([
            [vertices[a], 0.5],
            [vertices[b], 0.5],
          ]),
    );
  }
  const split: number[] = [];
  for (let i = 0; i < triangles.length; i += 3) {
    const [a, b, c] = triangles.slice(i, i + 3);
    const [ab, bc, ca] = [
      edges.get(keyOf(a, b))!.index,
      edges.get(keyOf(b, c))!.index,
      edges.get(keyOf(c, a))!.index,
    ];
    split.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }
  return { vertices: next, triangles: split };
};

const levels: Skin[] = [];
const skinAt = (level: number): Skin => {
  levels[0] ??= unpack();
  while (levels.length <= level)
    levels.push(subdivide(levels[levels.length - 1]));
  return levels[level];
};

/** Finger that a bone belongs to, 5 for the palm. */
const PALM = 5;
const FINGER_OF_BONE = Array.from({ length: 20 }, (_, bone) => {
  const index = FINGER_NAMES.findIndex((name, position) => {
    const first = firstBone(name);
    return position === 0
      ? bone >= first && bone < first + 3
      : bone > first && bone < first + 4;
  });
  return index === -1 ? PALM : index;
});

const cache = new Map<string, BufferGeometry>();

/**
 * The skin of a hand in its bind pose. Attributes besides the usual ones:
 * `finger` is which finger and how much of it, `nail` is the position on the last bone for drawing the nail.
 */
export const handGeometry = (
  level: number,
  isMirrored: boolean,
): BufferGeometry => {
  const key = `${level}/${isMirrored}`;
  const known = cache.get(key);
  if (known) return known;
  const { vertices, triangles } = skinAt(level);
  const count = vertices.length;
  const position = new Float32Array(count * 3);
  const skinIndex = new Uint8Array(count * 4);
  const skinWeight = new Float32Array(count * 4);
  const finger = new Float32Array(count * 2);
  const nail = new Float32Array(count * 3);
  const joint = new Float32Array(count);
  vertices.forEach(({ at, weights }, index) => {
    position.set(at, index * 3);
    const top = [...weights].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = top.reduce((total, [, share]) => total + share, 0);
    top.forEach(([bone, share], k) => {
      skinIndex[index * 4 + k] = bone;
      skinWeight[index * 4 + k] = share / sum;
    });
    const shares = [0, 0, 0, 0, 0, 0];
    for (const [bone, share] of weights) shares[FINGER_OF_BONE[bone]] += share;
    const main = shares.slice(0, 5).indexOf(Math.max(...shares.slice(0, 5)));
    finger[index * 2] = main;
    finger[index * 2 + 1] = shares[main];
    const name = FINGER_NAMES[main];
    const last = BIND_FRAMES[firstBone(name) + (name === "thumb" ? 2 : 3)];
    nail.set(toLocal(last, at), index * 3);
    // Distance to the middle joint, for the creases on the back of the finger.
    const middle = BIND_FRAMES[firstBone(name) + (name === "thumb" ? 1 : 2)];
    joint[index] = toLocal(middle, at)[2];
  });
  const indices = isMirrored
    ? triangles.map((_, i) => triangles[i - (i % 3) + [0, 2, 1][i % 3]])
    : triangles;
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(position, 3));
  geometry.setAttribute("skinIndex", new BufferAttribute(skinIndex, 4));
  geometry.setAttribute("skinWeight", new BufferAttribute(skinWeight, 4));
  geometry.setAttribute("finger", new BufferAttribute(finger, 2));
  geometry.setAttribute("nail", new BufferAttribute(nail, 3));
  geometry.setAttribute("knuckle", new BufferAttribute(joint, 1));
  geometry.setIndex(
    count > 65535
      ? new BufferAttribute(new Uint32Array(indices), 1)
      : new BufferAttribute(new Uint16Array(indices), 1),
  );
  geometry.computeVertexNormals();
  if (isMirrored) {
    // The mirrored copy is turned inside out again by the bones, so its normals must point outward here.
    const normal = geometry.getAttribute("normal") as BufferAttribute;
    for (let i = 0; i < normal.array.length; i++)
      (normal.array as Float32Array)[i] *= -1;
  }
  cache.set(key, geometry);
  return geometry;
};

export const dropHandGeometry = (): void => {
  for (const geometry of cache.values()) geometry.dispose();
  cache.clear();
};
