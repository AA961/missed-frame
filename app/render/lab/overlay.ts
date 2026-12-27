import type { DeviceDef } from "@/types/device";
import type { OverlaySettings, ShownHands } from "@/types/lab";
import type { HandPlan, LabPose } from "@/engine/hands/motionPlan";
import {
  FINGER_COLORS,
  FINGER_SHORT,
  fingerNumber,
} from "@/engine/hands/fingerAssignment";
import { add, type Vec3 } from "@/engine/hands/math3";
import {
  FINGERS,
  FINGER_NAMES,
  HAND_SIDES,
  RIG,
  fingerId,
  nameOf,
  sideOf,
  type FingerId,
} from "@/engine/hands/rig";
import { ARMS, pressedArms } from "./arms";
import type { ControlMark } from "./deviceModel";
import { project, type Projector } from "./orbit";

/** A word on a control: what a finger has to do there. */
export interface ControlTag {
  control: string;
  text: string;
  color: string;
  /** Set when the tag asks for something that has not happened yet. */
  job?: "press" | "release" | "keep";
}

export interface OverlayInput {
  view: Projector;
  plan: HandPlan;
  pose: LabPose;
  device: DeviceDef;
  used: ReadonlySet<string>;
  marks: ReadonlyMap<string, ControlMark>;
  overlay: OverlaySettings;
  shown: ShownHands;
  handOpacity: number;
  /** Fingers that press something in this technique. */
  busy: ReadonlySet<FingerId>;
  tags: readonly ControlTag[];
  frame: number;
  /** Where fingers have just been, newest last. */
  trails: ReadonlyMap<FingerId, readonly Vec3[]>;
  /** One colour for each finger. Without it the finger has the colour of what it does. */
  colorOf: (finger: FingerId) => string;
  /** For the ring on the next button. */
  nextColor: string | null;
  ink: { text: string; line: string; chip: string };
  /** Bigger letters when the picture is big. */
  unit: number;
}

const FONT = "'Saira Condensed', 'Arial Narrow', sans-serif";
type Ctx = CanvasRenderingContext2D;

const isShown = (shown: ShownHands, finger: FingerId): boolean =>
  shown === "both" || shown === sideOf(finger);

const chip = (
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  size: number,
  fill: string,
  ink: string,
  edge = "",
): void => {
  ctx.font = `600 ${size}px ${FONT}`;
  const width = ctx.measureText(text).width + size * 0.8;
  const height = size * 1.36;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x - width / 2, y - height / 2, width, height, 3);
  ctx.fill();
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.fillStyle = ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y + size * 0.05);
};

/** Labels, bones, paths and rings on top of the picture. Uses the same camera as the picture itself. */
export const drawOverlay = (ctx: Ctx, input: OverlayInput): void => {
  const { overlay, shown } = input;
  ctx.save();
  if (overlay.homes) drawHomes(ctx, input);
  if (overlay.paths && shown !== "none") drawTrails(ctx, input);
  if (overlay.outlines && shown !== "none") drawOutlines(ctx, input);
  if (overlay.skeleton && shown !== "none") drawSkeleton(ctx, input);
  if (overlay.contacts) drawContacts(ctx, input);
  if (overlay.upcoming) drawUpcoming(ctx, input);
  if (overlay.controls) {
    drawControls(ctx, input);
    drawPad(ctx, input);
  }
  if ((overlay.fingerNames || overlay.fingerNumbers) && shown !== "none")
    drawFingerNames(ctx, input);
  drawTags(ctx, input);
  ctx.restore();
};

const topOf = (input: OverlayInput, id: string): Vec3 | null => {
  const control = input.device.controls.find((item) => item.id === id);
  if (!control) return null;
  const press = control.travel * (input.pose.depth[id] ?? 0);
  const lean =
    id === input.plan.mover?.id
      ? input.plan.leanOf(input.pose.lean).offset
      : ([0, 0, 0] as Vec3);
  return add(add(control.at, lean), [
    -control.normal[0] * press,
    -control.normal[1] * press,
    -control.normal[2] * press,
  ]);
};

