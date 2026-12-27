import type { ControlDef, DeviceDef, Slab } from "@/types/device";
import type { Vec3 } from "@/engine/hands/math3";

export const UP: Vec3 = [0, 1, 0];
/** Distance between two keys of a normal keyboard, in centimetres. */
export const KEY = 1.905;

export const control = (
  input: Partial<ControlDef> & Pick<ControlDef, "id" | "kind" | "label" | "at">,
): ControlDef => ({
  shape: "round",
  normal: UP,
  w: 2.4,
  d: 2.4,
  h: 0.35,
  travel: 0.3,
  ...input,
});

/** An arcade button on a flat panel. */
export const arcade = (
  id: string,
  label: string,
  x: number,
  z: number,
  panel: number,
  extra: Partial<ControlDef> = {},
): ControlDef =>
  control({
    id,
    label,
    kind: "button",
    at: [x, panel + 0.42, z],
    w: 2.7,
    d: 2.7,
    h: 0.42,
    travel: 0.3,
    ...extra,
  });

export const boundsOf = (
  controls: readonly ControlDef[],
): { left: number; right: number; back: number; front: number } => {
  const xs = controls.flatMap(({ at, w }) => [at[0] - w / 2, at[0] + w / 2]);
  const zs = controls.flatMap(({ at, d }) => [at[2] - d / 2, at[2] + d / 2]);
  return {
    left: Math.min(...xs),
    right: Math.max(...xs),
    back: Math.min(...zs),
    front: Math.max(...zs),
  };
};

/** A flat box around a set of controls. */
export const panelAround = (
  controls: readonly ControlDef[],
  margin: [number, number, number, number],
  to: number,
  radius = 1.2,
  tone: Slab["tone"] = "case",
): Slab => {
  const { left, right, back, front } = boundsOf(controls);
  const [l, t, r, b] = margin;
  return {
    x: (left - l + right + r) / 2,
    z: (back - t + front + b) / 2,
    w: right - left + l + r,
    d: front - back + t + b,
    from: 0,
    to,
    radius,
    tone,
  };
};

export const viewOf = (slab: Slab, zoom = 1): DeviceDef["view"] => ({
  target: [slab.x, slab.to, slab.z + slab.d * 0.12],
  distance: Math.max(slab.w * 0.92, slab.d * 1.9, 26) * zoom,
});
