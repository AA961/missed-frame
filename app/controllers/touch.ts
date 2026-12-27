import type { DeviceDef } from "@/types/device";
import { control } from "./build";
import { PAD_HEIGHT } from "@/render/lab/padShape";
import { padHold } from "./gamepads";

/** A phone with buttons drawn on the glass, held in both hands. */
export const makeTouch = (): DeviceDef => {
  const glass = PAD_HEIGHT + 0.62;
  const spot = (
    id: string,
    label: string,
    x: number,
    z: number,
    action?: "1" | "2" | "3" | "4" | "heat" | "rage",
  ): DeviceDef["controls"][number] =>
    control({
      id,
      kind: "touch",
      label,
      at: [x, glass + 0.03, z],
      w: 1.45,
      d: 1.45,
      h: 0.03,
      travel: 0.02,
      action,
    });
  const cross = control({
    id: "dpad",
    kind: "dpad",
    shape: "cross",
    label: "",
    name: "Direction pad on the glass",
    at: [-5.35, glass + 0.03, 0.2],
    w: 3.2,
    d: 3.2,
    h: 0.03,
    travel: 0.02,
  });
  const controls = [
    cross,
    spot("west", "1", 4.0, 0.2, "1"),
    spot("north", "2", 5.5, -1.3, "2"),
    spot("south", "3", 5.5, 1.7, "3"),
    spot("east", "4", 7.0, 0.2, "4"),
    spot("heat", "Heat", 3.4, -2.2, "heat"),
    spot("rage", "Rage", 3.4, 2.4, "rage"),
  ];
  const left = padHold(
    "left",
    [-11.25, -0.92, 9.48, 4.85, 13.15, 59.56],
    cross.at,
  );
  const right = padHold(
    "right",
    [-12.08, -3.16, 7.6, -2.5, 3.4, 31.5],
    [5.5, glass, 0.2],
  );
  return {
    id: "touch",
    name: "Phone touchscreen",
    family: "other",
    body: {
      kind: "slabs",
      slabs: [
        {
          x: 0,
          z: 0.1,
          w: 17.2,
          d: 7.9,
          from: PAD_HEIGHT - 0.2,
          to: glass,
          radius: 1.1,
          tone: "dark",
        },
        {
          x: 0,
          z: 0.1,
          w: 16.6,
          d: 7.3,
          from: glass,
          to: glass + 0.02,
          radius: 0.9,
          tone: "screen",
        },
      ],
    },
    controls,
    mover: "dpad",
    grips: [
      {
        id: "thumbs",
        name: "Two thumbs",
        confidence: "community",
        hands: { left, right },
        note: "Glass has no edges to feel. The thumb has to stay close and roll, and it should look for its place again after every string.",
        fingers: {
          dpad: "left-thumb",
          west: "right-thumb",
          north: "right-thumb",
          south: "right-thumb",
          east: "right-thumb",
          heat: "right-thumb",
          rage: "right-thumb",
        },
      },
    ],
    live: "demo",
    liveNote:
      "For watching. To play by touch, use the keys on the Practice page on your phone.",
    view: { target: [0, PAD_HEIGHT + 0.4, 1], distance: 38 },
    deck: glass,
  };
};
