<script setup lang="ts">
import { usePublicPage } from "@/composables/usePublicPage";
import {
  CATEGORY_NAMES,
  CHARACTER_INFO,
  methodsFor,
  techniquesFor,
} from "@/techniques/library";
import { characterBySlug, slugOf, slugOfCharacter } from "@/techniques/slugs";
import { CATEGORIES } from "@/types/technique";
import { CONFIDENCE_NAMES } from "@/utilities/names";

const slug = String(useRoute().params.slug);
const id = characterBySlug(slug);
if (!id)
  throw createError({
    status: 404,
    statusText: "There is no character at this address.",
    fatal: true,
  });
if (slug !== slugOfCharacter(id))
  await navigateTo(`/characters/${slugOfCharacter(id)}`, {
    redirectCode: 301,
    replace: true,
  });

const { name, note } = CHARACTER_INFO[id];
const techniques = techniquesFor(id);
const groups = CATEGORIES.map((category) => ({
  category,
  name: CATEGORY_NAMES[category],
  items: techniques.filter((item) => item.category === category),
})).filter((group) => group.items.length);
const electric = techniques.find((item) => item.id === "ewgf");
const routes = electric ? methodsFor(electric, id) : [];
const practiceLink = {
  path: "/practice",
  query: {
    technique: electric ? slugOf(electric) : "korean-backdash",
    character: slugOfCharacter(id),
  },
};

usePublicPage({
  title: `${name} execution practice for Tekken 8 | Tekken Execution Lab`,
  description: `${note} ${techniques.length} Tekken 8 techniques to practise, with inputs and frame targets.`,
  trail: [
    { name: "Start", path: "/" },
    { name: "Characters", path: "/characters" },
    { name, path: `/characters/${slugOfCharacter(id)}` },
  ],
});
</script>

<template>
  <main class="page">
    <p class="label"><NuxtLink to="/characters">Characters</NuxtLink></p>
    <header class="page-head">
      <div>
        <h1>{{ name }}</h1>
        <p>{{ note }}</p>
      </div>
      <NuxtLink :to="practiceLink" no-prefetch class="btn is-primary"
        >Practise {{ electric ? electric.name : "Korean backdash" }}</NuxtLink
      >
    </header>
    <section v-if="routes.length">
      <h2>Ways to the electric</h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Method</th>
              <th>What to know</th>
              <th>How sure</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="route in routes" :key="route.id">
              <td>{{ route.name }}</td>
              <td>{{ route.note }}</td>
              <td>{{ CONFIDENCE_NAMES[route.confidence] }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
    <section v-for="group in groups" :key="group.category">
      <h2>{{ group.name }}</h2>
      <ul>
        <li v-for="item in group.items" :key="item.id">
          <NuxtLink :to="`/techniques/${slugOf(item)}`" no-prefetch>{{
            item.name
          }}</NuxtLink>
          <span class="muted">{{ item.abbr }}. {{ item.purpose }}</span>
        </li>
      </ul>
    </section>
  </main>
</template>

<style scoped lang="scss">
h2 {
  margin: 26px 0 8px;
}
li {
  padding: 3px 0;
}
.btn {
  text-decoration: none;
}
</style>
