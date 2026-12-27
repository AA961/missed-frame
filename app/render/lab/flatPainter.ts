import type { ControlDef, DeviceDef, Slab } from "@/types/device";
import {
  FINGER_NAMES,
  HAND_SIDES,
  nameOf,
  type HandSide,
} from "@/engine/hands/rig";
import type { HandPlan, LabPose } from "@/engine/hands/motionPlan";
import { FINGER_COLORS } from "@/engine/hands/fingerAssignment";
import { pressedArms } from "./arms";
import { add, cross, unit, type Vec3 } from "@/engine/hands/math3";
import type { ControlMark, Palette } from "./deviceModel";
import type { HandLook } from "./handModel";
import { SYMBOLS } from "./symbols";
import { makeProjector, project, type Orbit, type Projector } from "./orbit";
import { PAD_HEIGHT, deckOf, padDistance } from "./padShape";
import { paintHandShape } from "./overlay";

/** The same picture without WebGL: flat colours, but every finger still moves on its own. */
export interface FlatInput {
  device: DeviceDef;
  used: ReadonlySet<string>;
  pose: LabPose;
  plan: HandPlan;
  orbit: Orbit;
  marks: ReadonlyMap<string, ControlMark>;
  lights: ReadonlyMap<string, ControlMark>;
  palette: Palette;
  hand: HandLook;
  shownHands: readonly HandSide[];
}
type Ctx = CanvasRenderingContext2D;

const polygon = (ctx: Ctx, view: Projector, points: Vec3[]): void => {
  ctx.beginPath();
  points.forEach((point, index) => {
    const { x, y } = project(view, point);
    if (index) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  });
  ctx.closePath();
};

const roundedBox = (
  cx: number,
  cz: number,
  w: number,
  d: number,
  radius: number,
  y: number,
): Vec3[] => {
  const r = Math.min(radius, w / 2, d / 2);
  const corners: [number, number, number][] = [
    [w / 2 - r, -d / 2 + r, -90],
    [w / 2 - r, d / 2 - r, 0],
    [-w / 2 + r, d / 2 - r, 90],
    [-w / 2 + r, -d / 2 + r, 180],
  ];
  return corners.flatMap(([x, z, from]) =>
    [0, 30, 60, 90].map((turn): Vec3 => {
      const angle = ((from + turn) * Math.PI) / 180;
      return [cx + x + Math.cos(angle) * r, y, cz + z + Math.sin(angle) * r];
    }),
  );
};

const shade = (hex: string, amount: number): string => {
  const value = parseInt(hex.slice(1), 16);
  const mixTo = amount > 0 ? 255 : 0;
  return `rgb(${[16, 8, 0].map((shift) => Math.round(((value >> shift) & 255) + (mixTo - ((value >> shift) & 255)) * Math.abs(amount))).join()})`;
};

const outlines = new Map<string, [number, number][]>();
const padOutline = (
  style: Parameters<typeof deckOf>[0],
): [number, number][] => {
  const known = outlines.get(style);
  if (known) return known;
  // March along the shell so that both handles are followed.
  const points: [number, number][] = [];
  const inside = (x: number, z: number): boolean =>
    [0, 0.8, -0.8].some(
      (lift) => padDistance(style, [x, PAD_HEIGHT + lift, z]) < 0,
    );
  for (let x = -9.5; x <= 9.5; x += 0.35)
    for (let z = -7; z <= 9.5; z += 0.05)
      if (inside(x, z)) {
        points.push([x, z]);
        break;
      }
  for (let x = 9.5; x >= -9.5; x -= 0.35)
    for (let z = 9.5; z >= -7; z -= 0.05)
      if (inside(x, z)) {
        points.push([x, z]);
        break;
      }
  outlines.set(style, points);
  return points;
};

