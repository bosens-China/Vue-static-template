<script setup lang="ts">
const {
  cols = 3,
  smCols,
  mdCols,
  lgCols,
  minWidth = '',
  gap = 'md',
  align = 'stretch',
} = defineProps<{
  cols?: 1 | 2 | 3 | 4 | 5 | 6
  smCols?: 1 | 2 | 3 | 4 | 5 | 6
  mdCols?: 1 | 2 | 3 | 4 | 5 | 6
  lgCols?: 1 | 2 | 3 | 4 | 5 | 6
  minWidth?: string
  gap?: 'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  align?: 'stretch' | 'start' | 'center' | 'end'
}>()

defineSlots<{
  default?: () => unknown
}>()
</script>

<template>
  <div
    class="lu-grid"
    :class="[
      minWidth ? 'lu-grid--autofit' : 'lu-grid--cols',
      `lu-grid--gap-${gap}`,
      `lu-grid--align-${align}`,
    ]"
    :style="
      minWidth
        ? `--_grid-min-width: ${minWidth}`
        : `--_grid-cols: ${cols}; --_grid-lg-cols: ${lgCols ?? cols}; --_grid-md-cols: ${mdCols ?? (cols > 2 ? 2 : cols)}; --_grid-sm-cols: ${smCols ?? 1}`
    "
  >
    <slot />
  </div>
</template>

<style scoped>
.lu-grid {
  display: grid;
  width: 100%;
  box-sizing: border-box;
}

.lu-grid--cols {
  grid-template-columns: repeat(var(--_grid-lg-cols, var(--_grid-cols, 3)), minmax(0, 1fr));
}

.lu-grid--autofit {
  grid-template-columns: repeat(auto-fit, minmax(min(100%, var(--_grid-min-width, 260px)), 1fr));
}

.lu-grid--gap-none {
  gap: 0;
}
.lu-grid--gap-xs {
  gap: var(--lu-grid-gap, var(--ui-space-xs, 4px));
}
.lu-grid--gap-sm {
  gap: var(--lu-grid-gap, var(--ui-space-sm, 8px));
}
.lu-grid--gap-md {
  gap: var(--lu-grid-gap, var(--ui-space-md, var(--ui-space, 12px)));
}
.lu-grid--gap-lg {
  gap: var(--lu-grid-gap, var(--ui-space-lg, 18px));
}
.lu-grid--gap-xl {
  gap: var(--lu-grid-gap, var(--ui-space-xl, 24px));
}

.lu-grid--align-stretch {
  align-items: stretch;
}
.lu-grid--align-start {
  align-items: start;
}
.lu-grid--align-center {
  align-items: center;
}
.lu-grid--align-end {
  align-items: end;
}

@media (max-width: 1024px) {
  .lu-grid--cols {
    grid-template-columns: repeat(var(--_grid-md-cols, 2), minmax(0, 1fr));
  }
}

@media (max-width: 640px) {
  .lu-grid--cols {
    grid-template-columns: repeat(var(--_grid-sm-cols, 1), minmax(0, 1fr));
  }
}
</style>
