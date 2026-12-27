<script setup lang="ts">
import { computed } from "vue";
import { figureShapes, type FigurePicture } from "@/render/figureShapes";

/** A drawn fighter inside an SVG. */
const { figure } = defineProps<{ figure: FigurePicture }>();
const shapes = computed(() => figureShapes(figure));
</script>

<template>
  <g stroke-linecap="round" stroke-linejoin="round">
    <path
      v-for="(shape, index) in shapes"
      :key="index"
      :d="shape.d"
      :fill="shape.width ? 'none' : shape.color"
      :stroke="shape.width ? shape.color : 'none'"
      :stroke-width="shape.width || undefined"
      :opacity="shape.opacity < 1 ? shape.opacity : undefined"
    />
  </g>
</template>
