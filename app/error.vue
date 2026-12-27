<script setup lang="ts">
import type { NuxtError } from "#app";

const { error } = defineProps<{ error: NuxtError }>();
const isMissing = computed(() => error.status === 404);
useHead({
  title: () =>
    isMissing.value
      ? "Page not found | Tekken Execution Lab"
      : "Something went wrong | Tekken Execution Lab",
  meta: [{ name: "robots", content: "noindex" }],
});
const isDev = import.meta.dev;
const leave = (path: string): Promise<void> => clearError({ redirect: path });
const reload = (): void => window.location.reload();
</script>

<template>
  <main class="page problem">
    <h1>
      {{
        isMissing
          ? "There is nothing at this address"
          : "This page could not be opened"
      }}
    </h1>
    <p v-if="isMissing">
      The link may be old or mistyped. All techniques are in the library.
    </p>
    <p v-else>
      Your settings and your practice history are safe. Reloading usually helps,
      for example after an update or when the connection dropped.
    </p>
    <pre v-if="isDev && !isMissing" class="muted">{{
      error.stack ?? error.message
    }}</pre>
    <div class="row">
      <button
        v-if="!isMissing"
        type="button"
        class="btn is-primary"
        @click="reload"
      >
        Reload
      </button>
      <a
        href="/practice"
        class="btn"
        :class="{ 'is-primary': isMissing }"
        @click.prevent="leave('/practice')"
        >Go to practice</a
      >
      <a href="/techniques" class="btn" @click.prevent="leave('/techniques')"
        >Techniques</a
      >
      <a href="/" class="btn" @click.prevent="leave('/')">Start page</a>
    </div>
  </main>
</template>

<style scoped lang="scss">
.problem {
  display: grid;
  gap: 14px;
  align-content: center;
  justify-items: start;
  min-height: 80vh;
  max-width: 720px;
}
.btn {
  text-decoration: none;
  color: inherit;
  &.is-primary {
    color: var(--on-accent);
  }
}
pre {
  max-width: 100%;
  overflow-x: auto;
}
</style>
