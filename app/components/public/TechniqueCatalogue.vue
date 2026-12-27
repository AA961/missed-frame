<script setup lang="ts">
import { CATEGORIES, CHARACTERS } from "@/types/technique";
import {
  CATEGORY_NAMES,
  CHARACTER_INFO,
  PENDING,
  TECHNIQUES,
} from "@/techniques/library";
import { slugOf, slugOfCharacter } from "@/techniques/slugs";

/** Every technique as a plain link. It reads without JavaScript and is what search engines see. */
const groups = CATEGORIES.map((id) => ({
  id,
  name: CATEGORY_NAMES[id],
  items: TECHNIQUES.filter((item) => item.category === id),
})).filter((group) => group.items.length);
</script>

<template>
  <main class="catalogue">
    <div class="list">
      <h1>Techniques</h1>
      <section v-for="group in groups" :key="group.id">
        <h2>{{ group.name }}</h2>
        <NuxtLink
          v-for="item in group.items"
          :key="item.id"
          :to="`/techniques/${slugOf(item)}`"
          no-prefetch
          class="item"
        >
          <span
            >{{ item.name }}<small>{{ item.abbr }}</small></span
          >
          <span class="level" :title="`Difficulty ${item.difficulty} of 5`"
            ><i
              v-for="dot in 5"
              :key="dot"
              :class="{ 'is-on': dot <= item.difficulty }"
          /></span>
        </NuxtLink>
      </section>
    </div>
    <div class="pane">
      <h2>What you can practise</h2>
      <p>
        Each technique has its input, the frames to aim for, the usual mistakes
        and the ways to do it on a keyboard and on a controller. The trainer
        then checks every press.
      </p>
      <h3>By character</h3>
      <ul>
        <li v-for="id in CHARACTERS" :key="id">
          <NuxtLink :to="`/characters/${slugOfCharacter(id)}`" no-prefetch>{{
            CHARACTER_INFO[id].name
          }}</NuxtLink>
          <span class="muted">{{ CHARACTER_INFO[id].note }}</span>
        </li>
      </ul>
      <h3>Waiting for a second source</h3>
      <dl>
        <template v-for="item in PENDING" :key="item.name"
          ><dt>{{ item.name }}</dt>
          <dd class="muted">{{ item.reason }}</dd></template
        >
      </dl>
    </div>
  </main>
</template>

<style scoped lang="scss">
.catalogue {
  display: grid;
  grid-template-columns: 372px minmax(0, 1fr);
  height: 100%;
}
.list {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
  align-content: start;
  overflow-y: auto;
  padding: 18px 16px 40px;
  border-right: 1px solid var(--line);
  background: var(--surface);
}
section {
  display: grid;
  h2 {
    margin: 8px 0 4px;
    font-size: 16px;
    color: var(--muted);
  }
}
.item {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
  padding: 7px 10px;
  border-bottom: 1px solid var(--line);
  color: inherit;
  text-decoration: none;
  &:hover {
    background: var(--raised);
  }
  small {
    display: block;
    font: 500 14px/1.3 var(--condensed);
    color: var(--muted);
  }
}
.level {
  display: flex;
  gap: 3px;
  i {
    width: 5px;
    height: 12px;
    border-radius: 1px;
    background: var(--line-strong);
    &.is-on {
      background: var(--text);
    }
  }
}
.pane {
  overflow-y: auto;
  padding: 22px 28px 60px;
  > * {
    max-width: 840px;
  }
  h3 {
    margin: 24px 0 8px;
  }
  li {
    padding: 4px 0;
  }
  p {
    margin-top: 8px;
  }
}
dt {
  font-weight: 500;
  margin-top: 8px;
}
dd {
  font-size: 14px;
}
@media (max-width: 900px) {
  .catalogue {
    grid-template-columns: minmax(0, 1fr);
    height: auto;
  }
  .list {
    border-right: 0;
    border-bottom: 1px solid var(--line);
  }
  .pane {
    padding: 18px 16px 48px;
  }
}
</style>
