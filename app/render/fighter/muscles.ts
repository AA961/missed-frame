/**
 * Muscles finer than the mesh, drawn from where a point sits on the resting body. Metres, x forward, y up, z sideways.
 * The height bends the light and darkens the hollows, so the body reads clearly from a distance.
 */
export const MUSCLES = /* glsl */ `
float groove(float d, float w) { return -exp(-(d * d) / (w * w)); }
float band(float a, float b, float soft, float v) { return smoothstep(a, a + soft, v) * smoothstep(b, b - soft, v); }
float muscles(vec3 p, float front) {
  float z = abs(p.z);
  float y = p.y;
  float h = 0.0;
  float torso = smoothstep(0.225, 0.19, z);
  float F = smoothstep(0.05, 0.4, front) * torso;
  float B = smoothstep(-0.05, -0.4, front) * torso;
  // Stomach
  float belly = F * smoothstep(0.1, 0.082, z) * smoothstep(1.03, 1.06, y) * smoothstep(1.3, 1.27, y + z * 0.4);
  h += belly * (groove(p.z, 0.007) + 0.85 * groove(y - 1.122 - z * 0.05, 0.007) + 0.9 * groove(y - 1.172 - z * 0.08, 0.007) + 0.85 * groove(y - 1.222 - z * 0.12, 0.007));
  h += F * band(1.03, 1.27, 0.04, y) * 1.1 * groove(z - 0.083 - (y - 1.15) * 0.1, 0.009);
  // Chest
  float edge = 1.292 + 3.0 * pow(max(z - 0.05, 0.0), 2.0) + 0.02 * exp(-(z * z) / 0.0009);
  h += F * 1.7 * groove(y - edge, 0.012) * smoothstep(0.0, 0.02, z);
  h += F * band(1.29, 1.47, 0.03, y) * 0.9 * groove(p.z, 0.008);
  h += F * 0.6 * groove(y - 1.478 - z * 0.12, 0.01) * band(0.02, 0.2, 0.02, z);
  // Ribs and flanks
  h += smoothstep(-0.35, 0.1, front) * smoothstep(0.95, 0.6, front) * torso * band(0.1, 0.21, 0.02, z) * band(1.13, 1.31, 0.03, y) * 0.55 * sin((y - z * 0.55) * 150.0);
  // Back
  h += B * band(1.06, 1.5, 0.04, y) * 1.3 * groove(p.z, 0.013);
  h += B * band(1.06, 1.27, 0.05, y) * 0.8 * groove(z - 0.05, 0.012);
  h += B * band(0.02, 0.19, 0.02, z) * 0.9 * groove(y - 1.215 - z * 1.35, 0.013);
  h += B * band(1.31, 1.45, 0.03, y) * 0.8 * groove(z - 0.085 - (y - 1.31) * 0.25, 0.013);
  h += B * band(0.06, 0.2, 0.03, z) * 0.6 * groove(y - 1.335 - z * 0.25, 0.013);
  // Upper arm: shoulder cap, then the line between front and back
  vec3 arm = vec3(p.x - 0.02, y - 1.454, z - 0.235);
  vec3 along = vec3(-0.0155, -0.739, -0.0) + vec3(0.0, 0.0, 0.673);
  float t = dot(arm, along) / 0.27;
  vec3 off = arm - along * dot(arm, along);
  float outer = dot(normalize(off + 1e-5), normalize(vec3(0.0, 0.673, 0.739)));
  float onArm = smoothstep(0.21, 0.24, z) * smoothstep(1.02, 0.9, t);
  float cap = mix(0.08, 0.5, smoothstep(-0.3, 0.95, outer));
  h += onArm * 1.2 * groove(t - cap, 0.05) * smoothstep(-0.7, 0.0, outer);
  h += onArm * smoothstep(cap, cap + 0.12, t) * 0.9 * groove(off.x + 0.004, 0.009) * smoothstep(0.25, 0.7, abs(outer));
  return h;
}
vec3 bent(vec3 surface, vec3 normal, vec2 slope, float face) {
  vec3 x = dFdx(surface);
  vec3 y = dFdy(surface);
  vec3 r1 = cross(y, normal);
  vec3 r2 = cross(normal, x);
  float area = dot(x, r1) * face;
  vec3 grad = sign(area) * (slope.x * r1 + slope.y * r2);
  return normalize(abs(area) * normal - grad);
}
`;
