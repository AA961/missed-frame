<script setup lang="ts">
import LandingLink from "./LandingLink.vue";

/** Each step opens the part of the trainer that does it. */
const STEPS = [
  {
    name: "Learn the motion",
    text: "Step through the inputs one at a time.",
    to: "/practice?mode=learn",
  },
  {
    name: "Follow the cues",
    text: "Match each press to the timing guide.",
    to: "/practice?mode=follow",
  },
  {
    name: "Find your rhythm",
    text: "Hide the guide and repeat by feel.",
    to: "/practice?mode=shadow",
  },
  {
    name: "Review mistakes",
    text: "Slow the replay down and spot the gap.",
    to: "/replays",
  },
  {
    name: "Track progress",
    text: "Compare your timing across sessions.",
    to: "/analytics",
  },
];
const FACTS = [
  {
    name: "Runs in your browser",
    text: "Nothing to install and no account.",
    icon: "M2 3h18v12H2zM8 19h6M11 15v4",
  },
  {
    name: "Offline after setup",
    text: "One visit to the trainer stores it on this device.",
    icon: "M11 2v11M6.500 9 11 13.500 15.500 9M2 13v6h18v-6",
  },
  {
    name: "Progress saved locally",
    text: "It stays in this browser until you clear it.",
    icon: "M3 9h16v11H3zM7 9V6a4 4 0 0 1 8 0v3M11 13v3",
  },
];
</script>

<template>
  <div>
    <section class="plan wrap" aria-labelledby="plan-title">
      <h2 id="plan-title">First clean, then fast</h2>
      <ol>
        <li v-for="(step, index) in STEPS" :key="step.name">
          <small aria-hidden="true">{{ index + 1 }}</small>
          <h3>
            <NuxtLink :to="step.to" no-prefetch>{{ step.name }}</NuxtLink>
          </h3>
          <p>{{ step.text }}</p>
        </li>
      </ol>
      <LandingLink to="/challenges" class="go"
        >Start a training session</LandingLink
      >
    </section>
    <ul class="facts wrap">
      <li v-for="fact in FACTS" :key="fact.name">
        <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
          <path :d="fact.icon" /></svg
        ><span
          ><b>{{ fact.name }}</b
          ><small>{{ fact.text }}</small></span
        >
      </li>
    </ul>
  </div>
</template>

<style scoped lang="scss">
.plan {
  padding-block: 64px 56px;
  background: var(--raised);
  --line: var(--line-strong);
  h2 {
    margin: 0 0 28px;
  }
}
ol {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 29px;
}
li {
  h3 {
    margin: 14px 0 6px;
    font: 600 21px/1.3 var(--body);
    a {
      color: inherit;
      text-decoration: none;
      &:hover {
        text-decoration: underline;
        text-underline-offset: 5px;
      }
    }
  }
  p {
    font-size: 16.5px;
  }
}
ol li {
  position: relative;
  padding-top: 21px;
  border-top: 1px solid #8f4256;
  small {
    color: var(--mint);
    font: 600 16px/1.4 var(--condensed);
  }
  h3 a::after {
    content: "";
    position: absolute;
    inset: 0;
  }
}
.go {
  margin-top: 30px;
}
.facts {
  display: flex;
  justify-content: space-between;
  gap: 18px 40px;
  padding-block: 26px;
  padding-inline: calc(var(--side) + 5vw);
  border-bottom: 1px solid var(--line);
  background: var(--surface);
  li {
    display: flex;
    align-items: center;
    gap: 16px;
  }
  svg {
    flex: none;
    path {
      fill: none;
      stroke: var(--mint);
      stroke-width: 1.8;
    }
  }
  span {
    display: grid;
  }
  b {
    font-weight: 500;
    color: var(--text);
  }
  small {
    color: var(--muted);
    font-size: 14px;
    line-height: 1.4;
  }
}
@media (max-width: 1100px) {
  ol {
    grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
  }
  .facts {
    padding-inline: var(--side);
  }
}
@media (max-width: 760px) {
  .plan {
    padding-block: 46px 50px;
    h2 {
      margin: 0 0 20px;
    }
  }
  ol {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
    border-bottom: 0;
  }
  ol li {
    display: grid;
    grid-template-columns: 49px minmax(0, 1fr);
    padding: 13px 0 15px;
    small {
      grid-row: span 2;
      padding-top: 5px;
    }
    h3 {
      margin: 0 0 2px;
      font-size: 19px;
    }
    p {
      font-size: 15px;
    }
  }
  .go {
    margin-top: 18px;
  }
  .facts {
    display: grid;
    gap: 20px;
    padding-block: 28px;
  }
}
</style>
