import { ANKLE, AT, LEG_LENGTH, type Pose } from "./skeleton";

const RAD = Math.PI / 180;
const BALL_AHEAD = 0.149;
const BALL_BELOW = 0.044;
/** Closer to the floor than this, a foot stands on it. */
const CONTACT = 0.028;
/** A standing foot may be left behind this far before it has to follow with a step. */
const MOST = 0.25;
/** Beyond this it follows even while the other foot is in the air. */
const URGENT = 0.4;
/** What is left between foot and stance after a movement is closed with a small step. */
const UNTIDY = 0.06;
const STEP_FRAMES = 6;
const STEP_LIFT = 0.06;
/** An air foot swings to where the pose wants it. */
const AIR_LEFT = 0.7;

/** Height of the ball of the foot over the floor. */
const clearance = (pose: Pose, leg: number): number => {
  if (pose[leg + 6] >= 0.5) return 1;
  const down = Math.max(0, pose[leg + 4]) * RAD;
  return (
    pose[leg + 1] -
    (ANKLE -
      BALL_BELOW +
      BALL_AHEAD * Math.sin(down) +
      BALL_BELOW * Math.cos(down))
  );
};

/**
 * Keeps standing feet where they are while the body moves on, and lifts them when they have to follow.
 * It only moves the ankles of the drawn pose. Where the fighter is, and what the action does, stays with the simulation.
 */
export class FootPlant {
  /** Metres between the shown foot and the pose, along the stage. */
  private readonly offset = [0, 0];
  private readonly swing = [0, 0];
  private readonly from = [0, 0];
  /** Place of each foot on the stage while it stands. */
  private readonly held: [number | null, number | null] = [null, null];

  /** `x` is where the fighter is, `moved` how far it came in this frame. */
  apply(pose: Pose, x: number, moved: number): Pose {
    const next = pose.slice();
    if (Math.abs(moved) > 0.5) {
      this.held[0] = this.held[1] = null;
      this.offset[0] = this.offset[1] = this.swing[0] = this.swing[1] = 0;
    }
    [AT.legL, AT.legR].forEach((leg, foot) => {
      const other = 1 - foot;
      const wanted = x + pose[leg];
      if (this.swing[foot] > 0) {
        this.swing[foot]--;
        const t = 1 - this.swing[foot] / STEP_FRAMES;
        this.offset[foot] = this.from[foot] * (1 - t * t * (3 - 2 * t));
        next[leg + 1] += Math.sin(Math.PI * t) * STEP_LIFT;
        next[leg + 4] *= 1 - 0.5 * Math.sin(Math.PI * t);
        this.held[foot] = null;
      } else if (clearance(pose, leg) < CONTACT) {
        this.held[foot] ??= wanted + this.offset[foot];
        const gap = this.held[foot]! - wanted;
        this.offset[foot] = gap;
        const isOtherDown =
          this.swing[other] === 0 && this.held[other] !== null;
        const mustFollow =
          Math.abs(gap) > MOST && (isOtherDown || Math.abs(gap) > URGENT);
        const canTidy =
          Math.abs(gap) > UNTIDY && Math.abs(moved) < 0.002 && isOtherDown;
        if (mustFollow || canTidy) {
          this.from[foot] = gap;
          this.swing[foot] = STEP_FRAMES;
        }
      } else {
        this.held[foot] = null;
        // The further it has to come, the higher it is carried, so it never brushes over the floor.
        next[leg + 1] += Math.min(STEP_LIFT, Math.abs(this.offset[foot]) * 0.4);
        this.offset[foot] *= AIR_LEFT;
      }
      // A leg is never pulled longer than it is.
      const drop = pose[AT.hips + 1] - next[leg + 1];
      const reach = Math.sqrt(
        Math.max(0.01, (LEG_LENGTH * 0.995) ** 2 - drop * drop),
      );
      const at = pose[leg] + this.offset[foot] - pose[AT.hips];
      const allowed = Math.max(reach, Math.abs(pose[leg] - pose[AT.hips]));
      if (Math.abs(at) > allowed) {
        this.offset[foot] += Math.sign(at) * allowed - at;
        // At the end of its reach the foot comes off the floor instead of being dragged along.
        if (this.held[foot] !== null) {
          this.held[foot] = null;
          this.from[foot] = this.offset[foot];
          this.swing[foot] = STEP_FRAMES;
        }
      }
      next[leg] = pose[leg] + this.offset[foot];
    });
    return next;
  }
}
