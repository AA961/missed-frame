<script setup lang="ts">
import LandingFooter from "@/components/landing/LandingFooter.vue";
import LandingHeader from "@/components/landing/LandingHeader.vue";

// The page keeps its own colours in every theme, also behind its ends when it is pulled past them.
useHead({
  bodyAttrs: { class: "is-landing" },
  meta: [{ name: "theme-color", content: "#3b0d1a" }],
});
</script>

<template>
  <div id="top" class="landing">
    <a href="#content" class="skip">Skip to the content</a>
    <LandingHeader />
    <slot />
    <LandingFooter />
  </div>
</template>

<style lang="scss">
body.is-landing {
  background: #3b0d1a;
}
.landing {
  color-scheme: dark;
  --ink: #3b0d1a;
  --deep: #270811;
  --mint: #6fe3dc;
  --amber: #ffd98a;
  --coral: #ffb199;
  --ivory: #fbeee3;
  --bg: #3b0d1a;
  --surface: #270811;
  --raised: #56182a;
  --line: #56182a;
  --line-strong: #7d3345;
  --text: #fbeee3;
  --muted: #e3bcb5;
  --accent: #6fe3dc;
  --on-accent: #062826;
  /** Space beside the content: 22 px on a phone, 105 px at 1440, and more on a wide screen so lines stay readable. */
  --side: max(
    clamp(18px, 5.35vw, 22px),
    min(7.3vw, 105px),
    (100vw - 1400px) / 2
  );
  --button: 50px;
  background: var(--ink);
  color: var(--text);
  font: 400 18px/1.56 var(--body);
  overflow-x: clip;

  :is(h1, h2, h3) {
    color: inherit;
    font-weight: 700;
  }
  h2 {
    font: 700 clamp(36px, 3.5vw, 50px) / 1.1 var(--condensed);
    text-wrap: balance;
  }
  h2 .is-wrong {
    color: var(--coral);
  }
  p {
    color: var(--muted);
  }
  b,
  strong {
    color: var(--text);
    font-weight: 600;
  }
  button {
    background: none;
    border: 0;
    padding: 0;
    color: inherit;
  }
  :focus-visible {
    outline: 2px solid var(--mint);
    outline-offset: 3px;
  }
  ::selection {
    background: var(--mint);
    color: var(--on-accent);
  }
  section {
    scroll-margin-top: 72px;
  }
  .wrap {
    padding-inline: var(--side);
  }
  .skip {
    position: absolute;
    left: 12px;
    top: -60px;
    z-index: 20;
    padding: 10px 16px;
    background: var(--mint);
    color: var(--on-accent);
    &:focus {
      top: 12px;
    }
  }
  .round {
    display: inline-grid;
    place-items: center;
    flex: none;
    width: 34px;
    height: 34px;
    border: 1px solid var(--line-strong);
    border-radius: 50%;
    transition:
      border-color 120ms,
      color 120ms;
    &:hover {
      border-color: var(--mint);
      color: var(--mint);
    }
  }
}
@media (max-width: 760px) {
  .landing {
    --side: clamp(18px, 5.35vw, 22px);
    --button: 46px;
    font-size: 16px;
    h2 {
      font-size: 34px;
    }
  }
}
@media (prefers-reduced-motion: no-preference) {
  html:has(.landing) {
    scroll-behavior: smooth;
  }
}
</style>
