/** Fills triangles in plain JavaScript, for browsers that have no graphics card to offer. */
export class Raster {
  width = 0;
  height = 0;
  /** One over the distance of every pixel, so a larger number is nearer. Nothing is 0. */
  near = new Float32Array(0);
  pixels = new Uint8ClampedArray(0);
  /** The same pixels, four bytes at once. */
  words = new Uint32Array(0);

  /** Returns true when the size changed. The picture is empty then. */
  resize(width: number, height: number): boolean {
    if (width === this.width && height === this.height) return false;
    this.width = width;
    this.height = height;
    this.near = new Float32Array(width * height);
    this.pixels = new Uint8ClampedArray(width * height * 4);
    this.words = new Uint32Array(this.pixels.buffer);
    return true;
  }
}

/** Points on the picture: place, one over the distance, and four numbers from 0 to 255 that are blended over the triangle. */
export class Corners {
  count = 0;
  x = new Float32Array(0);
  y = new Float32Array(0);
  near = new Float32Array(0);
  color = new Float32Array(0);

  resize(count: number): this {
    this.count = count;
    if (this.x.length >= count) return this;
    this.x = new Float32Array(count);
    this.y = new Float32Array(count);
    this.near = new Float32Array(count);
    this.color = new Float32Array(count * 4);
    return this;
  }
}

/**
 * Draws one triangle wherever it is nearer than what is there. Triangles that look away are left out, unless `isTwoSided`.
 * Below an opacity of 1 it is blended in and does not hide what comes after it.
 */
export const fillTriangle = (
  into: Raster,
  { x, y, near, color }: Corners,
  a: number,
  b: number,
  c: number,
  opacity = 1,
  isTwoSided = false,
): void => {
  const { width, height } = into;
  const ax = x[a];
  const ay = y[a];
  const bx = x[b];
  const by = y[b];
  const cx = x[c];
  const cy = y[c];
  const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
  if (isTwoSided ? area === 0 : area >= 0) return;
  // Behind the camera.
  if (near[a] <= 0 || near[b] <= 0 || near[c] <= 0) return;
  const top = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5));
  const bottom = Math.min(height - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
  if (top > bottom || Math.max(ax, bx, cx) < 0 || Math.min(ax, bx, cx) > width)
    return;
  const share = 1 / area;
  // How much of each corner a place on the picture has: k * x + m * y + n.
  const ka = (by - cy) * share;
  const ma = (cx - bx) * share;
  const na = (bx * cy - cx * by) * share;
  const kb = (cy - ay) * share;
  const mb = (ax - cx) * share;
  const nb = (cx * ay - ax * cy) * share;
  const kc = (ay - by) * share;
  const mc = (bx - ax) * share;
  const nc = (ax * by - bx * ay) * share;
  const stepNear = near[a] * ka + near[b] * kb + near[c] * kc;
  const a4 = a * 4;
  const b4 = b * 4;
  const c4 = c * 4;
  const stepR = color[a4] * ka + color[b4] * kb + color[c4] * kc;
  const stepG = color[a4 + 1] * ka + color[b4 + 1] * kb + color[c4 + 1] * kc;
  const stepB = color[a4 + 2] * ka + color[b4 + 2] * kb + color[c4 + 2] * kc;
  const stepA = color[a4 + 3] * ka + color[b4 + 3] * kb + color[c4 + 3] * kc;
  const { near: depths, words, pixels } = into;
  for (let row = top; row <= bottom; row++) {
    const at = row + 0.5;
    const ra = ma * at + na;
    const rb = mb * at + nb;
    const rc = mc * at + nc;
    let from = 0;
    let to = width;
    if (ka > 0) from = Math.max(from, -ra / ka);
    else if (ka < 0) to = Math.min(to, -ra / ka);
    else if (ra < 0) continue;
    if (kb > 0) from = Math.max(from, -rb / kb);
    else if (kb < 0) to = Math.min(to, -rb / kb);
    else if (rb < 0) continue;
    if (kc > 0) from = Math.max(from, -rc / kc);
    else if (kc < 0) to = Math.min(to, -rc / kc);
    else if (rc < 0) continue;
    const first = Math.ceil(from - 0.5);
    const last = Math.min(width - 1, Math.floor(to - 0.5));
    if (first > last) continue;
    const start = first + 0.5;
    const sa = ka * start + ra;
    const sb = kb * start + rb;
    const sc = kc * start + rc;
    let depth = near[a] * sa + near[b] * sb + near[c] * sc;
    let red = color[a4] * sa + color[b4] * sb + color[c4] * sc;
    let green = color[a4 + 1] * sa + color[b4 + 1] * sb + color[c4 + 1] * sc;
    let blue = color[a4 + 2] * sa + color[b4 + 2] * sb + color[c4 + 2] * sc;
    let alpha = color[a4 + 3] * sa + color[b4 + 3] * sb + color[c4 + 3] * sc;
    const end = row * width + last;
    for (let pixel = row * width + first; pixel <= end; pixel++) {
      if (depth > depths[pixel]) {
        if (opacity === 1) {
          depths[pixel] = depth;
          words[pixel] = (alpha << 24) | (blue << 16) | (green << 8) | red;
        } else {
          const place = pixel * 4;
          pixels[place] += (red - pixels[place]) * opacity;
          pixels[place + 1] += (green - pixels[place + 1]) * opacity;
          pixels[place + 2] += (blue - pixels[place + 2]) * opacity;
        }
      }
      depth += stepNear;
      red += stepR;
      green += stepG;
      blue += stepB;
      alpha += stepA;
    }
  }
};

