// The body of a fighter: MakeHuman's base mesh with chosen shape targets, on the trainer's own bones, with closed fists.
// Space: metres, x toward the opponent, y up, z to the fighter's right, feet on y = 0.
import { readFileSync } from "node:fs";
import {
  add,
  along,
  centre,
  cross,
  dot,
  scale,
  spinAround,
  sub,
  unit,
} from "./geometry.mjs";

export const SIDES = ["L", "R"];
/** Name in the app, name in the source. The order is the bone index. */
export const BONES = [
  ["root", "root"],
  ...[5, 4, 3, 2, 1].map((n) => [`spine${6 - n}`, `spine0${n}`]),
  ["neck1", "neck01"],
  ["neck2", "neck03"],
  ["head", "head"],
];
for (const side of SIDES) {
  for (const [name, from] of [
    ["clavicle", "clavicle"],
    ["shoulder", "shoulder01"],
    ["upperArm1", "upperarm01"],
    ["upperArm2", "upperarm02"],
    ["foreArm1", "lowerarm01"],
    ["foreArm2", "lowerarm02"],
    ["hand", "wrist"],
    ["thigh1", "upperleg01"],
    ["thigh2", "upperleg02"],
    ["shin1", "lowerleg01"],
    ["shin2", "lowerleg02"],
    ["foot", "foot"],
    ["toes", "toe2-1"],
  ]) {
    BONES.push([`${name}${side}`, `${from}.${side}`]);
  }
}
export const TAILS = 2;
export const TAIL_BONES = 4;
for (let tail = 1; tail <= TAILS; tail++)
  for (let part = 1; part <= TAIL_BONES; part++)
    BONES.push([`tail${tail}${part}`, null]);
export const boneIndex = Object.fromEntries(
  BONES.map(([name], index) => [name, index]),
);
const direct = Object.fromEntries(
  BONES.filter(([, from]) => from).map(([name, from]) => [from, name]),
);
const homeOf = (bone) => {
  if (direct[bone]) return direct[bone];
  const side = bone.slice(-1);
  if (bone === "neck02") return "neck1";
  if (bone.startsWith("pelvis")) return "root";
  if (bone.startsWith("breast")) return "spine4";
  if (bone.startsWith("finger") || bone.startsWith("metacarpal"))
    return `hand${side}`;
  if (bone.startsWith("toe")) return `toes${side}`;
  return "head";
};

