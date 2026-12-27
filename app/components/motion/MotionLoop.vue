<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from "vue";

/**
 * A silent loop for the website. The file is only fetched when the picture comes near, it stops when nobody sees it,
 * and people who asked for less motion get the poster with a play button.
 */
const { webm, mp4, poster, label } = defineProps<{
  webm: string;
  mp4: string;
  poster: string;
  label: string;
}>();
const video = useTemplateRef<HTMLVideoElement>("video");
const isNear = ref(false);
const isCalm = ref(false);
let observer: IntersectionObserver | null = null;

const start = (): void => {
  isCalm.value = false;
  isNear.value = true;
  requestAnimationFrame(() => void video.value?.play().catch(() => undefined));
};
onMounted(() => {
  isCalm.value = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  observer = new IntersectionObserver(
    ([entry]) => {
      if (isCalm.value) return;
      if (entry.isIntersecting) start();
      else video.value?.pause();
    },
    { rootMargin: "120px" },
  );
  observer.observe(video.value!);
});
onBeforeUnmount(() => observer?.disconnect());
</script>

<template>
  <figure class="loop">
    <video
      ref="video"
      :poster
      :aria-label="label"
      muted
      loop
      playsinline
      preload="none"
    >
      <template v-if="isNear">
        <source :src="webm" type="video/webm" />
        <source :src="mp4" type="video/mp4" />
      </template>
    </video>
    <button v-if="isCalm" type="button" @click="start">Play</button>
  </figure>
</template>

<style scoped>
.loop {
  position: relative;
  margin: 0;
}
video {
  display: block;
  width: 100%;
  aspect-ratio: 16 / 9;
  object-fit: cover;
  background: #3b0d1a;
}
button {
  position: absolute;
  bottom: 16px;
  left: 16px;
  min-height: 40px;
  padding: 0 18px;
  border: 0;
  border-radius: 6px;
  background: #6fe3dc;
  color: #270811;
  font:
    700 18px "Saira Condensed",
    sans-serif;
  cursor: pointer;
}
</style>
