<template>
  <footer class="foot">
    <nav aria-label="More pages">
      <NuxtLink to="/techniques" no-prefetch>Techniques</NuxtLink
      ><NuxtLink to="/characters">Characters</NuxtLink
      ><NuxtLink to="/mechanics">Mechanics and limits</NuxtLink>
    </nav>
    <p class="label">
      Made by a fan for practice. Not connected to Bandai Namco.
    </p>
  </footer>
</template>

<style scoped>
.foot {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 10px 28px;
  max-width: 1180px;
  margin: 0 auto;
  padding: 20px 24px 40px;
  border-top: 1px solid var(--line);
}
nav {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 22px;
}
</style>