/** Letters of the keys in use, readable even under a finger. */
const drawControls = (ctx: Ctx, input: OverlayInput): void => {
  const { view, device, used, marks, unit, ink } = input;
  for (const control of device.controls) {
    if (!used.has(control.id) || !control.label) continue;
    const top = topOf(input, control.id)!;
    // Shoulder buttons sit behind the pad, so their names go outside instead of over the buttons in front.
    const isBehind = control.kind === "shoulder" || control.kind === "trigger";
    const spot = project(
      view,
      isBehind ? top : [top[0], top[1] + 0.05, top[2] + control.d * 0.62],
    );
    const size = Math.max(12 * unit, Math.min(24 * unit, spot.scale * 0.78));
    const x =
      spot.x +
      (isBehind
        ? Math.sign(control.at[0]) *
          size *
          (control.kind === "trigger" ? 2.6 : 0.6)
        : 0);
    const y = spot.y - (isBehind ? size * 1.5 : 0);
    const mark = marks.get(control.id);
    const isLit = mark !== undefined && mark.strength > 0.5;
    chip(
      ctx,
      control.label,
      x,
      y,
      size,
      isLit ? mark.color : ink.chip,
      isLit ? "#11161a" : ink.text,
    );
  }
};

/** The thumb hides the d-pad, so a small one beside it shows what is pressed right now. */
const drawPad = (
  ctx: Ctx,
  { device, plan, pose, view, marks, unit, ink }: OverlayInput,
): void => {
  const control = plan.mover;
  if (control?.kind !== "dpad" || device.mover !== control.id) return;
  const spot = project(view, [
    control.at[0] + control.w * 1.42,
    control.at[1],
    control.at[2],
  ]);
  const size = Math.max(40 * unit, Math.min(74 * unit, spot.scale * 2.6));
  const arm = size * 0.32;
  const reach = (size - arm) / 2;
  const color = marks.get(control.id)?.color ?? ink.text;
  const pressed = pressedArms(pose.lean);
  const cell = (dx: number, dy: number, fill: string): void => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(
      spot.x + (dx * (arm + reach)) / 2 - (dx ? reach : arm) / 2,
      spot.y - (dy * (arm + reach)) / 2 - (dy ? reach : arm) / 2,
      dx ? reach : arm,
      dy ? reach : arm,
      3,
    );
    ctx.fill();
    ctx.strokeStyle = ink.line;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  };
  cell(0, 0, ink.chip);
  for (const [dx, dy] of ARMS)
    cell(
      dx,
      dy,
      pressed.some(([x, y]) => x === dx && y === dy) ? color : ink.chip,
    );
};

const drawFingerNames = (ctx: Ctx, input: OverlayInput): void => {
  const { pose, view, overlay, shown, busy, unit, colorOf } = input;
  const placed: { x: number; y: number }[] = [];
  for (const finger of busy) {
    if (!isShown(shown, finger)) continue;
    const hand = pose.hands[sideOf(finger)];
    if (!hand) continue;
    const name = nameOf(finger);
    const joints = hand.joints[name];
    const knuckle = joints[1];
    const spot = project(view, [
      knuckle[0],
      knuckle[1] + RIG[name].widths[1] + 0.2,
      knuckle[2],
    ]);
    const { x } = spot;
    let { y } = spot;
    const size = Math.max(12 * unit, Math.min(17 * unit, spot.scale * 0.62));
    // Two fingers behind a pad share one place on the picture.
    while (
      placed.some(
        (item) =>
          Math.abs(item.x - x) < size * 2.4 &&
          Math.abs(item.y - y) < size * 1.4,
      )
    )
      y -= size * 1.5;
    placed.push({ x, y });
    const words = [
      overlay.fingerNumbers ? fingerNumber(finger) : "",
      overlay.fingerNames ? FINGER_SHORT[name] : "",
    ]
      .filter(Boolean)
      .join(" ");
    chip(ctx, words, x, y, size, colorOf(finger), "#11161a");
  }
};

