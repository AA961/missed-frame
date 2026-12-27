<script setup lang="ts">
import { RouterLink, useRouter } from "vue-router";
import { MENU, PAGE_ROUTES } from "@/utilities/pages";

/** The menu above every page. It knows nothing about the trainer, so public pages can be written on the server with it. */
const router = useRouter();
/** The single HTML file has no start page. */
const hasHome = router.resolve("/").matched.length > 0;
</script>

<template>
  <header class="nav">
    <component
      :is="hasHome ? RouterLink : 'span'"
      class="brand"
      :to="hasHome ? '/' : undefined"
      ><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M13.5 2 4 14h6l-1.5 8L19 9.5h-6.5z" fill="currentColor" /></svg
      ><span>Execution Lab</span></component
    >
    <nav aria-label="Main">
      <RouterLink
        v-for="item in MENU"
        :key="item.id"
        :to="PAGE_ROUTES[item.id]"
        >{{ item.name }}</RouterLink
      >
    </nav>
    <slot />
  </header>
</template>

<style scoped lang="scss">
.nav {
  display: flex;
  align-items: center;
  gap: 14px;
  height: 46px;
  padding: 0 14px;
  border-bottom: 1px solid var(--line);
  background: var(--bg);
}
.brand {
  display: flex;
  align-items: center;
  gap: 7px;
  font: 700 19px/1 var(--condensed);
  white-space: nowrap;
  color: inherit;
  text-decoration: none;
  svg {
    color: var(--accent);
  }
}
nav {
  display: flex;
  height: 100%;
  margin-left: 8px;
  overflow-x: auto;
  scrollbar-width: none;
}
nav a {
  display: flex;
  align-items: center;
  height: 100%;
  padding: 0 13px;
  border: 0;
  border-bottom: 3px solid transparent;
  border-top: 3px solid transparent;
  background: none;
  color: var(--muted);
  font: 600 17px/1 var(--condensed);
  white-space: nowrap;
  text-decoration: none;
  &:hover {
    color: var(--text);
  }
  &[aria-current="page"] {
    color: var(--text);
    border-bottom-color: var(--accent);
  }
  &:focus-visible {
    outline-offset: -3px;
  }
}
@media (max-width: 860px) {
  .nav {
    gap: 6px;
    padding: 0 8px;
  }
  .brand {
    font-size: 0;
    gap: 0;
  }
  nav {
    margin: 0;
    flex: 1;
    a {
      padding: 0 9px;
    }
  }
}
// On a phone all pages fit once the layout list is gone. It is still in Settings, under Look.
@media (max-width: 480px) {
  .brand {
    display: none;
  }
  nav {
    justify-content: space-between;
    a {
      padding: 0 5px;
      font-size: 15px;
    }
  }
}
</style>