const drawBody = (
  ctx: Ctx,
  view: Projector,
  device: DeviceDef,
  palette: Palette,
): void => {
  if (device.body.kind === "pad") {
    const deck = PAD_HEIGHT + deckOf(device.body.style);
    const outline = padOutline(device.body.style);
    for (const [y, color] of [
      [PAD_HEIGHT - 1, shade(palette.case, -0.45)],
      [deck, palette.case],
    ] as const) {
      polygon(
        ctx,
        view,
        outline.map(([x, z]) => [x, y, z]),
      );
      ctx.fillStyle = color;
      ctx.fill();
    }
    return;
  }
  const tones: Record<Slab["tone"], string> = {
    case: palette.case,
    plate: palette.plate,
    dark: palette.dark,
    screen: "#10151b",
  };
  for (const slab of device.body.slabs) {
    const color = tones[slab.tone];
    polygon(
      ctx,
      view,
      roundedBox(slab.x, slab.z, slab.w, slab.d, slab.radius, slab.from),
    );
    ctx.fillStyle = shade(color, -0.45);
    ctx.fill();
    polygon(
      ctx,
      view,
      roundedBox(slab.x, slab.z, slab.w, slab.d, slab.radius, slab.to),
    );
    ctx.fillStyle = color;
    ctx.fill();
  }
};

/** Corners of the top of a control, wherever it faces. */
const faceOf = (control: ControlDef, at: Vec3): Vec3[] => {
  const right = unit(
    cross(control.normal[1] > 0.9 ? [0, 0, -1] : [0, 1, 0], control.normal),
  );
  const ahead = unit(cross(control.normal, right));
  const spot = (x: number, z: number): Vec3 =>
    add(at, [
      right[0] * x + ahead[0] * z,
      right[1] * x + ahead[1] * z,
      right[2] * x + ahead[2] * z,
    ]);
  const [w, d] = [control.w / 2, control.d / 2];
  if (control.shape === "round")
    return Array.from({ length: 24 }, (_, index) =>
      spot(
        Math.cos((index * Math.PI) / 12) * w,
        Math.sin((index * Math.PI) / 12) * d,
      ),
    );
  if (control.shape === "cross") {
    const a = control.w * 0.17;
    return [
      [-a, -w],
      [a, -w],
      [a, -a],
      [w, -a],
      [w, a],
      [a, a],
      [a, w],
      [-a, w],
      [-a, a],
      [-w, a],
      [-w, -a],
      [-a, -a],
    ].map(([x, z]) => spot(x, z));
  }
  const inset = control.kind === "key" ? 0.86 : 1;
  return roundedBox(0, 0, control.w * inset, control.d * inset, 0.25, 0).map(
    ([x, , z]) => spot(x, z),
  );
};

const mixHex = (a: string, b: string, t: number): string => {
  const [p, q] = [parseInt(a.slice(1), 16), parseInt(b.slice(1), 16)];
  return `rgb(${[16, 8, 0].map((shift) => Math.round(((p >> shift) & 255) * (1 - t) + ((q >> shift) & 255) * t)).join()})`;
};

