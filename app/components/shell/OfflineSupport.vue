<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, shallowRef } from "vue";
import { useTrainer } from "@/composables/useTrainer";

/** Keeps a copy of the trainer for offline use and offers a new version, but never in the middle of practice. */
const trainer = useTrainer();
const waiting = shallowRef<ServiceWorker | null>(null);
const isHidden = shallowRef(false);
const isRunning = computed(
  () => (void trainer.version.value, trainer.session.value.isRunning),
);
let hasAgreed = false;

const watchWorker = (registration: ServiceWorkerRegistration): void => {
  const offer = (worker: ServiceWorker | null): void => {
    // Without an older version in charge there is nothing to replace.
    if (worker?.state === "installed" && navigator.serviceWorker.controller)
      waiting.value = worker;
  };
  offer(registration.waiting);
  registration.addEventListener("updatefound", () => {
    const worker = registration.installing;
    worker?.addEventListener("statechange", () => offer(worker));
  });
};
const update = (): void => {
  hasAgreed = true;
  waiting.value?.postMessage("use-new-version");
};
const onNewController = (): void => {
  if (hasAgreed) window.location.reload();
};
onMounted(() => {
  if (!("serviceWorker" in navigator)) return;
  navigator.serviceWorker.addEventListener("controllerchange", onNewController);
  // Private windows can refuse this. The trainer then simply needs a network.
  void navigator.serviceWorker
    .register("/sw.js")
    .then(watchWorker, () => undefined);
});
onBeforeUnmount(() =>
  navigator.serviceWorker?.removeEventListener(
    "controllerchange",
    onNewController,
  ),
);
</script>

<template>
  <aside v-if="waiting && !isHidden && !isRunning" class="update" role="status">
    <span>A new version is ready.</span>
    <button type="button" class="btn is-small is-primary" @click="update">
      Update now
    </button>
    <button
      type="button"
      class="btn is-small is-quiet"
      @click="isHidden = true"
    >
      Later
    </button>
  </aside>
</template>

<style scoped>
.update {
  position: fixed;
  right: 16px;
  bottom: 16px;
  z-index: 9;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px 8px 14px;
  border: 1px solid var(--line-strong);
  border-radius: var(--radius);
  background: var(--raised);
}
</style>
