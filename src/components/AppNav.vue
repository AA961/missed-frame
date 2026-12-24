<script setup lang="ts">
import { computed } from 'vue'
import { isFullscreen } from '@/composables/useFullscreen'
import { useTrainer, type PageId } from '@/composables/useTrainer'
import { LAYOUTS, useSettings } from '@/stores/settings'
import { useTraining } from '@/stores/training'
import { LAYOUT_NAMES } from '@/utilities/names'
import AppIcon from '@/components/ui/AppIcon.vue'

const trainer = useTrainer()
const training = useTraining()
const { state } = useSettings()

const PAGES: { id: PageId; name: string }[] = [
  { id: 'practice', name: 'Practice' }, { id: 'lab', name: 'Controller Lab' }, { id: 'techniques', name: 'Techniques' }, { id: 'train', name: 'Challenges' }, { id: 'replays', name: 'Replays' }, { id: 'progress', name: 'Analytics' }, { id: 'settings', name: 'Settings' },
]
const today = computed(() => {
  const minutes = Math.floor(training.today / 60)
  return minutes > 0 ? `${minutes} min today` : ''
})
</script>

<template>
  <header class="nav">
    <span class="brand"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 2 4 14h6l-1.5 8L19 9.5h-6.5z" fill="currentColor" /></svg>Execution Lab</span>
    <nav aria-label="Main">
      <button v-for="item in PAGES" :key="item.id" type="button" :aria-current="trainer.page.value === item.id ? 'page' : undefined" @click="trainer.page.value = item.id">{{ item.name }}</button>
    </nav>
    <span class="label today">{{ today }}</span>
    <select v-model="state.layout" class="field" aria-label="Layout"><option v-for="id in LAYOUTS" :key="id" :value="id">{{ LAYOUT_NAMES[id] }}</option></select>
    <button type="button" class="btn is-small is-icon is-quiet full" :title="isFullscreen ? 'Leave full screen (F)' : 'Full screen (F)'" :aria-label="isFullscreen ? 'Leave full screen' : 'Full screen'" @click="trainer.switchFullscreen()"><AppIcon name="full" /></button>
  </header>
</template>

<style scoped lang="scss">
.nav { display: flex; align-items: center; gap: 14px; height: 46px; padding: 0 14px; border-bottom: 1px solid var(--line); background: var(--bg); }
.brand { display: flex; align-items: center; gap: 7px; font: 700 19px/1 var(--condensed); white-space: nowrap; svg { color: var(--accent); } }
nav { display: flex; height: 100%; margin-left: 8px; overflow-x: auto; scrollbar-width: none; }
nav button {
  height: 100%; padding: 0 13px; border: 0; border-bottom: 3px solid transparent; border-top: 3px solid transparent; background: none; color: var(--muted); font: 600 17px/1 var(--condensed); white-space: nowrap;
  &:hover { color: var(--text); }
  &[aria-current='page'] { color: var(--text); border-bottom-color: var(--accent); }
  &:focus-visible { outline-offset: -3px; }
}
.today { margin-left: auto; white-space: nowrap; }
.field { min-height: 30px; }
@media (max-width: 860px) {
  .nav { gap: 6px; padding: 0 8px; }
  .brand { font-size: 0; gap: 0; }
  .today, .full { display: none; }
  nav { margin: 0; flex: 1; button { padding: 0 9px; } }
}
// On a phone all six pages fit once the layout list is gone. It is still in Settings, under Look.
@media (max-width: 480px) {
  .brand, .field { display: none; }
  nav { justify-content: space-between; button { padding: 0 5px; font-size: 15px; } }
}
</style>
