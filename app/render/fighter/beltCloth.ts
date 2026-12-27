import { Matrix4, Quaternion, Vector3 } from "three";
import meta from "@/assets/fighter/fighter.json";
import { BONE_NAMES, type Body } from "@/engine/simulation/skeleton";
import type { FighterModel } from "./fighterModel";

const rest = meta.joints as unknown as Record<string, [number, number, number]>;
const PARTS = 4;
const rootIndex = BONE_NAMES.indexOf("root");
const DOWN = new Vector3(0, -1, 0);
const STEP_MS = 8;
/** Longest way a point flies in one step. Late pictures would otherwise whip the belt around. */
const MAX_FLIGHT = 0.02;

interface Tail {
  bones: number[];
  /** Points in stage metres. The first one is fixed to the knot. */
  points: Vector3[];
  before: Vector3[];
  step: number;
}

/** The two belt ends and the hems of the trousers: they lag behind the movement and settle again. */
export class BeltCloth {
  private readonly tails: Tail[] = [1, 2].map((tail) => ({
    bones: Array.from({ length: PARTS }, (_, part) =>
      BONE_NAMES.indexOf(`tail${tail}${part + 1}`),
    ),
    points: Array.from({ length: PARTS + 1 }, () => new Vector3()),
    before: Array.from({ length: PARTS + 1 }, () => new Vector3()),
    step: rest[`tail${tail}1`][1] - rest[`tail${tail}2`][1],
  }));
  private readonly shins = [new Vector3(), new Vector3()];
  private readonly lag = [new Vector3(), new Vector3()];
  private last = 0;
  private isNew = true;

  /** The moment it shows. */
  get time(): number {
    return this.last;
  }
  /** Hangs still again on the next picture. */
  reset(): void {
    this.isNew = true;
    for (const lag of this.lag) lag.set(0, 0, 0);
  }

  hang(
    model: FighterModel,
    body: Body,
    x: number,
    face: 1 | -1,
    now: number,
  ): void {
    const elapsed = this.isNew
      ? STEP_MS
      : Math.min(120, Math.max(0, now - this.last));
    this.last = now;
    const place = new Matrix4()
      .makeRotationY(face === 1 ? 0 : Math.PI)
      .setPosition(x, 0, 0);
    const back = place.clone().invert();
    const root = body[rootIndex];
    const rootTurn = new Quaternion(...root.turn);
    const onRoot = (name: string): Vector3 =>
      new Vector3(
        rest[name][0] - rest.root[0],
        rest[name][1] - rest.root[1],
        rest[name][2] - rest.root[2],
      )
        .applyQuaternion(rootTurn)
        .add(new Vector3(...root.at));
    // Away from the belly, so the cloth never falls into the legs.
    const outward = new Vector3(1, 0, 0).applyQuaternion(rootTurn);
    this.tails.forEach((tail, tailIndex) => {
      const knot = onRoot(`tail${tailIndex + 1}1`).applyMatrix4(place);
      const out = outward.clone().transformDirection(place);
      const isJump = this.isNew || knot.distanceTo(tail.points[0]) > 0.6;
      if (isJump)
        tail.points.forEach((point, index) =>
          tail.before[index].copy(
            point
              .copy(knot)
              .addScaledVector(DOWN, tail.step * index)
              .addScaledVector(out, 0.012 * index),
          ),
        );
      const from = tail.points[0].clone();
      // The same moment drawn again is the same picture.
      const steps = elapsed ? Math.max(1, Math.round(elapsed / STEP_MS)) : 0;
      for (let round = 0; round < steps && !isJump; round++) {
        const held = from.clone().lerp(knot, (round + 1) / steps);
        tail.points[0].copy(held);
        for (let index = 1; index <= PARTS; index++) {
          const point = tail.points[index];
          const speed = point
            .clone()
            .sub(tail.before[index])
            .multiplyScalar(0.955)
            .clampLength(0, MAX_FLIGHT);
          tail.before[index].copy(point);
          point.add(speed);
          point.y -= 9.8 * (STEP_MS / 1000) ** 2;
        }
        for (let pass = 0; pass < 3; pass++) {
          for (let index = 1; index <= PARTS; index++) {
            const [a, b] = [tail.points[index - 1], tail.points[index]];
            const line = b.clone().sub(a);
            const size = line.length() || 1;
            const pull = line.multiplyScalar((size - tail.step) / size);
            if (index === 1) b.sub(pull);
            else {
              b.addScaledVector(pull, -0.5);
              a.addScaledVector(pull, 0.5);
            }
          }
          tail.points[0].copy(held);
          for (let index = 1; index <= PARTS; index++) {
            const inside = tail.points[index].clone().sub(held).dot(out);
            const wanted = 0.02 + 0.012 * index;
            if (inside < wanted)
              tail.points[index].addScaledVector(out, wanted - inside);
          }
        }
      }
      const own = tail.points.map((point) => point.clone().applyMatrix4(back));
      const side = new Vector3(0, 0, 1).applyQuaternion(rootTurn);
      tail.bones.forEach((bone, index) => {
        const up = own[index]
          .clone()
          .sub(own[index + 1])
          .normalize();
        const front = side
          .clone()
          .addScaledVector(up, -side.dot(up))
          .normalize();
        const turn = new Matrix4().makeBasis(
          new Vector3().crossVectors(up, front),
          up,
          front,
        );
        model.setBone(
          bone,
          own[index],
          new Quaternion().setFromRotationMatrix(turn),
        );
      });
    });
    (["shin2L", "shin2R"] as const).forEach((name, index) => {
      const at = new Vector3(...body[BONE_NAMES.indexOf(name)].at).applyMatrix4(
        place,
      );
      const moved = at.clone().sub(this.shins[index]);
      if (this.isNew || moved.length() > 0.5) moved.set(0, 0, 0);
      this.shins[index].copy(at);
      const lag = this.lag[index];
      lag
        .sub(moved.multiplyScalar(0.9))
        .multiplyScalar(Math.exp(-elapsed / 70));
      if (lag.length() > 0.055) lag.setLength(0.055);
      model.setCloth(
        index,
        lag.clone().transformDirection(back).multiplyScalar(lag.length()),
      );
    });
    this.isNew = false;
  }
}