/** A picture in ever smaller copies, so a small sign does not flicker. Colours are already multiplied by their alpha. */
export class SoftTexture {
  private readonly levels: {
    width: number;
    height: number;
    data: Float32Array;
  }[] = [];

  constructor(source: HTMLCanvasElement) {
    const { width, height } = source;
    const { data } = source.getContext("2d")!.getImageData(0, 0, width, height);
    const first = new Float32Array(data.length);
    for (let index = 0; index < data.length; index += 4) {
      const alpha = data[index + 3] / 255;
      for (let k = 0; k < 3; k++) first[index + k] = data[index + k] * alpha;
      first[index + 3] = alpha;
    }
    this.levels.push({ width, height, data: first });
    while (this.levels.length < 6) {
      const big = this.levels[this.levels.length - 1];
      if (big.width < 4 || big.height < 4) break;
      const [w, h] = [big.width >> 1, big.height >> 1];
      const small = new Float32Array(w * h * 4);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++)
          for (let k = 0; k < 4; k++) {
            const at = (y * 2 * big.width + x * 2) * 4 + k;
            small[(y * w + x) * 4 + k] =
              (big.data[at] +
                big.data[at + 4] +
                big.data[at + big.width * 4] +
                big.data[at + big.width * 4 + 4]) /
              4;
          }
      this.levels.push({ width: w, height: h, data: small });
    }
  }

  /** The copy whose pixels are about as large as those of the picture. */
  levelFor(texelsPerPixel: number): {
    width: number;
    height: number;
    data: Float32Array;
  } {
    return this.levels[
      Math.max(
        0,
        Math.min(
          this.levels.length - 1,
          Math.round(Math.log2(Math.max(1, texelsPerPixel))),
        ),
      )
    ];
  }

  get size(): [width: number, height: number] {
    return [this.levels[0].width, this.levels[0].height];
  }
}

