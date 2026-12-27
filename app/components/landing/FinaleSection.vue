<script setup lang="ts">
import HeroBackdrop from "./HeroBackdrop.vue";
import LandingLink from "./LandingLink.vue";
</script>

<template>
  <section class="finale" aria-labelledby="finale-title">
    <HeroBackdrop class="hall" />
    <div class="words">
      <h2 id="finale-title">One more try</h2>
      <p>Pick up where you left off.</p>
      <LandingLink to="/practice" kind="button">Start practising</LandingLink>
    </div>
  </section>
</template>

<style scoped lang="scss">
.finale {
  position: relative;
  display: grid;
  place-items: center;
  padding: 72px 18px;
  border-bottom: 1px solid var(--line);
  overflow: hidden;
}
.hall {
  position: absolute;
  inset: 0;
}
.words {
  position: relative;
  display: grid;
  justify-items: center;
  padding: 26px 44px 32px;
  border-radius: 8px;
  background: var(--surface);
  text-align: center;
  p {
    margin: 6px 0 20px;
  }
}
</style>
