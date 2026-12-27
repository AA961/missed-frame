<script setup lang="ts">
import { computed } from "vue";
import {
  CAMERA_IDS,
  CAMERA_NAMES,
  defaultCamera,
  FREE_ZOOM,
  PITCH_LEAST,
  PITCH_MOST,
} from "@/render/view";
import { useSettings } from "@/stores/settings";

/** Chooses the camera. The free one can also be turned with these buttons, without a mouse. */
const { state } = useSettings();
const camera = computed(() => state.arena.camera);
const TURNS = [
  { name: "Turn left", sign: "←", yaw: -15, pitch: 0, zoom: 1 },
  { name: "Turn right", sign: "→", yaw: 15, pitch: 0, zoom: 1 },
  { name: "Camera up", sign: "↑", yaw: 0, pitch: 6, zoom: 1 },
  { name: "Camera down", sign: "↓", yaw: 0, pitch: -6, zoom: 1 },
  { name: "Closer", sign: "+", yaw: 0, pitch: 0, zoom: 1.15 },
  { name: "Further away", sign: "−", yaw: 0, pitch: 0, zoom: 1 / 1.15 },
];
const turn = ({ yaw, pitch, zoom }: (typeof TURNS)[number]): void => {
  camera.value.yaw = ((camera.value.yaw + yaw + 540) % 360) - 180;
  camera.value.pitch = Math.min(
    PITCH_MOST,
    Math.max(PITCH_LEAST, camera.value.pitch + pitch),
  );
  camera.value.zoom = Math.min(
    FREE_ZOOM[1],
    Math.max(FREE_ZOOM[0], camera.value.zoom * zoom),
  );
};
const reset = (): void =>
  void Object.assign(camera.value, defaultCamera(), { id: "free" });
</script>

<template>
  <div class="camera">
    <select
      v-model="camera.id"
      class="field"
      aria-label="Camera"
      title="Camera"
    >
      <option v-for="id in CAMERA_IDS" :key="id" :value="id">
        {{ CAMERA_NAMES[id] }}
      </option>
    </select>
    <div
      v-if="camera.id === 'free'"
      class="pad"
      role="group"
      aria-label="Turn the camera"
    >
      <button
        v-for="item in TURNS"
        :key="item.name"
        type="button"
        class="btn is-small is-icon"
        :aria-label="item.name"
        :title="item.name"
        @click="turn(item)"
      >
        {{ item.sign }}
      </button>
      <button type="button" class="btn is-small" @click="reset">Reset</button>
    </div>
  </div>
</template>

<style scoped>
.camera {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.field {
  width: 128px;
}
.pad {
  display: flex;
  gap: 3px;
}
@media (max-width: 720px) {
  .field {
    flex: 1;
  }
}
.pad .btn {
  background: color-mix(in srgb, var(--surface) 92%, transparent);
}
</style>
