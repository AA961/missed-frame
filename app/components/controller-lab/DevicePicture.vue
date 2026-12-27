<script setup lang="ts">
import { onMounted, useTemplateRef, watch } from "vue";
import type { DeviceDef, PadStyle } from "@/types/device";
import { ATTACK_ACTIONS } from "@/engine/input/bindings";

/** A small drawing of a controller from above, made from its own measurements. */
const {
  device,
  width = 60,
  height = 34,
} = defineProps<{ device: DeviceDef; width?: number; height?: number }>();
const canvas = useTemplateRef<HTMLCanvasElement>("canvas");
const TONES = {
  case: "#39434d",
  plate: "#2c343c",
  dark: "#1b2127",
  screen: "#161b20",
};

type Box = [left: number, top: number, right: number, bottom: number];
const boxOf = (item: DeviceDef): Box => {
  const parts =
    item.body.kind === "slabs"
      ? item.body.slabs.map((slab) => [slab.x, slab.z, slab.w, slab.d])
      : item.controls
          .filter((part) => part.kind !== "paddle")
          .map((part) => [part.at[0], part.at[2], part.w, part.d]);
  const box: Box = [
    Math.min(...parts.map(([x, , w]) => x - w / 2)),
    Math.min(...parts.map(([, z, , d]) => z - d / 2)),
    Math.max(...parts.map(([x, , w]) => x + w / 2)),
    Math.max(...parts.map(([, z, , d]) => z + d / 2)),
  ];
  // A pad has a body around its buttons and two handles below them.
  return item.body.kind === "pad"
    ? [
        box[0] - 1,
        box[1] - 0.2,
        box[2] + 1,
        box[3] + (hasHandles(item.body.style) ? 3.4 : 1),
      ]
    : box;
};
const hasHandles = (style: PadStyle): boolean =>
  style !== "six" && style !== "fight";

const padBody = (
  c: CanvasRenderingContext2D,
  [left, top, right, bottom]: Box,
  style: PadStyle,
): void => {
  const w = right - left;
  const h = bottom - top;
  c.beginPath();
  if (!hasHandles(style)) c.roundRect(left, top, w, h, Math.min(w, h) * 0.24);
  else {
    c.roundRect(left + w * 0.03, top, w * 0.94, h * 0.66, h * 0.24);
    for (const [x, turn] of [
      [left + w * 0.135, 0.24],
      [right - w * 0.135, -0.24],
    ] as const) {
      c.moveTo(x, top + h * 0.6);
      c.ellipse(x, top + h * 0.6, w * 0.125, h * 0.42, turn, 0, Math.PI * 2);
    }
  }
  c.fillStyle = TONES.case;
  c.fill();
};

const draw = (): void => {
  const c = canvas.value?.getContext("2d");
  if (!c || !canvas.value) return;
  const ratio = Math.min(3, Math.max(2, window.devicePixelRatio || 1));
  canvas.value.width = width * ratio;
  canvas.value.height = height * ratio;
  const box = boxOf(device);
  const scale =
    Math.min(
      (width - 2) / (box[2] - box[0]),
      (height - 2) / (box[3] - box[1]),
    ) * ratio;
  c.setTransform(
    scale,
    0,
    0,
    scale,
    (width * ratio - (box[0] + box[2]) * scale) / 2,
    (height * ratio - (box[1] + box[3]) * scale) / 2,
  );
  if (device.body.kind === "pad") padBody(c, box, device.body.style);
  else {
    for (const slab of [...device.body.slabs].sort((a, b) => a.to - b.to)) {
      c.save();
      c.translate(slab.x, slab.z);
      c.rotate((-(slab.turn ?? 0) * Math.PI) / 180);
      c.fillStyle = TONES[slab.tone];
      c.beginPath();
      c.roundRect(
        -slab.w / 2,
        -slab.d / 2,
        slab.w,
        slab.d,
        Math.min(slab.radius, slab.w / 2, slab.d / 2),
      );
      c.fill();
      c.restore();
    }
  }
  const accent =
    getComputedStyle(canvas.value).getPropertyValue("--accent") || "#35c6e8";
  for (const part of device.controls) {
    if (part.kind === "paddle") continue;
    const isMove =
      ["dpad", "stick", "lever"].includes(part.kind) ||
      ["left", "right", "up", "down"].includes(part.action ?? "");
    const isAttack =
      part.action !== undefined &&
      (ATTACK_ACTIONS as readonly string[]).includes(part.action);
    c.save();
    c.translate(part.at[0], part.at[2]);
    c.rotate((-(part.turn ?? 0) * Math.PI) / 180);
    c.fillStyle =
      part.kind === "lever"
        ? "#e4574c"
        : isAttack
          ? accent
          : isMove
            ? "#dfe7ec"
            : "#7d8a95";
    c.beginPath();
    if (part.shape === "cross") {
      c.rect(-part.w / 2, -part.d / 6, part.w, part.d / 3);
      c.rect(-part.w / 6, -part.d / 2, part.w / 3, part.d);
    } else if (
      part.shape === "round" ||
      part.kind === "stick" ||
      part.kind === "lever"
    )
      c.arc(0, 0, Math.max(part.w, 1) / 2, 0, Math.PI * 2);
    else
      c.roundRect(
        -part.w / 2,
        -part.d / 2,
        part.w,
        part.d,
        Math.min(part.w, part.d) * 0.2,
      );
    c.fill();
    c.restore();
  }
};
onMounted(draw);
watch(() => [device, width, height], draw, { flush: "post" });
</script>

<template>
  <canvas
    ref="canvas"
    :style="{ width: `${width}px`, height: `${height}px` }"
    aria-hidden="true"
  />
</template>

<style scoped>
canvas {
  flex: none;
}
</style>
