const LIMB_BONES: [RegExp, number, number][] = [
  [/^foreArm1/, 0, 0.55],
  [/^(foreArm2|hand)/, 0, 1],
  [/^shin1/, 2, 0.7],
  [/^(shin2|foot|toes)/, 2, 1],
];

/** How much every point belongs to each arm or leg: left arm, right arm, left leg, right leg. */
export const limbShares = (
  count: number,
  bones: ArrayLike<number>,
  weights: ArrayLike<number>,
  names: readonly string[],
): Float32Array => {
  const limb = new Float32Array(count * 4);
  const rules = names.map((name) => {
    const rule = LIMB_BONES.find(([pattern]) => pattern.test(name));
    return rule
      ? { index: rule[1] + (name.endsWith("R") ? 1 : 0), share: rule[2] }
      : null;
  });
  for (let slot = 0; slot < count * 4; slot++) {
    const rule = rules[bones[slot]];
    if (rule)
      limb[Math.floor(slot / 4) * 4 + rule.index] +=
        (weights[slot] / 255) * rule.share;
  }
  return limb;
};
