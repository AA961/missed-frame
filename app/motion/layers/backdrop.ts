import { STAGE_ART } from "@/render/stages";
import type { Rect, Stage } from "../engine/scene";
import { C } from "../data/colours";
import { mixHex } from "../kit/draw";
import { lensOf, type StageCamera } from "./camera";

/** Metres between the line where the fighters stand and the far edge of the floor, on the picture. */
const FLOOR_BEHIND = 0.3;
/** Metres of scenery above the floor. Anything higher is the plain colour of the page, with room for words. */
const TALLEST = 3;

export interface BackdropLook {
  /** 0 is the sunset of the website. Higher is quieter, for a moment that went wrong. */
  dim?: number;
}

/** The website's own dojo at sunset, through the camera of the fighters. */
const paintBackdrop = (
  { c }: Stage,
  rect: Rect,
  camera: StageCamera,
  { dim = 0 }: BackdropLook = {},
): void => {
  const { scale, groundY } = lensOf(camera, rect);
  const horizon = groundY - FLOOR_BEHIND * scale;
  const art = STAGE_ART.dojo;
  const { w, h } = rect;
  c.save();
  c.beginPath();
  c.rect(rect.x, rect.y, w, h);
  c.clip();
  c.translate(rect.x, rect.y);
  c.fillStyle = C.page;
  c.fillRect(0, 0, w, h);
  const top = Math.max(0, horizon - TALLEST * scale);
  const tall = horizon - top;
  if (tall > 0) {
    c.save();
    c.beginPath();
    c.rect(0, top, w, tall);
    c.clip();
    c.translate(0, top);
    art.paint({
      c,
      width: w,
      height: tall * 1.16,
      horizon: tall,
      scale,
      camera: camera.x,
      isDetailed: true,
      repeat: (parallax, every, draw) => {
        const offset = camera.x * scale * parallax - w / 2;
        const pitch = every * scale;
        for (
          let index = Math.floor(offset / pitch) - 1;
          index * pitch - offset < w + pitch;
          index++
        )
          draw(index * pitch - offset, index);
      },
    });
    c.restore();
  }
  const floor = c.createLinearGradient(0, horizon, 0, Math.max(h, horizon + 1));
  floor.addColorStop(0, art.floor[0]);
  floor.addColorStop(1, art.floor[1]);
  c.fillStyle = floor;
  c.fillRect(0, horizon, w, h);
  c.fillStyle = art.edge;
  c.fillRect(0, horizon, w, Math.max(2, scale * 0.006));
  c.beginPath();
  c.rect(0, horizon, w, h);
  c.clip();
  c.strokeStyle = art.line;
  c.lineWidth = Math.max(1.5, scale * 0.006);
  c.beginPath();
  const reach = Math.ceil(w / scale / 1.2) + 2;
  for (
    let metre = Math.floor(camera.x) - reach;
    metre <= camera.x + reach;
    metre++
  ) {
    const away = (metre - camera.x) * scale;
    c.moveTo(w / 2 + away * 0.8, horizon);
    c.lineTo(w / 2 + away * 1.25, horizon + scale * 0.95);
    c.lineTo(w / 2 + away * 2.2, horizon + scale * 2.95);
  }
  for (const down of [0.11, 0.33, 0.7, 1.3, 2.2]) {
    c.moveTo(0, horizon + down * scale);
    c.lineTo(w, horizon + down * scale);
  }
  c.stroke();
  c.restore();
  if (!dim) return;
  c.save();
  c.globalCompositeOperation = "multiply";
  c.fillStyle = mixHex("#ffffff", "#7a4657", dim);
  c.fillRect(rect.x, rect.y, w, h);
  c.restore();
};

/** The stage behind a fighter. A stage that fades in is painted whole first, because its layers each need full strength. */
export const drawBackdrop = (
  stage: Stage,
  rect: Rect,
  camera: StageCamera,
  look?: BackdropLook,
): void => {
  const { c, film } = stage;
  if (c.globalAlpha >= 1) return paintBackdrop(stage, rect, camera, look);
  if (c.globalAlpha <= 0) return;
  const [w, h] = [
    Math.ceil(rect.w * film.scale),
    Math.ceil(rect.h * film.scale),
  ];
  const whole = film.scratch("fading backdrop", w, h);
  whole.setTransform(film.scale, 0, 0, film.scale, 0, 0);
  whole.globalAlpha = 1;
  paintBackdrop({ ...stage, c: whole }, { ...rect, x: 0, y: 0 }, camera, look);
  c.drawImage(
    whole.canvas,
    0,
    0,
    rect.w * film.scale,
    rect.h * film.scale,
    rect.x,
    rect.y,
    rect.w,
    rect.h,
  );
};
