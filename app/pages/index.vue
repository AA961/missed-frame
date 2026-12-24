<script setup lang="ts">
import SequenceStrip from '@/components/SequenceStrip.vue'
import { usePublicPage } from '@/composables/usePublicPage'
import { writeGuide } from '@/techniques/guide'
import { TECHNIQUES, techniqueById } from '@/techniques/library'
import { slugOf } from '@/techniques/slugs'

const description = 'Practise Tekken 8 Korean backdash, wavedash and electrics in your browser. Every key or button press is checked frame by frame, with slow replays, 3D hands and coaching. Works offline.'
usePublicPage({
  title: 'Tekken Execution Lab: practise Korean backdash, wavedash and electrics',
  description,
  data: { '@type': 'WebApplication', name: 'Tekken Execution Lab', description, applicationCategory: 'GameApplication', operatingSystem: 'Any with a modern browser', offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' } },
})

const SHOWN = [
  { id: 'kbd', text: 'Cancel one backdash into the next and keep moving away. The trainer tells you whether down and forward overlapped, and by how much.' },
  { id: 'wavedash', text: 'Chain crouch dashes without the forward input coming out late or the dash turning into a crouch.' },
  { id: 'ewgf', text: 'Down-forward and 2 have to land on the same frame. You see how many frames and milliseconds apart they were.' },
]
const shown = SHOWN.flatMap(({ id, text }) => {
  const technique = techniqueById(id)
  return technique ? [{ technique, text, guide: writeGuide(technique) }] : []
})
</script>

<template>
  <main class="page start">
    <header>
      <h1>Tekken 8 execution, one frame at a time</h1>
      <p class="lead">Play an input on your keyboard or controller and see exactly what the game would have read, what was early or late, and what your fingers should do instead.</p>
      <div class="row"><NuxtLink to="/practice" no-prefetch class="btn is-primary big">Start practising</NuxtLink><NuxtLink to="/techniques" no-prefetch class="btn big">All {{ TECHNIQUES.length }} techniques</NuxtLink></div>
    </header>

    <section v-for="{ technique, text, guide } in shown" :key="technique.id" class="technique">
      <div><h2><NuxtLink :to="`/techniques/${slugOf(technique)}`" no-prefetch>{{ technique.name }}</NuxtLink></h2><p>{{ text }}</p></div>
      <div class="strip-box"><SequenceStrip :route="guide.methods[0].route" :labels="guide.notation" has-frames /></div>
    </section>

    <section class="facts">
      <div><h2>Keyboard</h2><p>Use your own key bindings. Left and right together, key repeat and overlapping presses are handled the way your keyboard sends them.</p></div>
      <div><h2>Controller</h2><p>Pads, arcade sticks, leverless boxes and mixboxes are read directly. The instructions change with what you hold, because one thumb cannot do what two fingers can.</p></div>
      <div><h2>Slow-motion replay</h2><p>Slow any attempt down, step through it input by input or frame by frame, and put it beside the correct one.</p></div>
      <div><h2>Controller Lab</h2><p>3D hands show which finger presses what on each controller, copy your presses live and mark the finger that slipped.</p></div>
      <div><h2>Offline</h2><p>After one visit to the trainer it opens without a network. Your settings and history stay in your browser.</p></div>
      <div><h2>Honest numbers</h2><p>Every value says where it comes from and how sure it is. <NuxtLink to="/mechanics">Mechanics and limits</NuxtLink> lists them all.</p></div>
    </section>
  </main>
</template>

<style scoped lang="scss">
.start { display: grid; grid-template-columns: minmax(0, 1fr); }
header { padding: 34px 0 40px; h1 { font-size: clamp(32px, 5vw, 52px); max-width: 18ch; } }
.lead { margin: 14px 0 24px; font-size: 18px; max-width: 60ch; }
.btn { text-decoration: none; color: inherit; &.is-primary { color: var(--on-accent); } }
.big { min-height: 44px; padding: 0 20px; font-size: 18px; }
.technique { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); gap: 10px 32px; align-items: center; padding: 20px 0; border-top: 1px solid var(--line); p { margin-top: 5px; } }
.strip-box { overflow-x: auto; padding-bottom: 3px; }
.facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 24px 36px; padding: 28px 0 0; border-top: 1px solid var(--line); p { margin-top: 5px; } }
@media (max-width: 760px) { header { padding: 18px 0 28px; } .technique { grid-template-columns: minmax(0, 1fr); } }
</style>