const drawTags = (ctx: Ctx, input: OverlayInput): void => {
  const placed: { x: number; y: number; width: number }[] = [];
  for (const tag of input.tags) {
    const top = topOf(input, tag.control);
    const control = input.device.controls.find(
      (item) => item.id === tag.control,
    );
    if (!top || !control) continue;
    const { x, y, scale } = project(input.view, [
      top[0],
      top[1],
      top[2] + control.d * 0.5,
    ]);
    const size = Math.max(
      15 * input.unit,
      Math.min(24 * input.unit, scale * 0.85),
    );
    ctx.font = `600 ${size}px ${FONT}`;
    const width = ctx.measureText(tag.text).width + size * 0.8;
    let at = y + size * 2.1;
    // Neighbouring keys are narrower than the words, so the next one goes a line lower.
    while (
      placed.some(
        (item) =>
          Math.abs(item.x - x) < (item.width + width) / 2 + 3 &&
          Math.abs(item.y - at) < size * 1.4,
      )
    )
      at += size * 1.55;
    placed.push({ x, y: at, width });
    if (at > y + size * 2.2) {
      ctx.strokeStyle = tag.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y + size * 0.4);
      ctx.lineTo(x, at - size * 0.6);
      ctx.stroke();
    }
    chip(ctx, tag.text, x, at, size, "#11161a", tag.color, tag.color);
  }
};

