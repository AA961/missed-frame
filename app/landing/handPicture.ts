import { ATTACK_ACTIONS } from "@/engine/input/bindings";
import type { LabSetup } from "@/controllers/setup";
import { controlOfInput, type Execution } from "@/engine/execution/execution";
import { frameAt, type Lit } from "@/engine/execution/stageFrame";
import { HandPlan } from "@/engine/hands/motionPlan";
import { CameraRig, glide, presetOrbit } from "@/render/lab/cameras";
import type { Orbit } from "@/render/lab/orbit";
import { StagePainter, type StageLook } from "@/render/lab/stagePainter";
import { defaultLab } from "@/types/lab";

export interface HandTake {
  setup: LabSetup;
  execution: Execution;
}

const MINT = "#63f1cf";
const AMBER = "#ffc25f";
/** A little further away than in the Controller Lab, so the whole controller fits. */
const STEP_BACK = 1.24;
/** Centimetres towards the far edge of the controller, because the arms need less room than its back. */
const LOOK_UP = 1.4;
const GLIDE = 0.5;

/**
 * The hands of the Controller Lab on the start page. It brings the solver for the fingers and the painter along,
 * so the page only fetches it when a visitor comes near.
 */
export class HandPicture {
  private readonly painter: StagePainter;
  private readonly rig = new CameraRig();
  private take: HandTake | null = null;
  private plan: HandPlan | null = null;
  private shown: Orbit | null = null;

  constructor(canvas: HTMLCanvasElement, look: StageLook) {
    this.painter = new StagePainter(canvas, look);
  }

  /** The 3D part is still on its way. */
  get isWaiting(): boolean {
    return !this.painter.is3d && this.painter.problem === "none";
  }

  /** Returns true when the picture has to be drawn again. */
  setLook(look: StageLook): boolean {
    return this.painter.setLook(look);
  }

  turn(right: number, down: number): void {
    this.rig.rotate(right, down);
  }

  /** Returns true when a part was still missing and the picture has to be drawn once more. */
  draw({
    take,
    t,
    view,
    size: [width, height],
    elapsed,
  }: {
    take: HandTake;
    t: number;
    view: string;
    size: readonly [number, number];
    elapsed: number;
  }): boolean {
    if (take !== this.take || !this.plan) {
      const { setup, execution } = take;
      this.take = take;
      this.plan = new HandPlan({
        device: setup.device,
        execution,
        controls: setup.controls,
        fingers: setup.fingers,
        grip: setup.grip,
        handSize: 1,
        lever: defaultLab().lever,
      });
      this.shown = null;
    }
    const frame = frameAt({ ...take, plan: this.plan }, t, {
      paint: (lit) => paint(take.setup, lit),
    });
    const preset = presetOrbit(view, {
      device: frame.device,
      execution: take.execution,
      pose: frame.pose,
      frame: frame.t,
      used: frame.used,
      aspect: width / height,
    });
    const wanted = this.rig.apply({
      ...preset,
      target: [preset.target[0], preset.target[1], preset.target[2] - LOOK_UP],
      distance: preset.distance * STEP_BACK,
    });
    this.shown =
      this.shown && elapsed
        ? glide(this.shown, wanted, elapsed, GLIDE)
        : wanted;
    this.painter.resize(width, height, devicePixelRatio);
    this.painter.draw(frame, [this.shown]);
    return this.painter.isStale;
  }

  dispose(): void {
    this.painter.dispose();
  }
}

/** Directions in mint and strikes in amber, on the button and on the finger that does it. */
const paint = (setup: LabSetup, { marks, lights }: Lit): void => {
  const strikes = new Set(
    ATTACK_ACTIONS.map((input) => controlOfInput(setup, input)),
  );
  for (const [control, mark] of marks) {
    const next = { ...mark, color: strikes.has(control) ? AMBER : MINT };
    marks.set(control, next);
    const finger = setup.fingers[control];
    if (finger) lights.set(finger, next);
  }
};
