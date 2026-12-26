<script setup lang="ts">
const {
  size = 'lg',
  padding = 'md',
  as = 'div',
} = defineProps<{
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'full'
  padding?: 'none' | 'sm' | 'md' | 'lg'
  as?: 'div' | 'section' | 'main' | 'article'
}>()

defineSlots<{
  default?: () => unknown
}>()
</script>

<template>
  <main
    v-if="as === 'main'"
    class="lu-container"
    :class="[`lu-container--${size}`, `lu-container--pad-${padding}`]"
  >
    <slot />
  </main>
  <section
    v-else-if="as === 'section'"
    class="lu-container"
    :class="[`lu-container--${size}`, `lu-container--pad-${padding}`]"
  >
    <slot />
  </section>
  <article
    v-else-if="as === 'article'"
    class="lu-container"
    :class="[`lu-container--${size}`, `lu-container--pad-${padding}`]"
  >
    <slot />
  </article>
  <div
    v-else
    class="lu-container"
    :class="[`lu-container--${size}`, `lu-container--pad-${padding}`]"
  >
    <slot />
  </div>
</template>

<style scoped>
.lu-container {
  box-sizing: border-box;
  width: 100%;
  margin-inline: auto;
  max-width: var(--lu-container-max-width, 1200px);
}

.lu-container--sm {
  --lu-container-max-width: 680px;
}

.lu-container--md {
  --lu-container-max-width: 960px;
}

.lu-container--lg {
  --lu-container-max-width: 1200px;
}

.lu-container--xl {
  --lu-container-max-width: 1440px;
}

.lu-container--full {
  --lu-container-max-width: 100%;
}

.lu-container--pad-none {
  padding-inline: 0;
}

.lu-container--pad-sm {
  padding-inline: var(--lu-container-padding, 16px);
}

.lu-container--pad-md {
  padding-inline: var(--lu-container-padding, 24px);
}

.lu-container--pad-lg {
  padding-inline: var(--lu-container-padding, 32px);
}

@media (max-width: 640px) {
  .lu-container--pad-sm,
  .lu-container--pad-md,
  .lu-container--pad-lg {
    padding-inline: var(--lu-container-padding-mobile, 16px);
  }
}
</style>
