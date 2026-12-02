<template>
  <div class="block-round-page">
    <header class="block-round-page__head">
      <p class="block-round-page__eyebrow">
        {{ $t('blockRound.eyebrow') }}
      </p>
      <h1 class="block-round-page__title">
        {{ $t('blockRound.title') }}
      </h1>
      <p class="block-round-page__subtitle">
        {{ $t('blockRound.subtitle') }}
      </p>
    </header>
    <section class="block-round-page__panel">
      <BlockRound />
    </section>
  </div>
</template>

<script setup lang="ts">
import BlockRound from '@/widgets/block-round/BlockRound.vue';
</script>

<style lang="scss">
@use '@/shared/ui/styles/main' as *;

.block-round-page {
  display: grid;
  gap: size(2.5);
  min-width: 0;

  &__head,
  &__panel {
    @include dash-raised-surface(size(3));
    padding: size(2.5) size(2);

    @include sm {
      padding: size(3);
    }
  }

  &__head {
    display: grid;
    gap: size(0.75);
  }

  &__eyebrow {
    @include tpg-s5-bold;
    letter-spacing: 1.6px;
    text-transform: uppercase;
    color: theme-color('chart-accent');
  }

  &__title {
    @include tpg-h1;
    font-weight: 700;
    color: theme-color('content-primary');

    @include md {
      @include tpg-d2;
      font-weight: 700;
    }
  }

  &__subtitle {
    @include tpg-s3;
    color: theme-color('content-secondary');
    max-width: 68ch;
    line-height: 1.4;
  }
}
</style>
