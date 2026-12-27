<script setup lang="ts">
import { SOURCES, TIMING_FACTS } from "@/engine/timing/constants";
import { PENDING } from "@/techniques/library";
import type { Confidence } from "@/types/technique";
import { CONFIDENCE_NAMES } from "@/utilities/names";

const MEANINGS: Record<Confidence, string> = {
  verified: "Written in a frame data wiki and checked for this app.",
  community: "Measured or agreed on by players. No official number exists.",
  target: "A practice target chosen for this app. You can change it.",
  approximate: "Chosen so the simulation looks and feels right.",
};
const LIMITS = [
  "This is a trainer, not the game. Movement, distance and the training partner are simulated.",
  "A browser sees a key a few milliseconds after you press it. Two presses inside one 60 Hz frame count as the same frame.",
  "The game starts its own frames at its own moment. A press on the edge between two frames can land differently in the game.",
  "Below full speed, one trainer frame lasts longer than a game frame. Slowed results are stored apart from full speed.",
  'With timing checks off, the trainer says "correct" for the right order. It never calls that perfect timing.',
  "Moves in the crouch dash group are checked by input only. Hits, block stun and combos are not simulated.",
  "Snap tap and similar keyboard features change what left and right do together. They can break the hold-back Korean backdash.",
];
</script>

<template>
  <main class="page">
    <h1>Mechanics and limits</h1>
    <p class="muted lead">
      What the trainer assumes about Tekken 8, how sure we are, and where it
      stops being the game.
    </p>
    <dl class="meanings">
      <div v-for="(text, id) in MEANINGS" :key="id">
        <dt>{{ CONFIDENCE_NAMES[id] }}</dt>
        <dd class="muted">{{ text }}</dd>
      </div>
    </dl>
    <h2>Values in use</h2>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>What</th>
            <th>Value</th>
            <th>How sure</th>
            <th>Source</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="fact in TIMING_FACTS" :key="fact.id">
            <td>{{ fact.label }}</td>
            <td>{{ fact.value }}</td>
            <td>{{ CONFIDENCE_NAMES[fact.confidence] }}</td>
            <td>
              <a
                v-if="SOURCES[fact.source]?.url"
                :href="SOURCES[fact.source].url"
                target="_blank"
                rel="noopener"
                >{{ SOURCES[fact.source].title }}</a><span
                v-else
                class="muted"
                >{{ SOURCES[fact.source]?.title }}</span
              >
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <h2>Limits</h2>
    <ul>
      <li v-for="text in LIMITS" :key="text">{{ text }}</li>
    </ul>
    <h2>Waiting for a second source</h2>
    <dl>
      <template v-for="item in PENDING" :key="item.name"
        ><dt>{{ item.name }}</dt>
        <dd class="muted">{{ item.reason }}</dd></template
      >
    </dl>
    <p class="label">
      Made by a fan for practice. Not connected to Bandai Namco.
    </p>
  </main>
</template>

<style scoped lang="scss">
h2 {
  margin: 30px 0 10px;
}
.lead {
  margin: 6px 0 18px;
}
.meanings {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 14px 28px;
}
dt {
  font-weight: 600;
}
dl > dt {
  margin-top: 10px;
}
ul li {
  padding: 5px 0 5px 16px;
  position: relative;
  max-width: 80ch;
  &::before {
    content: "";
    position: absolute;
    left: 0;
    top: 16px;
    width: 7px;
    height: 2px;
    background: var(--muted);
  }
}
</style>
