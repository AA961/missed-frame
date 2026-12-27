<template>
  <span class="brand-mark">
    <svg viewBox="0 0 44 28" aria-hidden="true">
      <path class="mint" d="M16 1h9L9.5 27H0zM30.500 1h9.500L24.500 27H15z" />
      <path class="ivory" d="M37 11.500 44 21v6H28z" />
    </svg>
    <span>Tekken <em>Execution Lab</em></span>
  </span>
</template>

<style scoped lang="scss">
.brand-mark {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: var(--ivory);
  font: 700 26px/1 var(--condensed);
  white-space: nowrap;
  em {
    font-style: normal;
    color: var(--mint);
  }
}
svg {
  flex: none;
  width: 44px;
  height: 28px;
}
.mint {
  fill: var(--mint);
}
.ivory {
  fill: var(--ivory);
}
@media (max-width: 760px) {
  .brand-mark {
    gap: 7px;
    font-size: 21px;
  }
  svg {
    width: 34px;
    height: 22px;
  }
}
</style>
