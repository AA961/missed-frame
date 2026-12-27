<script setup lang="ts">
import { usePublicPage } from "@/composables/usePublicPage";
import { CHARACTER_INFO, techniquesFor } from "@/techniques/library";
import { slugOfCharacter } from "@/techniques/slugs";
import { CHARACTERS } from "@/types/technique";

usePublicPage({
  title: "Tekken 8 characters you can train | Tekken Execution Lab",
  description:
    "Execution practice for Kazuya, Reina, Devil Jin, Jin and Heihachi, plus the movement every Tekken 8 fighter shares. See which electric inputs each of them has.",
  trail: [
    { name: "Start", path: "/" },
    { name: "Characters", path: "/characters" },
  ],
});
const rows = CHARACTERS.map((id) => ({
  id,
  ...CHARACTER_INFO[id],
  count: techniquesFor(id).length,
}));
</script>

<template>
  <main class="page">
    <h1>Characters</h1>
    <p class="muted lead">
      The trainer covers the fighters whose execution depends on crouch dashes
      and electrics, and the movement that all fighters share.
    </p>
    <ul>
      <li v-for="item in rows" :key="item.id">
        <h2>
          <NuxtLink :to="`/characters/${slugOfCharacter(item.id)}`">{{
            item.name
          }}</NuxtLink>
        </h2>
        <p>{{ item.note }}</p>
        <p class="label">{{ item.count }} techniques to practise</p>
      </li>
    </ul>
  </main>
</template>

<style scoped lang="scss">
.lead {
  margin: 6px 0 14px;
}
li {
  padding: 14px 0;
  border-top: 1px solid var(--line);
}
</style>
