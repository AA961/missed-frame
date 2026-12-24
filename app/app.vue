<script setup lang="ts">
import { useTrainingShell } from '@/composables/useTrainingShell'

/** The trainer is loaded by the first page that needs it, and then stays until the tab is closed. */
const TrainingRuntime = defineAsyncComponent({ loader: () => import('@/components/shell/TrainingRuntime.vue'), suspensible: false })
const OfflineSupport = defineAsyncComponent({ loader: () => import('@/components/shell/OfflineSupport.vue'), suspensible: false })

const route = useRoute()
const shell = useTrainingShell()
const isStarted = ref(false)
const startWhenNeeded = (): void => {
  if (route.meta.needsTrainer) isStarted.value = true
}
// A page written on the server has to be taken over unchanged first. An empty shell can start at once.
if (import.meta.client && !useNuxtApp().isHydrating) startWhenNeeded()
onMounted(startWhenNeeded)
watch(() => route.meta.needsTrainer, startWhenNeeded)
const hasOfflineSupport = !import.meta.dev
</script>

<template>
  <NuxtRouteAnnouncer />
  <NuxtLayout><NuxtPage /></NuxtLayout>
  <TrainingRuntime v-if="isStarted" />
  <OfflineSupport v-if="hasOfflineSupport && shell.isReady" />
</template>
