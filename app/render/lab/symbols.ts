type Draw = (ctx: CanvasRenderingContext2D, size: number) => void;
const outline =
  (
    path: (ctx: CanvasRenderingContext2D, r: number) => void,
    color: string,
  ): Draw =>
  (ctx, size) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = size * 0.085;
    ctx.lineJoin = "round";
    ctx.beginPath();
    path(ctx, size * 0.27);
    ctx.stroke();
  };
/** Plain shapes for the four symbols, drawn here so no font or logo is needed. */
export const SYMBOLS: Record<string, Draw> = {
  "□": outline(
    (ctx, r) => ctx.rect(-r * 0.9, -r * 0.9, r * 1.8, r * 1.8),
    "#e58bc0",
  ),
  "△": outline((ctx, r) => {
    ctx.moveTo(0, -r);
    ctx.lineTo(r, r * 0.75);
    ctx.lineTo(-r, r * 0.75);
    ctx.closePath();
  }, "#58c9a8"),
  "✕": outline((ctx, r) => {
    ctx.moveTo(-r * 0.85, -r * 0.85);
    ctx.lineTo(r * 0.85, r * 0.85);
    ctx.moveTo(r * 0.85, -r * 0.85);
    ctx.lineTo(-r * 0.85, r * 0.85);
  }, "#8fb0ef"),
  "○": outline((ctx, r) => ctx.arc(0, 0, r, 0, Math.PI * 2), "#ef7d7d"),
};