/** Lays one triangle of a see-through picture over what is there, but not where `cover` is nearer. `uv` counts from the bottom left. */
export const fillPicture = (
  into: Raster,
  { x, y, near }: Corners,
  uv: ArrayLike<number>,
  a: number,
  b: number,
  c: number,
  texture: SoftTexture,
  tint: readonly [number, number, number],
  opacity: number,
  cover: Float32Array | null,
): void => {
  const { width, height, near: depths, pixels } = into;
  const [ax, ay, bx, by, cx, cy] = [x[a], y[a], x[b], y[b], x[c], y[c]];
  const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
  if (area >= 0 || near[a] <= 0 || near[b] <= 0 || near[c] <= 0) return;
  const [fullWidth, fullHeight] = texture.size;
  const texels =
    Math.abs(
      (uv[b * 2] - uv[a * 2]) * (uv[c * 2 + 1] - uv[a * 2 + 1]) -
        (uv[c * 2] - uv[a * 2]) * (uv[b * 2 + 1] - uv[a * 2 + 1]),
    ) *
    fullWidth *
    fullHeight;
  const level = texture.levelFor(Math.sqrt(texels / Math.abs(area)));
  const share = 1 / area;
  const left = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5));
  const right = Math.min(width - 1, Math.floor(Math.max(ax, bx, cx) - 0.5));
  const top = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5));
  const bottom = Math.min(height - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
  for (let row = top; row <= bottom; row++)
    for (let column = left; column <= right; column++) {
      const [px, py] = [column + 0.5, row + 0.5];
      const sa = ((bx - px) * (cy - py) - (cx - px) * (by - py)) * share;
      const sb = ((cx - px) * (ay - py) - (ax - px) * (cy - py)) * share;
      const sc = 1 - sa - sb;
      if (sa < 0 || sb < 0 || sc < 0) continue;
      const pixel = row * width + column;
      const depth = near[a] * sa + near[b] * sb + near[c] * sc;
      // A little closer than it is, because it lies on what it belongs to.
      if (depth * 1.004 < depths[pixel] || (cover && depth < cover[pixel]))
        continue;
      const u =
        (uv[a * 2] * sa + uv[b * 2] * sb + uv[c * 2] * sc) * level.width - 0.5;
      const v =
        (1 - (uv[a * 2 + 1] * sa + uv[b * 2 + 1] * sb + uv[c * 2 + 1] * sc)) *
          level.height -
        0.5;
      const [u0, v0] = [
        Math.max(0, Math.min(level.width - 2, Math.floor(u))),
        Math.max(0, Math.min(level.height - 2, Math.floor(v))),
      ];
      const [fu, fv] = [
        Math.max(0, Math.min(1, u - u0)),
        Math.max(0, Math.min(1, v - v0)),
      ];
      const at = (v0 * level.width + u0) * 4;
      const below = at + level.width * 4;
      const { data } = level;
      const sample = (k: number): number =>
        (data[at + k] * (1 - fu) + data[at + 4 + k] * fu) * (1 - fv) +
        (data[below + k] * (1 - fu) + data[below + 4 + k] * fu) * fv;
      const alpha = sample(3) * opacity;
      if (alpha < 0.004) continue;
      const place = pixel * 4;
      for (let k = 0; k < 3; k++)
        pixels[place + k] =
          pixels[place + k] * (1 - alpha) + sample(k) * tint[k] * opacity;
    }
};

/** Blurs a picture of shares from 0 to 1, first along the rows and then along the columns. */
export const blur = (
  data: Float32Array,
  scratch: Float32Array,
  size: number,
  radius: number,
): void => {
  const pass = (
    from: Float32Array,
    to: Float32Array,
    step: number,
    line: number,
  ): void => {
    for (let row = 0; row < size; row++) {
      let sum = 0;
      const start = row * line;
      for (let index = 0; index < radius; index++)
        sum += from[start + index * step];
      for (let index = 0; index < size; index++) {
        if (index + radius < size) sum += from[start + (index + radius) * step];
        if (index - radius - 1 >= 0)
          sum -= from[start + (index - radius - 1) * step];
        to[start + index * step] = sum < 1e-4 ? 0 : sum / (radius * 2 + 1);
      }
    }
  };
  pass(data, scratch, 1, size);
  pass(scratch, data, size, 1);
};