const drawSkeleton = (ctx: Ctx, { pose, view, shown }: OverlayInput): void => {
  for (const side of HAND_SIDES) {
    const hand = pose.hands[side];
    if (!hand) continue;
    const wrist = project(view, hand.palm.o);
    for (const name of FINGER_NAMES) {
      if (!isShown(shown, fingerId(side, name))) continue;
      const points = hand.joints[name].map((joint) => project(view, joint));
      ctx.strokeStyle = FINGER_COLORS[name];
      ctx.lineWidth = Math.max(2, points[1].scale * 0.13);
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(wrist.x, wrist.y);
      points.forEach((item) => ctx.lineTo(item.x, item.y));
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      for (const item of points) {
        ctx.beginPath();
        ctx.arc(
          item.x,
          item.y,
          Math.max(2.4, item.scale * 0.15),
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
  }
};

let outlineCanvas: HTMLCanvasElement | null = null;
/** A clean line around each hand, made from its bones. */
const drawOutlines = (
  ctx: Ctx,
  { pose, view, shown, ink }: OverlayInput,
): void => {
  outlineCanvas ??= document.createElement("canvas");
  if (
    outlineCanvas.width !== view.width ||
    outlineCanvas.height !== view.height
  )
    Object.assign(outlineCanvas, { width: view.width, height: view.height });
  const layer = outlineCanvas.getContext("2d")!;
  for (const side of HAND_SIDES) {
    const hand = pose.hands[side];
    if (!hand || (shown !== "both" && shown !== side)) continue;
    layer.globalCompositeOperation = "source-over";
    layer.clearRect(0, 0, view.width, view.height);
    layer.lineCap = layer.lineJoin = "round";
    layer.strokeStyle = layer.fillStyle = ink.line;
    for (const grow of [3, 0]) {
      if (grow === 0) layer.globalCompositeOperation = "destination-out";
      paintHandShape(layer, hand, view, grow);
    }
    ctx.drawImage(outlineCanvas, 0, 0);
  }
};

/** Palm and fingers as thick lines. Used for outlines and for the simple view. */
export const paintHandShape = (
  ctx: Ctx,
  hand: NonNullable<LabPose["hands"]["left"]>,
  view: Projector,
  grow: number,
  only?: (typeof FINGER_NAMES)[number],
): void => {
  const wrist = project(view, hand.palm.o);
  if (!only) {
    const bases = FINGER_NAMES.filter((name) => name !== "thumb").map((name) =>
      project(view, hand.joints[name][0]),
    );
    ctx.lineWidth = wrist.scale * 1.9 * hand.size + grow * 2;
    ctx.beginPath();
    for (const base of bases) {
      ctx.moveTo(wrist.x, wrist.y);
      ctx.lineTo(base.x, base.y);
    }
    bases.forEach((base, index) =>
      index ? ctx.lineTo(base.x, base.y) : ctx.moveTo(base.x, base.y),
    );
    ctx.stroke();
  }
  for (const name of only ? [only] : FINGER_NAMES) {
    const points = hand.joints[name].map((joint) => project(view, joint));
    points.slice(1).forEach((point, index) => {
      ctx.lineWidth =
        RIG[name].widths[index] * 1.75 * hand.size * point.scale + grow * 2;
      ctx.beginPath();
      ctx.moveTo(points[index].x, points[index].y);
      ctx.lineTo(point.x, point.y);
      ctx.stroke();
    });
  }
};

/** A ring on every point where a finger touches a control. */
const drawContacts = (
  ctx: Ctx,
  { pose, view, shown, colorOf }: OverlayInput,
): void => {
  for (const finger of FINGERS) {
    const item = pose.fingers[finger];
    if (
      !item?.control ||
      !isShown(shown === "none" ? "both" : shown, finger) ||
      ((pose.depth[item.control] ?? 0) < 0.35 &&
        item.act !== "press" &&
        item.act !== "hold")
    )
      continue;
    const { x, y, scale } = project(view, item.tip);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, scale * item.radius * 0.75, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = colorOf(finger);
    ctx.beginPath();
    ctx.arc(x, y, scale * item.radius * 0.34, 0, Math.PI * 2);
    ctx.fill();
  }
};

const drawTrails = (
  ctx: Ctx,
  { trails, view, shown, busy, colorOf }: OverlayInput,
): void => {
  for (const [finger, points] of trails) {
    if (!busy.has(finger) || !isShown(shown, finger) || points.length < 2)
      continue;
    ctx.strokeStyle = colorOf(finger);
    const places = points.map((point) => project(view, point));
    for (let i = 1; i < places.length; i++) {
      ctx.globalAlpha = (i / places.length) ** 1.5;
      ctx.lineWidth = 1.5 + 4 * (i / places.length);
      ctx.beginPath();
      ctx.moveTo(places[i - 1].x, places[i - 1].y);
      ctx.lineTo(places[i].x, places[i].y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
};

const UPCOMING_FRAMES = 12;
/** A closing ring on the control that is pressed next. */
const drawUpcoming = (
  ctx: Ctx,
  { plan, view, frame, device, colorOf, nextColor }: OverlayInput,
): void => {
  for (const finger of FINGERS) {
    const press = plan.nextPress(finger, frame);
    if (!press || press.start - frame > UPCOMING_FRAMES) continue;
    const control = device.controls.find((item) => item.id === press.control);
    if (!control) continue;
    const near = 1 - (press.start - frame) / UPCOMING_FRAMES;
    const { x, y, scale } = project(view, control.at);
    ctx.strokeStyle = nextColor ?? colorOf(finger);
    ctx.globalAlpha = 0.25 + 0.75 * near;
    ctx.lineWidth = 2 + near * 2;
    ctx.beginPath();
    ctx.arc(
      x,
      y,
      scale * control.w * (0.62 + (1 - near) * 0.75),
      0,
      Math.PI * 2,
    );
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
};

const drawHomes = (
  ctx: Ctx,
  { plan, view, shown, colorOf }: OverlayInput,
): void => {
  for (const finger of FINGERS) {
    const home = plan.homes[finger];
    if (!home?.control || !isShown(shown === "none" ? "both" : shown, finger))
      continue;
    const { x, y, scale } = project(view, home.tip);
    ctx.strokeStyle = colorOf(finger);
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, scale * 0.85, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
};
