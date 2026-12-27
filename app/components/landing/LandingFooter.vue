<script setup lang="ts">
import BrandMark from "./BrandMark.vue";

const COLUMNS = [
  {
    name: "Practice",
    links: [
      { name: "Techniques", to: "/techniques" },
      { name: "Controller Lab", to: "/controller-lab" },
      { name: "Challenges", to: "/challenges" },
    ],
  },
  {
    name: "Learn",
    links: [
      { name: "Korean Backdash", to: "/techniques/korean-backdash" },
      { name: "Wavedash", to: "/techniques/wavedash" },
      { name: "Electrics", to: "/techniques/electric-wind-god-fist" },
      { name: "Characters", to: "/characters" },
      { name: "Mechanics and limits", to: "/mechanics" },
    ],
  },
  {
    name: "Your lab",
    links: [
      { name: "Replays", to: "/replays" },
      { name: "Progress", to: "/analytics" },
      { name: "Settings", to: "/settings" },
    ],
  },
];
</script>

<template>
  <footer class="foot wrap">
    <BrandMark class="mark" />
    <nav v-for="column in COLUMNS" :key="column.name" :aria-label="column.name">
      <p>{{ column.name }}</p>
      <NuxtLink
        v-for="link in column.links"
        :key="link.to"
        :to="link.to"
        no-prefetch
        >{{ link.name }}</NuxtLink
      >
    </nav>
    <div class="end">
      <small
        >Independent training tool. Tekken is a trademark of Bandai Namco
        Entertainment. No affiliation or endorsement.</small
      ><a href="#top">Back to top ↑</a>
    </div>
  </footer>
</template>

<style scoped lang="scss">
.foot {
  display: grid;
  grid-template-columns: minmax(0, 1.9fr) repeat(3, minmax(0, 1fr));
  gap: 40px 20px;
  padding-block: 52px 30px;
}
nav {
  display: grid;
  align-content: start;
  gap: 2px;
  p {
    margin-bottom: 6px;
    color: var(--ivory);
    font: 600 16px/1.3 var(--body);
  }
  a {
    display: inline-flex;
    align-items: center;
    justify-self: start;
    min-height: 30px;
    color: var(--muted);
    font-size: 15px;
    text-decoration: none;
    &:hover {
      color: var(--mint);
      text-decoration: underline;
    }
  }
}
.end {
  grid-column: 1 / -1;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px 24px;
  padding-top: 18px;
  border-top: 1px solid var(--line);
  color: var(--muted);
  font-size: 13px;
  small {
    font-size: inherit;
  }
  a {
    display: inline-flex;
    align-items: center;
    min-height: 28px;
    color: inherit;
    text-decoration: none;
    &:hover {
      color: var(--mint);
    }
  }
}
@media (max-width: 960px) {
  .foot {
    grid-template-columns: repeat(3, auto);
    justify-content: space-between;
    gap: 26px 16px;
    padding-block: 32px 28px;
  }
  .mark {
    grid-column: 1 / -1;
  }
  nav a {
    font-size: 14px;
    min-height: 34px;
  }
  .end {
    display: grid;
    padding-top: 22px;
  }
}
@media (max-width: 380px) {
  .foot {
    grid-template-columns: repeat(2, auto);
  }
}
</style>
