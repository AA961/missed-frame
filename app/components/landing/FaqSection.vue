<script setup lang="ts"></script>

<template>
  <section id="faq" class="faq wrap" aria-labelledby="faq-title">
    <div>
      <h2 id="faq-title">Before you start</h2>
      <p>What the trainer measures, how it works and what you need to play.</p>
    </div>
    <div class="list">
      <details open>
        <summary>How accurate is the timing?</summary>
        <p>
          The trainer uses a 60 Hz simulation. Each frame lasts about 16.67 ms.
          Browser and controller delays can differ from the game, so use the
          feedback to practise timing and confirm your results in-game.
          <NuxtLink to="/mechanics" no-prefetch>Mechanics and limits</NuxtLink>
          says where every number comes from.
        </p>
      </details>
      <details>
        <summary>Can I customise my key bindings?</summary>
        <p>
          Yes. <NuxtLink to="/settings" no-prefetch>Settings</NuxtLink> has your
          own profiles for directions, attacks and shortcuts. Every hint, key
          cap and replay then uses your keys, on this page too.
        </p>
      </details>
      <details>
        <summary>Can I practise on the P2 side?</summary>
        <p>
          Yes. Switch sides at any time. Forward and back swap, and the
          notation, the key names and the fighter turn with them.
        </p>
      </details>
      <details>
        <summary>
          Does it support arcade sticks and leverless controllers?
        </summary>
        <p>
          Yes. Pads, arcade sticks and leverless boxes are read directly when
          your browser sees them as a controller. A box that works as a keyboard
          is read as one. The
          <NuxtLink to="/controller-lab" no-prefetch>Controller Lab</NuxtLink>
          shows the fingers for each layout.
        </p>
      </details>
      <details>
        <summary>Can I train without the timing guide?</summary>
        <p>
          Yes. Guidance and timing checks have separate switches. With timing
          checks off, the trainer only looks at the order of your inputs, so you
          can learn the motion at your own pace.
        </p>
      </details>
      <details>
        <summary>Is this an official Tekken product?</summary>
        <p>
          No. It is an independent training tool made by a fan. Zaid and Sora
          are original characters of this site. Bandai Namco Entertainment has
          not made, checked or endorsed it.
        </p>
      </details>
    </div>
  </section>
</template>

<style scoped lang="scss">
.faq {
  display: grid;
  grid-template-columns: minmax(0, 0.95fr) minmax(0, 1.6fr);
  gap: 28px clamp(40px, 5vw, 72px);
  padding-block: 64px;
  h2 {
    margin: 0 0 14px;
  }
}
.list {
  border-top: 1px solid var(--line-strong);
}
details {
  border-bottom: 1px solid var(--line-strong);
  p {
    max-width: 40em;
    padding: 0 40px 24px 0;
    font-size: 17px;
    line-height: 1.55;
  }
  a {
    color: var(--mint);
  }
}
summary {
  position: relative;
  display: flex;
  align-items: center;
  min-height: 63px;
  padding: 14px 44px 14px 0;
  color: var(--ivory);
  font: 600 19px/1.3 var(--body);
  list-style: none;
  cursor: pointer;
  &::-webkit-details-marker {
    display: none;
  }
  &::before,
  &::after {
    content: "";
    position: absolute;
    right: 1px;
    top: 50%;
    width: 11px;
    height: 2px;
    margin-top: -1px;
    background: var(--mint);
  }
  &::after {
    transform: rotate(90deg);
  }
  &:hover {
    color: var(--mint);
  }
  [open] > &::after {
    display: none;
  }
}
@media (max-width: 960px) {
  .faq {
    grid-template-columns: minmax(0, 1fr);
    h2 {
      max-width: none;
    }
  }
}
@media (max-width: 760px) {
  .faq {
    padding-block: 46px;
    h2 {
      margin: 0 0 14px;
    }
  }
  summary {
    min-height: 61px;
    font-size: 17px;
  }
  details p {
    padding-right: 24px;
    font-size: 15.5px;
  }
}
</style>
