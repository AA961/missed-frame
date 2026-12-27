import {
  add,
  along,
  clamp,
  cross,
  dot,
  len,
  mix,
  scale,
  smooth,
  sub,
  unit,
} from "./geometry.mjs";

const noise = (seed) => {
  const wave = Math.sin(seed * 127.1 + 11.7) * 43758.5453;
  return wave - Math.floor(wave);
};

/** 1 on the scalp, 0 on the face and neck. The line runs over the forehead, past the temples and behind the ears. */
export const scalpAt = (point, joints) => {
  const eye = joints.eyeMiddle;
  const back = clamp((eye[0] - 0.005 - point[0]) / 0.2);
  const front = 0.066 - 0.012 * smooth(0.02, 0.06, Math.abs(point[2]));
  const line =
    eye[1] +
    (back < 0.22
      ? mix([front, 0, 0], [0.034, 0, 0], smooth(0.05, 0.22, back))[0]
      : back < 0.5
        ? mix([0.034, 0, 0], [0.012, 0, 0], smooth(0.22, 0.5, back))[0]
        : mix([0.012, 0, 0], [-0.062, 0, 0], smooth(0.5, 0.78, back))[0]);
  return smooth(line - 0.004, line + 0.006, point[1]);
};

/** Thick swept-back strands on top of short sides. Every strand is a flat, pointed cone. */
export const makeHair = ({ joints, body }, normals) => {
  const eye = joints.eyeMiddle;
  const at = [];
  const weights = [];
  const faces = [];
  const shade = [];
  const roots = [];
  const candidates = body.at
    .map((point, index) => ({
      point,
      normal: normals[index],
      own: body.weights[index].head ?? 0,
    }))
    .filter(
      ({ point, normal, own }) =>
        own > 0.6 &&
        scalpAt(point, joints) > 0.5 &&
        normal[1] > 0.12 &&
        point[1] > eye[1] + 0.05,
    )
    .sort((a, b) => b.point[0] - a.point[0]);
  // Also between the points of the head, so the strands sit close.
  const extra = candidates.flatMap((a, index) =>
    candidates
      .slice(index + 1, index + 40)
      .filter((b) => len(sub(a.point, b.point)) < 0.03)
      .map((b) => ({
        point: mix(a.point, b.point, 0.5),
        normal: unit(add(a.normal, b.normal)),
      })),
  );
  for (const root of [...candidates, ...extra])
    if (!roots.some((other) => len(sub(other.point, root.point)) < 0.0135))
      roots.push(root);

  const RINGS = 6;
  const AROUND = 5;
  roots.forEach(({ point, normal }, index) => {
    const [r1, r2, r3, r4] = [1, 2, 3, 4].map((part) =>
      noise(index * 4 + part),
    );
    const front = smooth(eye[0] - 0.08, eye[0] - 0.02, point[0]);
    const top = smooth(0.35, 0.85, normal[1]);
    const side = point[2] / 0.08;
    const length = 0.045 + 0.034 * top + 0.03 * front + 0.028 * r1;
    const start = unit(
      add(
        add(scale(normal, 0.3 + 0.62 * front), [
          -0.85,
          0.05 + 0.42 * front,
          side * 0.1,
        ]),
        [0, (r2 - 0.5) * 0.35, (r3 - 0.5) * 0.4],
      ),
    );
    const finish = unit([
      -1,
      -0.62 + 0.42 * front + (r4 - 0.5) * 0.5,
      side * 0.2 + (r2 - 0.5) * 0.35,
    ]);
    const wide = 0.0105 + 0.0045 * r3;
    let spot = along(point, normal, -0.004);
    const from = at.length;
    for (let ring = 0; ring < RINGS; ring++) {
      const t = ring / (RINGS - 1);
      const direction = unit(mix(start, finish, Math.pow(t, 0.8)));
      if (ring) spot = along(spot, direction, length / (RINGS - 1));
      const across = unit(cross(direction, normal));
      const thick = unit(cross(across, direction));
      const size =
        wide *
          (t < 0.3
            ? 0.8 + t * 0.7
            : 1.01 * Math.pow(1 - (t - 0.3) / 0.7, 0.75)) +
        0.0004;
      for (let corner = 0; corner < AROUND; corner++) {
        const angle = (corner / AROUND) * Math.PI * 2;
        at.push(
          add(
            spot,
            add(
              scale(across, Math.cos(angle) * size),
              scale(thick, Math.sin(angle) * size * 0.55),
            ),
          ),
        );
        weights.push({ head: 1 });
        shade.push(0.62 + 0.38 * t * (0.7 + 0.3 * r1));
      }
      if (ring) {
        for (let corner = 0; corner < AROUND; corner++) {
          const next = (corner + 1) % AROUND;
          faces.push(
            [
              from + (ring - 1) * AROUND + corner,
              from + (ring - 1) * AROUND + next,
              from + ring * AROUND + next,
              from + ring * AROUND + corner,
            ].reverse(),
          );
        }
      }
    }
  });
  void dot;
  return { at, weights, faces, shade, part: "hair" };
};