/** `targets` maps names of shape targets to their share. */
export const loadBody = (folder, { targets, height }) => {
  const text = (name) => readFileSync(`${folder}/${name}`, "utf8");
  // The base body
  const source = [];
  const quads = [];
  const groups = {};
  let group = "";
  for (const line of text("base.obj").split("\n")) {
    if (line.startsWith("v "))
      source.push(line.split(/\s+/).slice(1, 4).map(Number));
    else if (line.startsWith("g ")) group = line.slice(2).trim();
    else if (line.startsWith("f ")) {
      const face = line
        .trim()
        .split(/\s+/)
        .slice(1)
        .map((item) => Number(item.split("/")[0]) - 1);
      (groups[group] ??= []).push(face);
      if (group === "body") quads.push(face);
    }
  }
  for (const [name, amount] of Object.entries(targets)) {
    for (const line of text(`${name}.target`).split("\n")) {
      if (!line || line.startsWith("#")) continue;
      const [index, x, y, z] = line.trim().split(/\s+/).map(Number);
      for (const [axis, value] of [x, y, z].entries())
        source[index][axis] += value * amount;
    }
  }
  const bodyIndex = [...new Set(quads.flat())];
  const low = Math.min(...bodyIndex.map((index) => source[index][1]));
  const high = Math.max(...bodyIndex.map((index) => source[index][1]));
  const ratio = height / (high - low);
  const at = source.map(([x, y, z]) => [
    z * ratio,
    (y - low) * ratio,
    -x * ratio,
  ]);
  // Bones
  const rig = JSON.parse(text("default.mhskel"));
  // The hips stand on the origin.
  const middle = centre(
    rig.joints[rig.bones["upperleg01.L"].head].map((index) => at[index]),
  )[0];
  for (const point of at) point[0] -= middle;
  const jointAt = (name) => centre(rig.joints[name].map((index) => at[index]));
  const headOf = (bone) => jointAt(rig.bones[bone].head);
  const tailOf = (bone) => jointAt(rig.bones[bone].tail);
  const { weights } = JSON.parse(text("default_weights.mhw"));
  const fine = source.map(() => ({}));
  for (const [bone, list] of Object.entries(weights))
    for (const [index, weight] of list)
      if (weight > 0) fine[index][bone] = (fine[index][bone] ?? 0) + weight;
  const weightOf = (index) => {
    const merged = {};
    for (const [bone, weight] of Object.entries(fine[index]))
      merged[homeOf(bone)] = (merged[homeOf(bone)] ?? 0) + weight;
    const total = Object.values(merged).reduce((sum, value) => sum + value, 0);
    if (!total) return { root: 1 };
    return Object.fromEntries(
      Object.entries(merged).map(([bone, weight]) => [bone, weight / total]),
    );
  };

  // Fists. The relaxed hand is kept as the second shape.
  const open = at.map((point) => [...point]);
  const palms = {};
  for (const side of SIDES) {
    const bones = [1, 2, 3, 4, 5].map((finger) =>
      [1, 2, 3].map((part) => `finger${finger}-${part}.${side}`),
    );
    const base = bones.map(([first]) => headOf(first));
    const forward = unit(
      sub(
        centre([1, 2, 3, 4].map((finger) => tailOf(bones[finger][0]))),
        centre([1, 2, 3, 4].map((finger) => base[finger])),
      ),
    );
    const across = unit(sub(base[4], base[1]));
    let palm = unit(cross(forward, across));
    const inward = [0, -1, side === "L" ? 1 : -1];
    if (dot(palm, inward) < 0) palm = scale(palm, -1);
    // Rotating around this axis takes the finger into the palm.
    const curlAxis = unit(cross(forward, palm));
    const CURL = [null, [72, 98, 62], [78, 98, 62], [82, 98, 62], [84, 96, 60]];
    const spreadFix = [0, 5, 1, -4, -9];
    palms[side] = palm;
    const poses = {};
    for (const finger of [1, 2, 3, 4]) {
      let chain = [];
      bones[finger].forEach((bone, part) => {
        chain = [
          ...chain,
          {
            pivot: headOf(bone),
            axis: curlAxis,
            angle: (CURL[finger][part] * Math.PI) / 180,
          },
        ];
        poses[bone] =
          part === 0
            ? [
                {
                  pivot: headOf(bone),
                  axis: palm,
                  angle:
                    ((side === "L" ? 1 : -1) * spreadFix[finger] * Math.PI) /
                    180,
                },
                ...chain,
              ]
            : chain;
      });
    }
    const thumbTurn = side === "L" ? 1 : -1;
    let chain = [];
    const THUMB = [
      [
        [forward, thumbTurn * -38],
        [curlAxis, 18],
        [palm, thumbTurn * -14],
      ],
      [
        [palm, thumbTurn * -46],
        [curlAxis, 14],
      ],
      [[palm, thumbTurn * -52]],
    ];
    bones[0].forEach((bone, part) => {
      chain = [
        ...chain,
        ...THUMB[part].map(([axis, degrees]) => ({
          pivot: headOf(bone),
          axis,
          angle: (degrees * Math.PI) / 180,
        })),
      ];
      poses[bone] = chain;
    });
    // The last turn is applied first, so every joint moves with the ones before it.
    const posed = (point, steps) =>
      steps.reduceRight(
        (p, { pivot, axis, angle }) =>
          add(pivot, spinAround(sub(p, pivot), axis, angle)),
        point,
      );
    for (const index of bodyIndex) {
      const own = Object.entries(fine[index]).filter(([bone]) => poses[bone]);
      if (!own.length) continue;
      const total = Object.values(fine[index]).reduce(
        (sum, value) => sum + value,
        0,
      );
      let moved = scale(
        open[index],
        1 - own.reduce((sum, [, weight]) => sum + weight, 0) / total,
      );
      for (const [bone, weight] of own)
        moved = along(moved, posed(open[index], poses[bone]), weight / total);
      at[index] = moved;
    }
  }

  const joints = Object.fromEntries(
    BONES.filter(([, from]) => from).map(([name, from]) => [
      name,
      headOf(from),
    ]),
  );
  for (const side of SIDES) {
    joints[`handEnd${side}`] = tailOf(`finger3-1.${side}`);
    joints[`palm${side}`] = palms[side];
    joints[`toeEnd${side}`] = tailOf(`toe2-3.${side}`);
  }
  joints.crown = tailOf("head");
  joints.eyeL = centre(
    [...new Set(groups["helper-l-eye"].flat())].map((index) => at[index]),
  );
  joints.eyeR = centre(
    [...new Set(groups["helper-r-eye"].flat())].map((index) => at[index]),
  );

  joints.eyeMiddle = centre([joints.eyeL, joints.eyeR]);

  const body = (() => {
    const map = new Map(bodyIndex.map((index, position) => [index, position]));
    return {
      at: bodyIndex.map((index) => at[index]),
      open: bodyIndex.map((index) => open[index]),
      weights: bodyIndex.map(weightOf),
      fine: bodyIndex.map((index) => fine[index]),
      faces: quads.map((face) => face.map((index) => map.get(index))),
    };
  })();
  return { joints, body };
};
