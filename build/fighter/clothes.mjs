import {
  along,
  clamp,
  inverseDistance,
  len,
  lerp,
  mix,
  normalsOf,
  smooth,
  sub,
  subdivide,
  tubeFaces,
  unit,
} from "./geometry.mjs";

const SIDES = ["L", "R"];
const TAU = Math.PI * 2;
const ridge = (value) => 1 - Math.abs(Math.sin(value)) * 2;
const bump = (value, middle, width) =>
  Math.exp(-(((value - middle) / width) ** 2));

/** Loose training trousers, grown from the legs so they bend exactly like them. */
export const makeTrousers = ({ joints, body }) => {
  const waist = joints.spine1[1] + 0.045;
  const hem = joints.shin1L[1] - 0.29;
  const crotch = joints.thigh1L[1] - 0.085;
  const legWeight = (weights) =>
    Object.entries(weights).reduce(
      (sum, [bone, weight]) =>
        sum + (/^(root|thigh|shin|foot|spine[12])/.test(bone) ? weight : 0),
      0,
    );
  const isInside = (index) =>
    legWeight(body.weights[index]) > 0.5 &&
    body.at[index][1] < waist + 0.012 &&
    body.at[index][1] > hem - 0.012;
  const picked = body.faces.filter((face) => face.every(isInside));
  const order = [...new Set(picked.flat())];
  const place = new Map(order.map((index, position) => [index, position]));
  let piece = {
    at: order.map((index) => body.at[index]),
    weights: order.map((index) => body.weights[index]),
    faces: picked.map((face) => face.map((index) => place.get(index))),
  };

  // Straight borders at the waist and the ankles
  const uses = new Map();
  for (const face of piece.faces)
    face.forEach((a, corner) => {
      const b = face[(corner + 1) % face.length];
      const key = a < b ? `${a}/${b}` : `${b}/${a}`;
      uses.set(key, (uses.get(key) ?? 0) + 1);
    });
  const border = new Set(
    [...uses]
      .filter(([, count]) => count === 1)
      .flatMap(([key]) => key.split("/").map(Number)),
  );
  piece.at = piece.at.map((point, index) =>
    border.has(index)
      ? [point[0], point[1] > 0.6 ? waist : hem, point[2]]
      : point,
  );
  piece = subdivide(piece);

  const sideOf = (weights) =>
    SIDES.map((side) =>
      ["thigh1", "thigh2", "shin1", "shin2", "foot"].reduce(
        (sum, bone) => sum + (weights[bone + side] ?? 0),
        0,
      ),
    ).reduce((a, b) => a - b) > 0
      ? "L"
      : "R";
  const axisAt = (side, y) => {
    const [hip, knee, ankle] = [
      joints[`thigh1${side}`],
      joints[`shin1${side}`],
      joints[`foot${side}`],
    ];
    return y > knee[1]
      ? mix(knee, hip, (y - knee[1]) / (hip[1] - knee[1]))
      : mix(ankle, knee, (y - ankle[1]) / (knee[1] - ankle[1]));
  };
  const normals = normalsOf(piece.at, piece.faces);
  const lag = [];
  const shade = [];
  const wide = (y) => {
    const knee = joints.shin1L[1];
    if (y > knee)
      return lerp(0.108, 0.116, clamp((y - knee) / (crotch - knee)));
    return lerp(0.119, 0.108, clamp((y - hem) / (knee - hem)));
  };
  piece.at = piece.at.map((point, index) => {
    const [, y] = point;
    const side =
      y > crotch ? (point[2] < 0 ? "L" : "R") : sideOf(piece.weights[index]);
    const axis = axisAt(side, y);
    const radial = [point[0] - axis[0], 0, point[2] - axis[2]];
    const angle = Math.atan2(radial[2] * (side === "L" ? -1 : 1), radial[0]);
    const knee = joints.shin1L[1];
    const loose = 1 - smooth(crotch - 0.12, crotch + 0.05, y);
    const drop = clamp((crotch - y) / (crotch - hem));
    const share = loose * lerp(0.35, 0.9, smooth(0, 0.6, drop));
    const radius = len(radial);
    const wanted = lerp(radius + 0.014, wide(y), share);
    // Cloth hangs in long folds, bunches above the hem and pulls at knee and hip.
    const long =
      0.006 * share * Math.sin(angle * 5 + y * 5 + (side === "L" ? 0.7 : 0)) +
      0.0035 * share * Math.sin(angle * 9 - y * 11);
    const gather =
      0.0075 *
      bump(y, hem + 0.045, 0.05) *
      ridge((y / 0.052) * Math.PI + Math.sin(angle * 2 + 0.6) * 1.5);
    const kneeFold =
      0.006 *
      bump(y, knee - 0.02, 0.075) *
      ridge((y / 0.06) * Math.PI + angle * 1.4) *
      (0.4 + 0.6 * clamp(-Math.cos(angle) * 0.7 + 0.5));
    const hipFold =
      0.0055 *
      bump(y, crotch + 0.015, 0.085) *
      ridge(((y - crotch) / 0.05 - Math.abs(angle) * 0.9) * Math.PI);
    const fold = long + gather + kneeFold + hipFold;
    lag.push(clamp(loose * smooth(0, 1, drop) * (0.4 + 0.6 * drop)));
    shade.push(clamp(1 + fold * 34, 0.62, 1));
    if (y > crotch + 0.05)
      return along(
        along(point, normals[index], 0.012),
        normals[index],
        hipFold,
      );
    const direction = unit(radial);
    const legPoint = [
      axis[0] + direction[0] * (wanted + fold),
      y,
      axis[2] + direction[2] * (wanted + fold),
    ];
    const hipPoint = along(point, normals[index], 0.012 + hipFold);
    const joined = mix(hipPoint, legPoint, loose);
    const limit = 0.004;
    return [
      joined[0],
      joined[1],
      side === "L" ? Math.min(-limit, joined[2]) : Math.max(limit, joined[2]),
    ];
  });
  const own = piece.at.map((point) =>
    point[1] < hem + 0.012 ? "trim" : "trousers",
  );
  return {
    ...piece,
    part: own,
    lag,
    shade,
    waist,
    hem,
    covers: (point, weights) =>
      legWeight(weights) > 0.5 &&
      point[1] < waist - 0.02 &&
      point[1] > hem + 0.05,
  };
};

