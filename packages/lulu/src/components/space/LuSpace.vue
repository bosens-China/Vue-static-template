<script setup lang="ts">
const {
  direction = 'horizontal',
  size,
  align,
  justify = 'start',
  wrap,
  block,
} = defineProps<{
  direction?: 'horizontal' | 'vertical'
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | number | string
  align?: 'start' | 'center' | 'end' | 'stretch' | 'baseline'
  justify?: 'start' | 'center' | 'end' | 'between' | 'around'
  wrap?: boolean
  block?: boolean
}>()

defineSlots<{
  default?: () => unknown
}>()

const SIZE_TOKENS: Record<'xs' | 'sm' | 'md' | 'lg' | 'xl', string> = {
  xs: 'var(--ui-space-xs, 4px)',
  sm: 'var(--ui-space-sm, 8px)',
  md: 'var(--ui-space-md, var(--ui-space, 12px))',
  lg: 'var(--ui-space-lg, 18px)',
  xl: 'var(--ui-space-xl, 24px)',
}
</script>

<template>
  <div
    class="lu-space"
    :class="[
      `lu-space--${direction}`,
      `lu-space--align-${align ?? (direction === 'vertical' ? 'stretch' : 'center')}`,
      `lu-space--justify-${justify}`,
      (wrap ?? direction === 'horizontal') ? 'lu-space--wrap' : '',
      (block ?? direction === 'vertical') ? 'lu-space--block' : '',
    ]"
    :style="
      size === undefined
        ? undefined
        : `gap: ${
            typeof size === 'number'
              ? `${size}px`
              : size === 'xs' || size === 'sm' || size === 'md' || size === 'lg' || size === 'xl'
                ? SIZE_TOKENS[size]
                : size
          }`
    "
  >
    <slot />
  </div>
</template>

<style scoped>
.lu-space {
  display: inline-flex;
  gap: var(--ui-space, 12px);
}

.lu-space--block {
  display: flex;
  width: 100%;
}

.lu-space--horizontal {
  flex-direction: row;
}

.lu-space--vertical {
  flex-direction: column;
}

.lu-space--wrap {
  flex-wrap: wrap;
}

.lu-space--align-start {
  align-items: flex-start;
}
.lu-space--align-center {
  align-items: center;
}
.lu-space--align-end {
  align-items: flex-end;
}
.lu-space--align-stretch {
  align-items: stretch;
}
.lu-space--align-baseline {
  align-items: baseline;
}

.lu-space--justify-start {
  justify-content: flex-start;
}
.lu-space--justify-center {
  justify-content: center;
}
.lu-space--justify-end {
  justify-content: flex-end;
}
.lu-space--justify-between {
  justify-content: space-between;
}
.lu-space--justify-around {
  justify-content: space-around;
}
</style>
