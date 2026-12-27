export const STAGES = [
  "execution",
  "grid",
  "studio",
  "dojo",
  "chamber",
  "rooftop",
  "snow",
  "industrial",
] as const;
export type StageId = (typeof STAGES)[number];

export const STAGE_NAMES: Record<StageId, string> = {
  execution: "Execution Dojo",
  studio: "Neutral studio",
  dojo: "Dojo at sunset",
  chamber: "Training chamber",
  rooftop: "Rainy rooftop",
  snow: "Mountain courtyard",
  industrial: "Night yard",
  grid: "Training grid",
};

/** What a stage painter gets: sizes in pixels, and a helper that repeats scenery with parallax. */
export interface StageView {
  c: CanvasRenderingContext2D;
  width: number;
  height: number;
  horizon: number;
  scale: number;
  camera: number;
  isDetailed: boolean;
  repeat: (
    parallax: number,
    everyMetres: number,
    draw: (x: number, index: number) => void,
  ) => void;
}

export interface Stage {
  floor: [string, string];
  line: string;
  label: string;
  edge: string;
  wall: [body: string, side: string, light: string];
  weather: "petals" | "snow" | "rain" | "sparks" | null;
  /** Clear flat colours: no haze, no dark corners and nothing out of focus. */
  isFlat?: boolean;
  dust: string;
  paint: (view: StageView) => void;
}

type C = CanvasRenderingContext2D;

