// Turns the rigged hand (WebXR Input Profiles, MIT, see LICENSE.md) into a small binary the app can inline.
// Run with: node build/hand/bake.mjs
// Space: centimetres, origin at the wrist, fingers along -z, back of the hand along +y, thumb of this left hand along +x.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const file = readFileSync(at("left.glb"));
const jsonLength = file.readUInt32LE(12);
const gltf = JSON.parse(file.subarray(20, 20 + jsonLength).toString());
const body = file.subarray(20 + jsonLength + 8);

const SIZES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const ARRAYS = { 5126: Float32Array, 5123: Uint16Array, 5121: Uint8Array };
const read = (index) => {
  const accessor = gltf.accessors[index];
  const view = gltf.bufferViews[accessor.bufferView];
  const Type = ARRAYS[accessor.componentType];
  const from =
    body.byteOffset + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  return new Type(
    body.buffer.slice(
      from,
      from + accessor.count * SIZES[accessor.type] * Type.BYTES_PER_ELEMENT,
    ),
  );
};
const [primitive] = gltf.meshes[0].primitives;
const position = read(primitive.attributes.POSITION);
const joints = read(primitive.attributes.JOINTS_0);
const weights = read(primitive.attributes.WEIGHTS_0);
const indices = read(primitive.indices);

const BONES = [
  "wrist",
  ...["thumb", "index", "middle", "ring", "pinky"].flatMap((finger) => {
    const name = finger === "thumb" ? finger : `${finger}-finger`;
    return finger === "thumb"
      ? [
          `${name}-metacarpal`,
          `${name}-phalanx-proximal`,
          `${name}-phalanx-distal`,
        ]
      : [
          `${name}-metacarpal`,
          `${name}-phalanx-proximal`,
          `${name}-phalanx-intermediate`,
          `${name}-phalanx-distal`,
        ];
  }),
];
const boneOf = gltf.skins[0].joints.map((node) => {
  const name = gltf.nodes[node].name;
  const index = BONES.indexOf(name);
  return index >= 0
    ? index
    : BONES.indexOf(name.replace("-tip", "-phalanx-distal"));
});
const nodeOf = (name) => gltf.nodes.find((node) => node.name === name);
const wrist = nodeOf("wrist").translation;
const place = ([x, y, z]) => [
  -(z - wrist[2]) * 100,
  -(x - wrist[0]) * 100,
  (y - wrist[1]) * 100,
];
const turn = ([x, y, z]) => [-z, -x, y];
const rotate = ([x, y, z, w], [a, b, c]) => {
  const ix = w * a + y * c - z * b,
    iy = w * b + z * a - x * c,
    iz = w * c + x * b - y * a,
    iw = -x * a - y * b - z * c;
  return [
    ix * w - iw * x - iy * z + iz * y,
    iy * w - iw * y - iz * x + ix * z,
    iz * w - iw * z - ix * y + iy * x,
  ];
};

// Weld the seams of the texture map, so the mesh can be smoothed as one closed skin.
const welded = new Map();
const vertices = [];
const remap = [];
for (let i = 0; i < position.length / 3; i++) {
  const key = [0, 1, 2]
    .map((k) => Math.round(position[i * 3 + k] * 1e5))
    .join();
  if (!welded.has(key)) {
    welded.set(key, vertices.length);
    const shares = new Map();
    for (let k = 0; k < 4; k++)
      if (weights[i * 4 + k] > 0)
        shares.set(
          boneOf[joints[i * 4 + k]],
          (shares.get(boneOf[joints[i * 4 + k]]) ?? 0) + weights[i * 4 + k],
        );
    const top = [...shares].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = top.reduce((total, [, share]) => total + share, 0);
    vertices.push({
      at: place([...position.slice(i * 3, i * 3 + 3)]),
      bones: top.map(([bone, share]) => [bone, share / sum]),
    });
  }
  remap.push(welded.get(key));
}
const triangles = [];
for (let i = 0; i < indices.length; i += 3) {
  const [a, b, c] = [
    remap[indices[i]],
    remap[indices[i + 1]],
    remap[indices[i + 2]],
  ];
  if (a !== b && b !== c && a !== c) triangles.push(a, b, c);
}

const bytes = new ArrayBuffer(
  4 + vertices.length * (6 + 4 + 4) + triangles.length * 2,
);
const view = new DataView(bytes);
view.setUint16(0, vertices.length, true);
view.setUint16(2, triangles.length, true);
let cursor = 4;
for (const { at: point } of vertices)
  for (const value of point) {
    view.setInt16(cursor, Math.round(value * 1500), true);
    cursor += 2;
  }
for (const { bones } of vertices)
  for (let k = 0; k < 4; k++) view.setUint8(cursor++, bones[k]?.[0] ?? 0);
for (const { bones } of vertices)
  for (let k = 0; k < 4; k++)
    view.setUint8(cursor++, Math.round((bones[k]?.[1] ?? 0) * 255));
for (const index of triangles) {
  view.setUint16(cursor, index, true);
  cursor += 2;
}
writeFileSync(at("../../src/assets/hands/hand.bin"), Buffer.from(bytes));

const round = (values) => values.map((value) => Number(value.toFixed(3)));
const rig = Object.fromEntries(
  BONES.map((name) => {
    const node = nodeOf(name);
    return [
      name,
      {
        at: round(place(node.translation)),
        up: round(turn(rotate(node.rotation, [0, 1, 0]))),
      },
    ];
  }),
);
for (const finger of [
  "thumb",
  "index-finger",
  "middle-finger",
  "ring-finger",
  "pinky-finger",
])
  rig[`${finger}-tip`] = {
    at: round(place(nodeOf(`${finger}-tip`).translation)),
    up: [],
  };
writeFileSync(
  at("../../src/assets/hands/bind.json"),
  `${JSON.stringify(rig, null, 1)
    .replace(/\n\s{3,}/g, " ")
    .replace(/\n\s\s\}/g, " }")}\n`,
);
console.log(
  vertices.length,
  "vertices",
  triangles.length / 3,
  "triangles",
  bytes.byteLength,
  "bytes",
);
