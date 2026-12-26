<script setup lang="ts">
const {
  orientation = 'horizontal',
  variant = 'solid',
  align = 'center',
  label = '',
  spacing = 'md',
} = defineProps<{
  orientation?: 'horizontal' | 'vertical'
  variant?: 'solid' | 'dashed' | 'dotted'
  align?: 'left' | 'center' | 'right'
  label?: string
  spacing?: 'sm' | 'md' | 'lg'
}>()

defineSlots<{
  default?: () => unknown
}>()
</script>

<template>
  <span
    v-if="orientation === 'vertical'"
    role="separator"
    aria-orientation="vertical"
    class="lu-divider"
    :class="[
      `lu-divider--${orientation}`,
      `lu-divider--${variant}`,
      `lu-divider--align-${align}`,
      `lu-divider--space-${spacing}`,
    ]"
  ></span>
  <div
    v-else
    role="separator"
    aria-orientation="horizontal"
    class="lu-divider"
    :class="[
      `lu-divider--${orientation}`,
      `lu-divider--${variant}`,
      `lu-divider--align-${align}`,
      `lu-divider--space-${spacing}`,
    ]"
  >
    <span class="lu-divider-line lu-divider-line--start" aria-hidden="true"></span>
    <span class="lu-divider-label"
      ><slot><template v-if="label">{{ label }}</template></slot></span
    >
    <span class="lu-divider-line lu-divider-line--end" aria-hidden="true"></span>
  </div>
</template>

<style scoped>
.lu-divider--horizontal {
  display: flex;
  align-items: center;
  width: 100%;
  margin: var(--_divider-space, 18px) 0;
  color: var(--ui-gray, #767f90);
  font-size: 12.5px;
  line-height: 1.4;
}

.lu-divider--space-sm {
  --_divider-space: 10px;
}

.lu-divider--space-md {
  --_divider-space: 18px;
}

.lu-divider--space-lg {
  --_divider-space: 28px;
}

.lu-divider-line {
  flex: 1 1 auto;
  height: 0;
  border-top: 1px solid var(--ui-border, #d0d0d5);
}

.lu-divider--dashed .lu-divider-line {
  border-top-style: dashed;
}

.lu-divider--dotted .lu-divider-line {
  border-top-style: dotted;
}

.lu-divider-label {
  padding: 0 12px;
  white-space: nowrap;
  font-weight: 500;
  color: var(--ui-gray, #767f90);
}

.lu-divider-label:empty {
  display: none;
}

.lu-divider-label:empty + .lu-divider-line--end {
  display: none;
}

.lu-divider--align-left .lu-divider-line--start {
  flex: 0 0 20px;
}

.lu-divider--align-left:has(.lu-divider-label:empty) .lu-divider-line--start {
  flex: 1 1 auto;
}

.lu-divider--align-right .lu-divider-line--end {
  flex: 0 0 20px;
}

.lu-divider--vertical {
  display: inline-block;
  width: 0;
  height: 1em;
  margin: 0 8px;
  vertical-align: middle;
  border-left: 1px solid var(--ui-border, #d0d0d5);
}

.lu-divider--vertical.lu-divider--dashed {
  border-left-style: dashed;
}

.lu-divider--vertical.lu-divider--dotted {
  border-left-style: dotted;
}

.lu-divider--vertical.lu-divider--space-sm {
  margin: 0 4px;
}

.lu-divider--vertical.lu-divider--space-lg {
  margin: 0 14px;
}
</style>