const gradient = (
  c: C,
  y0: number,
  y1: number,
  ...stops: string[]
): CanvasGradient => {
  const fill = c.createLinearGradient(0, y0, 0, y1);
  stops.forEach((colour, index) =>
    fill.addColorStop(index / (stops.length - 1), colour),
  );
  return fill;
};
/** Repeatable pseudo-random number, so scenery looks the same every frame. */
const hash = (value: number): number => {
  const raised = Math.sin(value * 127.1 + 11.7) * 43758.5453;
  return raised - Math.floor(raised);
};
const disc = (c: C, x: number, y: number, radius: number): void => {
  c.beginPath();
  c.arc(x, y, radius, 0, Math.PI * 2);
  c.fill();
};
const glow = (
  c: C,
  x: number,
  y: number,
  radius: number,
  colour: string,
  strength: number,
): void => {
  const fill = c.createRadialGradient(x, y, 0, x, y, radius);
  fill.addColorStop(0, colour);
  fill.addColorStop(1, "transparent");
  c.globalAlpha = strength;
  c.fillStyle = fill;
  c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  c.globalAlpha = 1;
};
const ridge = (
  view: StageView,
  colour: string,
  parallax: number,
  base: number,
  amplitude: number,
  frequency: number,
): void => {
  const { c, width, height, horizon, camera, scale } = view;
  c.fillStyle = colour;
  c.beginPath();
  c.moveTo(0, horizon);
  for (let x = 0; x <= width + 12; x += 12) {
    const at = (x + camera * scale * parallax) / height;
    c.lineTo(
      x,
      horizon -
        height *
          (base +
            amplitude * Math.sin(at * frequency) +
            amplitude * 0.55 * Math.sin(at * frequency * 2.3 + 1)),
    );
  }
  c.lineTo(width, horizon);
  c.fill();
};
const pagoda = (
  c: C,
  x: number,
  y: number,
  unit: number,
  colour: string,
  light: string,
): void => {
  for (let level = 0; level < 4; level++) {
    const width = unit * (1.5 - level * 0.26);
    const base = y - level * unit * 0.62;
    c.fillStyle = colour;
    c.fillRect(x - width * 0.3, base - unit * 0.42, width * 0.6, unit * 0.44);
    c.beginPath();
    c.moveTo(x - width * 0.72, base - unit * 0.34);
    c.quadraticCurveTo(
      x - width * 0.36,
      base - unit * 0.42,
      x - width * 0.26,
      base - unit * 0.66,
    );
    c.lineTo(x + width * 0.26, base - unit * 0.66);
    c.quadraticCurveTo(
      x + width * 0.36,
      base - unit * 0.42,
      x + width * 0.72,
      base - unit * 0.34,
    );
    c.fill();
    c.fillStyle = light;
    c.fillRect(x - width * 0.1, base - unit * 0.26, width * 0.2, unit * 0.16);
  }
  c.fillStyle = colour;
  c.fillRect(x - unit * 0.03, y - unit * 3.2, unit * 0.06, unit * 0.8);
};
const lantern = (
  c: C,
  x: number,
  y: number,
  radius: number,
  colour: string,
  cap: string,
): void => {
  glow(c, x, y, radius * 4, colour, 0.4);
  c.fillStyle = colour;
  c.beginPath();
  c.ellipse(x, y, radius, radius * 1.3, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = cap;
  c.fillRect(x - radius * 0.55, y - radius * 1.42, radius * 1.1, radius * 0.24);
  c.fillRect(x - radius * 0.55, y + radius * 1.2, radius * 1.1, radius * 0.24);
};

/** Two squares, one turned: the eight-point star of the dojo. Drawn as one line. */
const starLine = (c: C, x: number, y: number, radius: number): void => {
  c.beginPath();
  for (const turn of [0, Math.PI / 4]) {
    for (let corner = 0; corner <= 4; corner++) {
      const angle = turn + (corner * Math.PI) / 2;
      const [px, py] = [
        x + Math.cos(angle) * radius,
        y + Math.sin(angle) * radius,
      ];
      if (corner) c.lineTo(px, py);
      else c.moveTo(px, py);
    }
  }
  c.stroke();
};
const BAY = 5.6;
const PARALLAX = 0.55;

export const STAGE_ART: Record<StageId, Stage> = {
  execution: {
    floor: ["#141d2a", "#1d2836"],
    line: "#2d3d50",
    label: "#a9c4cf",
    edge: "#0a111a",
    wall: ["#0b1420", "#1a2a3c", "#2fd0bd"],
    weather: null,
    dust: "#a9bcc8",
    paint: (view) => {
      const { c, width, height, horizon, scale, isDetailed, repeat } = view;
      const at = (metres: number): number => horizon - metres * scale;
      c.fillStyle = gradient(c, 0, horizon, "#0a121d", "#111d2b", "#16263a");
      c.fillRect(0, 0, width, height);
      // Everything outside is painted once and only shows through the windows.
      c.save();
      c.beginPath();
      repeat(PARALLAX, BAY, (x) =>
        c.rect(x + 0.7 * scale, at(2.95), 4.2 * scale, 2.3 * scale),
      );
      c.clip();
      c.fillStyle = gradient(
        c,
        at(2.95),
        at(0.65),
        "#123247",
        "#1f5563",
        "#4d8483",
        "#c9a878",
      );
      c.fillRect(0, at(2.95), width, 2.4 * scale);
      if (isDetailed)
        glow(c, width * 0.62, at(1.0), scale * 2.6, "#ffdca4", 0.35);
      const hills = (
        colour: string,
        parallax: number,
        base: number,
        amplitude: number,
      ): void => {
        c.fillStyle = colour;
        c.beginPath();
        c.moveTo(0, horizon);
        for (let x = 0; x <= width + 14; x += 14) {
          const place = x / scale + view.camera * parallax;
          c.lineTo(
            x,
            at(
              base +
                amplitude * Math.sin(place * 0.9) +
                amplitude * 0.5 * Math.sin(place * 2.3 + 1),
            ),
          );
        }
        c.lineTo(width + 14, horizon);
        c.fill();
      };
      hills("#2f6470", 0.08, 1.25, 0.22);
      hills("#1f4a58", 0.14, 1.0, 0.16);
      hills("#153543", 0.22, 0.82, 0.1);
      c.restore();
      repeat(PARALLAX, BAY, (x, index) => {
        const left = x + 0.7 * scale;
        // Frame and a quiet lattice, thin enough to leave the view open
        c.strokeStyle = "#0c1622";
        c.lineWidth = 0.09 * scale;
        c.strokeRect(left, at(2.95), 4.2 * scale, 2.3 * scale);
        c.lineWidth = 0.035 * scale;
        c.beginPath();
        for (const share of [0.25, 0.5, 0.75]) {
          c.moveTo(left + 4.2 * scale * share, at(2.95));
          c.lineTo(left + 4.2 * scale * share, at(0.65));
        }
        c.moveTo(left, at(2.4));
        c.lineTo(left + 4.2 * scale, at(2.4));
        c.stroke();
        // Pillar with a banner
        const middle = x;
        c.fillStyle = gradient(c, 0, horizon, "#0d1724", "#1a2b3e");
        c.fillRect(middle - 0.7 * scale, 0, 1.4 * scale, horizon);
        c.fillStyle = "#0a121c";
        c.fillRect(middle - 0.7 * scale, 0, 0.05 * scale, horizon);
        c.fillRect(middle + 0.65 * scale, 0, 0.05 * scale, horizon);
        const isTeal = ((index % 2) + 2) % 2 === 0;
        c.fillStyle = isTeal ? "#125052" : "#4a1730";
        c.beginPath();
        c.moveTo(middle - 0.34 * scale, at(3.0));
        c.lineTo(middle + 0.34 * scale, at(3.0));
        c.lineTo(middle + 0.34 * scale, at(1.12));
        c.lineTo(middle, at(0.92));
        c.lineTo(middle - 0.34 * scale, at(1.12));
        c.fill();
        c.strokeStyle = "#b8883a";
        c.lineWidth = Math.max(1, 0.016 * scale);
        c.stroke();
        starLine(c, middle, at(2.2), 0.2 * scale);
        if (isDetailed) starLine(c, middle, at(2.2), 0.12 * scale);
        c.beginPath();
        for (const y of [1.62, 1.5, 1.38]) {
          c.moveTo(middle - 0.2 * scale, at(y));
          c.lineTo(middle, at(y - 0.12));
          c.lineTo(middle + 0.2 * scale, at(y));
        }
        c.stroke();
      });
      // Dark panels at the foot of the wall with one gold line, so the feet stand against something calm.
      c.fillStyle = gradient(c, at(0.62), horizon, "#111d2b", "#0b141f");
      c.fillRect(0, at(0.62), width, 0.62 * scale);
      c.fillStyle = "#a87c34";
      c.fillRect(0, at(0.62), width, Math.max(1, 0.018 * scale));
      if (isDetailed) {
        c.strokeStyle = "#1b2b3d";
        c.lineWidth = Math.max(1, 0.014 * scale);
        c.beginPath();
        repeat(PARALLAX, BAY / 4, (x) => {
          c.moveTo(x, at(0.52));
          c.lineTo(x, at(0.06));
        });
        c.stroke();
      }
      c.fillStyle = "#0a111b";
      c.fillRect(0, 0, width, Math.max(0, at(3.3)));
      c.fillStyle = "#1e8f88";
      c.fillRect(0, at(3.3), width, 0.03 * scale);
      if (isDetailed) {
        const light = c.createLinearGradient(0, at(3.3), 0, at(2.5));
        light.addColorStop(0, "#2fd0bd");
        light.addColorStop(1, "transparent");
        c.globalAlpha = 0.16;
        c.fillStyle = light;
        c.fillRect(0, at(3.3), width, 0.8 * scale);
        c.globalAlpha = 1;
      }
    },
  },
  studio: {
    floor: ["#7d858f", "#98a0a9"],
    line: "#6a727c",
    label: "#20262e",
    edge: "#747c86",
    wall: ["#666e78", "#58606a", "#e9edf1"],
    weather: null,
    dust: "#dfe4e9",
    paint: ({ c, width, height, horizon, scale, repeat }) => {
      c.fillStyle = gradient(c, 0, horizon, "#5b636d", "#757d87", "#8a929c");
      c.fillRect(0, 0, width, height);
      // Heights to compare a stance with
      c.strokeStyle = "#69717b";
      c.lineWidth = 1;
      c.beginPath();
      for (const metres of [0.5, 1, 1.5, 2]) {
        c.moveTo(0, Math.round(horizon - metres * scale) + 0.5);
        c.lineTo(width, Math.round(horizon - metres * scale) + 0.5);
      }
      repeat(1, 1, (x) => {
        c.moveTo(Math.round(x) + 0.5, horizon);
        c.lineTo(Math.round(x) + 0.5, horizon - 0.12 * scale);
      });
      c.stroke();
    },
  },
  dojo: {
    floor: ["#7c2f2c", "#c06a45"],
    line: "#6b2627",
    label: "#ffe9cf",
    edge: "#5c1a22",
    wall: ["#4c1220", "#7a2536", "#ffcf8f"],
    weather: "petals",
    dust: "#ffe3cc",
    isFlat: true,
    paint: (view) => {
      const { c, width, height, horizon, scale, repeat } = view;
      c.fillStyle = gradient(c, 0, horizon, "#a92f45", "#e85f45", "#ffbe82");
      c.fillRect(0, 0, width, height);
      glow(c, width * 0.5, height * 0.46, height * 0.62, "#ffdca0", 0.8);
      c.fillStyle = "#fff0cc";
      disc(c, width * 0.5, height * 0.46, height * 0.23);
      ridge(view, "#db6a50", 0.08, 0.15, 0.05, 2.9);
      repeat(0.12, 7.3, (x) =>
        pagoda(
          c,
          x + 2 * scale,
          horizon - height * 0.06,
          height * 0.12,
          "#a83c47",
          "#ffd79c",
        ),
      );
      ridge(view, "#98303b", 0.18, 0.05, 0.025, 4.7);
      repeat(0.34, 4.6, (x) => {
        const at = x + 0.9 * scale;
        c.strokeStyle = "#5d1828";
        c.lineWidth = 0.12 * scale;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(at, horizon);
        c.quadraticCurveTo(
          at + 0.12 * scale,
          horizon - 0.6 * scale,
          at - 0.08 * scale,
          horizon - 1.05 * scale,
        );
        c.stroke();
        for (const [dx, dy, radius, colour] of [
          [-0.5, 1.1, 0.42, "#cf4f66"],
          [0.42, 1.15, 0.4, "#cf4f66"],
          [-0.05, 1.42, 0.5, "#ea7f8b"],
          [-0.3, 1.28, 0.3, "#ffaeab"],
          [0.3, 1.4, 0.26, "#ffaeab"],
        ] as const) {
          c.fillStyle = colour;
          disc(c, at + dx * scale, horizon - dy * scale, radius * scale);
        }
      });
      repeat(0.5, 3.4, (x) => {
        const post = 0.17 * scale;
        c.fillStyle = "#4c1220";
        c.fillRect(x, 0, post, horizon);
        c.fillStyle = "#7a2536";
        c.fillRect(x, 0, post * 0.28, horizon);
        c.fillStyle = "#4c1220";
        c.fillRect(x, horizon - 0.42 * scale, 3.4 * scale, 0.07 * scale);
        for (let slat = 1; slat < 6; slat++)
          c.fillRect(
            x + slat * 0.567 * scale,
            horizon - 0.42 * scale,
            0.045 * scale,
            0.42 * scale,
          );
        c.fillRect(x + 1.77 * scale, 0, 2, height * 0.13);
        lantern(
          c,
          x + 1.78 * scale,
          height * 0.2,
          0.15 * scale,
          "#fff0cf",
          "#4c1220",
        );
      });
      c.fillStyle = "#4c1220";
      c.fillRect(0, 0, width, height * 0.045);
    },
  },
  chamber: {
    floor: ["#0d2a38", "#174a5a"],
    line: "#2a7485",
    label: "#d9f7fb",
    edge: "#071a25",
    wall: ["#0a1f2b", "#256074", "#7ef0ff"],
    weather: null,
    dust: "#bdeff5",
    paint: ({ c, width, height, horizon, scale, repeat, isDetailed }) => {
      c.fillStyle = gradient(c, 0, horizon, "#071822", "#123c4c", "#1f5f70");
      c.fillRect(0, 0, width, height);
      repeat(0.6, 3.2, (x, index) => {
        c.fillStyle = "#0c2835";
        c.beginPath();
        c.moveTo(x + 0.1 * scale, horizon);
        c.lineTo(x + 0.1 * scale, height * 0.18);
        c.lineTo(x + 0.5 * scale, height * 0.06);
        c.lineTo(x + 2.7 * scale, height * 0.06);
        c.lineTo(x + 3.1 * scale, height * 0.18);
        c.lineTo(x + 3.1 * scale, horizon);
        c.fill();
        c.fillStyle = "#7ef0ff";
        c.globalAlpha = 0.85;
        c.fillRect(x + 0.52 * scale, height * 0.075, 2.16 * scale, 3);
        c.globalAlpha = 0.16;
        c.beginPath();
        c.moveTo(x + 0.6 * scale, height * 0.08);
        c.lineTo(x + 2.6 * scale, height * 0.08);
        c.lineTo(x + 3 * scale, horizon);
        c.lineTo(x + 0.2 * scale, horizon);
        c.fill();
        c.globalAlpha = 1;
        if (!isDetailed) return;
        c.fillStyle = "#123c4c";
        c.fillRect(x + 0.8 * scale, height * 0.26, 1.6 * scale, height * 0.2);
        c.fillStyle = index % 2 ? "#7ef0ff" : "#ffc857";
        for (let bar = 0; bar < 10; bar++) {
          const tall = height * (0.03 + 0.12 * hash(index * 13 + bar));
          c.globalAlpha = 0.65;
          c.fillRect(
            x + (0.9 + bar * 0.142) * scale,
            height * 0.44 - tall,
            0.08 * scale,
            tall,
          );
        }
        c.globalAlpha = 1;
      });
      c.fillStyle = "#071a25";
      c.fillRect(0, horizon - 0.14 * scale, width, 0.14 * scale);
      c.fillStyle = "#7ef0ff";
      c.fillRect(0, horizon - 0.14 * scale, width, 2);
    },
  },
  rooftop: {
    floor: ["#1a2030", "#333d52"],
    line: "#414d66",
    label: "#dfe8f7",
    edge: "#0f1420",
    wall: ["#141a28", "#323d55", "#ff8a5c"],
    weather: "rain",
    dust: "#a9bfdc",
    paint: (view) => {
      const { c, width, height, horizon, scale, repeat, isDetailed } = view;
      c.fillStyle = gradient(c, 0, horizon, "#0d1326", "#26304d", "#6a4b62");
      c.fillRect(0, 0, width, height);
      glow(c, width * 0.72, horizon, height * 0.8, "#ff8a5c", 0.28);
      const towers = (
        parallax: number,
        every: number,
        colour: string,
        base: number,
        spread: number,
        lights: string,
      ): void =>
        repeat(parallax, every, (x, index) => {
          const tall = height * (base + spread * hash(index + parallax * 90));
          const wide = every * scale * (0.72 + 0.25 * hash(index * 3));
          c.fillStyle = colour;
          c.fillRect(x, horizon - tall, wide, tall);
          if (hash(index * 7) > 0.6)
            c.fillRect(
              x + wide * 0.45,
              horizon - tall - height * 0.07,
              2,
              height * 0.07,
            );
          if (!isDetailed) return;
          c.fillStyle = lights;
          for (let row = 0; row < tall / 11 - 1; row++)
            for (let column = 0; column < wide / 9 - 1; column++) {
              if (hash(index * 31 + row * 7 + column * 3) > 0.66)
                c.fillRect(
                  x + 5 + column * 9,
                  horizon - tall + 6 + row * 11,
                  3.5,
                  4.5,
                );
            }
        });
      towers(0.07, 1.5, "#222b45", 0.24, 0.26, "#6f6a80");
      towers(0.16, 2.1, "#171e33", 0.12, 0.26, "#ffc27a");
      repeat(0.5, 6.5, (x, index) => {
        c.fillStyle = "#0f1524";
        c.fillRect(
          x + 0.6 * scale,
          horizon - 0.75 * scale,
          1.2 * scale,
          0.75 * scale,
        );
        c.fillStyle = "#1d263b";
        c.fillRect(
          x + 0.6 * scale,
          horizon - 0.75 * scale,
          1.2 * scale,
          0.08 * scale,
        );
        c.fillStyle = "#0f1524";
        c.fillRect(
          x + 4.1 * scale,
          horizon - 1.9 * scale,
          0.1 * scale,
          1.9 * scale,
        );
        const isWarm = index % 2 === 0;
        glow(
          c,
          x + 4.6 * scale,
          horizon - 1.55 * scale,
          0.9 * scale,
          isWarm ? "#ff6f61" : "#5cc8ff",
          0.5,
        );
        c.strokeStyle = isWarm ? "#ff8d7f" : "#8fdcff";
        c.lineWidth = 3;
        c.strokeRect(
          x + 4.2 * scale,
          horizon - 1.8 * scale,
          0.95 * scale,
          0.5 * scale,
        );
      });
      c.fillStyle = "#0f1420";
      c.fillRect(0, horizon - 0.26 * scale, width, 0.26 * scale);
      c.fillStyle = "#2b3550";
      c.fillRect(0, horizon - 0.26 * scale, width, 3);
    },
  },
  snow: {
    floor: ["#5d8ea0", "#a9cbd2"],
    line: "#4a7c90",
    label: "#0e2c3d",
    edge: "#eaf6f7",
    wall: ["#8c2331", "#c93f43", "#ffe2a8"],
    weather: "snow",
    dust: "#ffffff",
    paint: (view) => {
      const { c, width, height, horizon, scale, repeat } = view;
      c.fillStyle = gradient(c, 0, horizon, "#14354f", "#2f6e8a", "#8cc3cb");
      c.fillRect(0, 0, width, height);
      c.fillStyle = "#e9f6ee";
      for (let star = 0; star < 40; star++)
        c.fillRect(
          (star * 137.5) % width,
          (star * 61.3) % (horizon * 0.55),
          star % 3 ? 1.5 : 2.5,
          star % 3 ? 1.5 : 2.5,
        );
      glow(c, width * 0.5, height * 0.3, height * 0.4, "#e9f6ee", 0.5);
      c.fillStyle = "#eef8f2";
      disc(c, width * 0.5, height * 0.3, height * 0.13);
      ridge(view, "#cfe6ea", 0.06, 0.24, 0.08, 2.3);
      ridge(view, "#6fa5b6", 0.1, 0.15, 0.05, 3.4);
      repeat(0.13, 8, (x) =>
        pagoda(
          c,
          x + 5 * scale,
          horizon - height * 0.04,
          height * 0.12,
          "#275a72",
          "#ffd98f",
        ),
      );
      repeat(0.3, 1.5, (x, index) => {
        const tall = (1.1 + 0.5 * Math.abs(Math.sin(index * 2.1))) * scale;
        for (let layer = 0; layer < 3; layer++) {
          const half = (0.62 - layer * 0.15) * scale;
          const base = horizon - tall * (0.12 + layer * 0.27);
          c.fillStyle = "#1f5266";
          c.beginPath();
          c.moveTo(x - half, base);
          c.lineTo(x, base - tall * 0.42);
          c.lineTo(x + half, base);
          c.fill();
          c.fillStyle = "#eaf6f7";
          c.beginPath();
          c.moveTo(x - half * 0.5, base - tall * 0.21);
          c.lineTo(x, base - tall * 0.42);
          c.lineTo(x + half * 0.5, base - tall * 0.21);
          c.quadraticCurveTo(
            x + half * 0.2,
            base - tall * 0.14,
            x,
            base - tall * 0.2,
          );
          c.quadraticCurveTo(
            x - half * 0.2,
            base - tall * 0.14,
            x - half * 0.5,
            base - tall * 0.21,
          );
          c.fill();
        }
      });
      repeat(0.5, 5.2, (x) => {
        const left = x + 0.6 * scale;
        const right = x + 3 * scale;
        const top = horizon - 2 * scale;
        c.fillStyle = "#c93f43";
        c.fillRect(left, top, 0.15 * scale, 2 * scale);
        c.fillRect(right, top, 0.15 * scale, 2 * scale);
        c.fillRect(
          left - 0.15 * scale,
          top + 0.42 * scale,
          right - left + 0.45 * scale,
          0.12 * scale,
        );
        c.fillStyle = "#8c2331";
        c.beginPath();
        c.moveTo(left - 0.5 * scale, top - 0.12 * scale);
        c.quadraticCurveTo(
          (left + right) / 2,
          top + 0.1 * scale,
          right + 0.65 * scale,
          top - 0.12 * scale,
        );
        c.lineTo(right + 0.55 * scale, top + 0.14 * scale);
        c.lineTo(left - 0.4 * scale, top + 0.14 * scale);
        c.fill();
      });
      c.fillStyle = "#eaf6f7";
      c.fillRect(0, horizon - 4, width, 5);
    },
  },
  industrial: {
    floor: ["#23211f", "#46403a"],
    line: "#5a5148",
    label: "#f3e6d2",
    edge: "#141210",
    wall: ["#1b1a19", "#5b4a32", "#ffb648"],
    weather: "sparks",
    dust: "#d8c4a4",
    paint: ({ c, width, height, horizon, scale, repeat }) => {
      c.fillStyle = gradient(c, 0, horizon, "#0f1115", "#1d2026", "#3a3026");
      c.fillRect(0, 0, width, height);
      repeat(0.18, 5, (x, index) => {
        c.fillStyle = "#171a20";
        c.fillRect(x, horizon - height * 0.42, 1.4 * scale, height * 0.42);
        c.fillRect(
          x + 0.4 * scale,
          horizon - height * 0.62,
          0.22 * scale,
          height * 0.62,
        );
        c.fillStyle = "#ff5a3c";
        if (index % 2) disc(c, x + 0.51 * scale, horizon - height * 0.62, 2.5);
        c.strokeStyle = "#171a20";
        c.lineWidth = 0.05 * scale;
        c.beginPath();
        c.moveTo(x + 1.4 * scale, horizon - height * 0.36);
        c.lineTo(x + 5 * scale, horizon - height * 0.36);
        c.moveTo(x + 1.4 * scale, horizon - height * 0.3);
        c.lineTo(x + 5 * scale, horizon - height * 0.3);
        c.stroke();
      });
      repeat(0.42, 7, (x, index) => {
        const colours = ["#7a3a2a", "#2f4a52", "#6b5a2c"];
        c.fillStyle = colours[Math.abs(index) % 3];
        c.fillRect(
          x + 0.3 * scale,
          horizon - 1.15 * scale,
          3.1 * scale,
          1.15 * scale,
        );
        c.fillStyle = "rgba(0,0,0,.28)";
        for (let rib = 0; rib < 15; rib++)
          c.fillRect(
            x + (0.36 + rib * 0.205) * scale,
            horizon - 1.1 * scale,
            0.07 * scale,
            1.05 * scale,
          );
        const lampX = x + 5 * scale;
        c.fillStyle = "#121317";
        c.fillRect(lampX, height * 0.1, 0.08 * scale, horizon - height * 0.1);
        c.fillRect(
          lampX - 0.4 * scale,
          height * 0.1,
          0.5 * scale,
          0.07 * scale,
        );
        glow(c, lampX - 0.35 * scale, height * 0.15, 2 * scale, "#ffb648", 0.5);
        c.globalAlpha = 0.1;
        c.fillStyle = "#ffcf7d";
        c.beginPath();
        c.moveTo(lampX - 0.45 * scale, height * 0.14);
        c.lineTo(lampX - 0.2 * scale, height * 0.14);
        c.lineTo(lampX + 1.1 * scale, height);
        c.lineTo(lampX - 1.9 * scale, height);
        c.fill();
        c.globalAlpha = 1;
        c.fillStyle = "#ffe3ad";
        c.fillRect(lampX - 0.45 * scale, height * 0.135, 0.28 * scale, 4);
      });
      c.fillStyle = "#141210";
      c.fillRect(0, horizon - 0.12 * scale, width, 0.12 * scale);
      repeat(1, 0.5, (x) => {
        c.fillStyle = "#c48a22";
        c.beginPath();
        c.moveTo(x, horizon);
        c.lineTo(x + 0.12 * scale, horizon - 0.12 * scale);
        c.lineTo(x + 0.34 * scale, horizon - 0.12 * scale);
        c.lineTo(x + 0.22 * scale, horizon);
        c.fill();
      });
    },
  },
  grid: {
    floor: ["#15181d", "#22272e"],
    line: "#39414c",
    label: "#cfd8e3",
    edge: "#4a5563",
    wall: ["#101318", "#39414c", "#cfd8e3"],
    weather: null,
    dust: "#9aa7b6",
    paint: ({ c, width, height, horizon, scale, repeat }) => {
      c.fillStyle = "#101318";
      c.fillRect(0, 0, width, height);
      c.lineWidth = 1;
      c.strokeStyle = "#1f252d";
      c.beginPath();
      repeat(1, 0.25, (x) => {
        c.moveTo(Math.round(x) + 0.5, 0);
        c.lineTo(Math.round(x) + 0.5, horizon);
      });
      for (let y = horizon; y > 0; y -= 0.25 * scale) {
        c.moveTo(0, Math.round(y) + 0.5);
        c.lineTo(width, Math.round(y) + 0.5);
      }
      c.stroke();
      c.strokeStyle = "#2e3641";
      c.beginPath();
      repeat(1, 1, (x) => {
        c.moveTo(Math.round(x) + 0.5, 0);
        c.lineTo(Math.round(x) + 0.5, horizon);
      });
      c.stroke();
    },
  },
};