/** A cloth belt with a knot and two loose ends that swing on their own bones. */
export const makeBelt = ({ body }, trousers, { TAILS, TAIL_BONES }) => {
  const at = [];
  const weights = [];
  const faces = [];
  const part = [];
  const lag = [];
  const shade = [];
  const joints = {};
  const push = (point, weight, dark = 1) => {
    at.push(point);
    weights.push(weight);
    part.push("belt");
    lag.push(0);
    shade.push(dark);
    return at.length - 1;
  };
  const middleY = trousers.waist - 0.012;
  const band = trousers.at.filter(
    (point) => Math.abs(point[1] - middleY) < 0.03,
  );
  const x =
    (Math.min(...band.map((p) => p[0])) + Math.max(...band.map((p) => p[0]))) /
    2;
  const SEGMENTS = 44;
  const torso = body.at
    .map((point, index) => [point, index])
    .filter(
      ([point, index]) =>
        Math.abs(point[1] - middleY) < 0.09 &&
        !Object.keys(body.weights[index]).some((bone) => /Arm|hand/.test(bone)),
    );
  const near = (point) =>
    inverseDistance(
      point,
      torso.map(([p]) => p),
      torso.map(([, index]) => body.weights[index]),
      5,
    );
  const reach = (angle) => {
    const direction = [Math.cos(angle), 0, Math.sin(angle)];
    const list = [
      ...band,
      ...torso.map(([p]) => p).filter((p) => Math.abs(p[1] - middleY) < 0.035),
    ];
    return Math.max(
      ...list.map((p) => {
        const q = [p[0] - x, 0, p[2]];
        const size = len(q);
        return (q[0] * direction[0] + q[2] * direction[2]) / size > 0.985
          ? size
          : 0;
      }),
    );
  };
  const raw = Array.from({ length: SEGMENTS }, (_, index) =>
    reach((index / SEGMENTS) * TAU),
  );
  const radii = raw.map(
    (_, index) =>
      (raw[(index + SEGMENTS - 1) % SEGMENTS] +
        raw[index] * 2 +
        raw[(index + 1) % SEGMENTS]) /
      4,
  );
  const PROFILE = [
    [-0.029, -0.006],
    [-0.027, 0.004],
    [-0.004, 0.007],
    [0, 0.002],
    [0.004, 0.007],
    [0.027, 0.004],
    [0.029, -0.006],
  ];
  for (const [lift, grow] of PROFILE) {
    for (let segment = 0; segment < SEGMENTS; segment++) {
      const angle = (segment / SEGMENTS) * TAU;
      const radius = radii[segment] + grow;
      const point = [
        x + Math.cos(angle) * radius,
        middleY + lift + Math.cos(angle) * -0.012,
        Math.sin(angle) * radius,
      ];
      push(point, near(point), lift === 0 ? 0.6 : 1);
    }
  }
  faces.push(...tubeFaces(PROFILE.length, SEGMENTS));

  // The knot sits in front, a little to the right.
  const turn = 0.36;
  const front = radii[Math.round((turn / TAU) * SEGMENTS)] + 0.02;
  const knot = [
    x + Math.cos(turn) * front,
    middleY - 0.014,
    Math.sin(turn) * front,
  ];
  const knotWeight = near(knot);
  const from = at.length;
  const RINGS = 5;
  const ROUND = 10;
  for (let ring = 0; ring < RINGS; ring++) {
    const along01 = ring / (RINGS - 1);
    const size = [0.012, 0.026, 0.03, 0.026, 0.012][ring];
    for (let index = 0; index < ROUND; index++) {
      const angle = (index / ROUND) * TAU;
      const sideways = (along01 - 0.5) * 0.062;
      push(
        [
          knot[0] +
            Math.cos(angle) * size * 0.75 * Math.cos(turn) -
            Math.sin(turn) * sideways,
          knot[1] + Math.sin(angle) * size * 1.1,
          knot[2] +
            Math.cos(angle) * size * 0.75 * Math.sin(turn) +
            Math.cos(turn) * sideways,
        ],
        knotWeight,
        0.85,
      );
    }
  }
  faces.push(...tubeFaces(RINGS, ROUND, true, from));

  const LENGTH = [0.4, 0.33];
  for (let tail = 0; tail < TAILS; tail++) {
    const LEVELS = TAIL_BONES * 3;
    const start = at.length;
    const aside = tail === 0 ? 0.014 : -0.016;
    const top = [knot[0] + 0.006, knot[1] - 0.012, knot[2] + aside];
    const step = LENGTH[tail] / TAIL_BONES;
    for (let bone = 0; bone < TAIL_BONES; bone++)
      joints[`tail${tail + 1}${bone + 1}`] = [
        top[0],
        top[1] - step * bone,
        top[2],
      ];
    joints[`tail${tail + 1}End`] = [top[0], top[1] - LENGTH[tail], top[2]];
    for (let level = 0; level <= LEVELS; level++) {
      const place = (level / LEVELS) * TAIL_BONES;
      const bone = Math.min(TAIL_BONES - 1, Math.floor(place));
      const inBone = place - bone;
      const share = smooth(0.55, 1.45, inBone);
      const own = `tail${tail + 1}${bone + 1}`;
      const next = `tail${tail + 1}${Math.min(TAIL_BONES, bone + 2)}`;
      const weight =
        own === next ? { [own]: 1 } : { [own]: 1 - share, [next]: share };
      const wide = lerp(0.017, 0.029, smooth(0, 0.3, level / LEVELS));
      for (const [a, b] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ])
        push(
          [
            top[0] + b * 0.0035,
            top[1] - (level / LEVELS) * LENGTH[tail],
            top[2] + a * wide,
          ],
          weight,
          b < 0 ? 0.8 : 1,
        );
    }
    faces.push(...tubeFaces(LEVELS + 1, 4, true, start));
    faces.push([
      start + LEVELS * 4,
      start + LEVELS * 4 + 1,
      start + LEVELS * 4 + 2,
      start + LEVELS * 4 + 3,
    ]);
  }
  void sub;
  return {
    at,
    weights,
    faces: faces.map((face) => [...face].reverse()),
    part,
    lag,
    shade,
    joints,
  };
};