const drawControl = (
  ctx: Ctx,
  view: Projector,
  control: ControlDef,
  input: FlatInput,
): void => {
  const { pose, plan, palette, used, marks } = input;
  const isMover = control === plan.mover;
  const press = control.travel * (pose.depth[control.id] ?? 0);
  const lean = isMover ? plan.leanOf(pose.lean).offset : ([0, 0, 0] as Vec3);
  const at = add(
    [
      control.at[0] - control.normal[0] * press,
      control.at[1] - control.normal[1] * press,
      control.at[2] - control.normal[2] * press,
    ],
    lean,
  );
  const mark = marks.get(control.id);
  const base =
    control.tint ??
    (used.has(control.id) || isMover ? palette.capUsed : palette.cap);
  const hasArms = isMover && control.shape === "cross";
  const color =
    mark && !hasArms
      ? mixHex(base, mark.color, 0.2 + 0.75 * mark.strength)
      : base;
  if (control.kind === "lever") {
    const foot = project(view, plan.leanOf([0, 0]).pivot);
    const top = project(view, at);
    ctx.strokeStyle = "#b9bfc5";
    ctx.lineWidth = top.scale * 0.8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(foot.x, foot.y);
    ctx.lineTo(top.x, top.y);
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(top.x, top.y, top.scale * 1.75, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  polygon(
    ctx,
    view,
    faceOf(control, [
      at[0] - control.normal[0] * control.h,
      at[1] - control.normal[1] * control.h,
      at[2] - control.normal[2] * control.h,
    ]),
  );
  ctx.fillStyle = shade(palette.cap, -0.4);
  ctx.fill();
  polygon(ctx, view, faceOf(control, at));
  ctx.fillStyle = color;
  ctx.fill();
  if (hasArms && mark) {
    const [a, w] = [control.w * 0.17, control.w / 2];
    for (const [x, y] of pressedArms(pose.lean)) {
      const corners = [
        [a, -a],
        [w, -a],
        [w, a],
        [a, a],
      ].map(([along, side]): Vec3 => [
        at[0] + x * along + y * side,
        at[1],
        at[2] - y * along + x * side,
      ]);
      polygon(ctx, view, corners);
      ctx.fillStyle = mark.color;
      ctx.fill();
    }
  }
  if (!control.label || control.normal[1] < 0.5) return;
  const { x, y, scale } = project(view, at);
  ctx.save();
  ctx.translate(x, y);
  const symbol = SYMBOLS[control.label];
  if (symbol) symbol(ctx, scale * control.w);
  else {
    ctx.font = `600 ${scale * Math.min(0.9, (control.w * 0.95) / Math.max(1, control.label.length * 0.62))}px 'Saira Condensed', 'Arial Narrow', sans-serif`;
    ctx.fillStyle = palette.legend;
    ctx.globalAlpha = used.has(control.id) ? 1 : 0.55;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(control.label, 0, 0);
  }
  ctx.restore();
};

const drawHand = (
  ctx: Ctx,
  view: Projector,
  input: FlatInput,
  side: HandSide,
): void => {
  const hand = input.pose.hands[side];
  if (!hand) return;
  const { hand: look, lights } = input;
  ctx.save();
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.globalAlpha = look.opacity;
  const paint = (
    color: string,
    grow: number,
    only?: (typeof FINGER_NAMES)[number],
  ): void => {
    ctx.strokeStyle = color;
    paintHandShape(ctx, hand, view, grow, only);
  };
  const edge = shade(look.skin, -0.42);
  const wrist = project(view, hand.palm.o);
  const elbow = project(view, hand.elbow);
  if (!look.hasTipsOnly) {
    ctx.strokeStyle = look.sleeve;
    ctx.lineWidth = wrist.scale * 6.4;
    ctx.beginPath();
    ctx.moveTo(
      wrist.x + (elbow.x - wrist.x) * 0.16,
      wrist.y + (elbow.y - wrist.y) * 0.16,
    );
    ctx.lineTo(elbow.x, elbow.y);
    ctx.stroke();
    paint(edge, 1.6);
    paint(look.skin, 0);
  }
  // Fingers one by one from the back, so each keeps its own edge.
  const order = [...FINGER_NAMES].sort(
    (a, b) =>
      project(view, hand.joints[b][3]).depth -
      project(view, hand.joints[a][3]).depth,
  );
  for (const name of order) {
    const light = lights.get(`${side}-${name}`);
    if (look.hasTipsOnly) {
      const tip = project(view, hand.joints[name][3]);
      ctx.fillStyle = light
        ? light.color
        : FINGER_COLORS[nameOf(`${side}-${name}`)];
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, tip.scale * 0.6, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    paint(edge, 1.6, name);
    const tinted =
      look.tint > 0
        ? mixHex(look.skin, FINGER_COLORS[name], look.tint)
        : look.skin;
    paint(
      light && light.strength > 0
        ? mixHex(look.skin, light.color, 0.3 + 0.6 * light.strength)
        : tinted,
      0,
      name,
    );
  }
  ctx.restore();
};

export const drawFlat = (
  ctx: Ctx,
  width: number,
  height: number,
  input: FlatInput,
): void => {
  const view = makeProjector(input.orbit, width, height);
  ctx.fillStyle = input.palette.desk;
  ctx.fillRect(0, 0, width, height);
  // Side view of a pad: shoulder buttons are behind the shell, so they are drawn first.
  const hidden = input.device.controls.filter((item) => item.normal[1] < 0.5);
  const isBehind = view.forward[2] < 0;
  if (isBehind) hidden.forEach((item) => drawControl(ctx, view, item, input));
  drawBody(ctx, view, input.device, input.palette);
  const front = input.device.controls.filter(
    (item) => item.normal[1] >= 0.5 || !isBehind,
  );
  front
    .sort((a, b) => project(view, b.at).depth - project(view, a.at).depth)
    .forEach((item) => drawControl(ctx, view, item, input));
  for (const side of HAND_SIDES)
    if (input.shownHands.includes(side)) drawHand(ctx, view, input, side);
};
