<script setup lang="ts">
import {
  serializeConfigStyle,
  type LuConfigDensity,
  type LuConfigMotion,
  type LuConfigTheme,
} from '../../../dist/utils/config.js'

const {
  theme = 'inherit',
  size,
  primaryColor = '',
  primaryHoverColor = '',
  successColor = '',
  warningColor = '',
  dangerColor = '',
  radius,
  componentHeight,
  fontSize,
  space,
  motion,
  scrollbarSize,
  zIndex,
  tokens,
  surface = false,
  tag = 'div',
} = defineProps<{
  theme?: LuConfigTheme
  size?: LuConfigDensity
  primaryColor?: string
  primaryHoverColor?: string
  successColor?: string
  warningColor?: string
  dangerColor?: string
  radius?: number | string
  componentHeight?: number | string
  fontSize?: number | string
  space?: number | string
  motion?: LuConfigMotion
  scrollbarSize?: number | string
  zIndex?: number
  tokens?: Record<string, string | number>
  surface?: boolean
  tag?: 'div' | 'section'
}>()

defineSlots<{
  default?: () => unknown
}>()
</script>

<template>
  <section
    v-if="tag === 'section'"
    class="lu-config-provider"
    :class="surface || theme !== 'inherit' ? 'lu-config-provider--surface' : undefined"
    :data-lu-theme="theme === 'inherit' ? undefined : theme"
    :style="
      serializeConfigStyle({
        theme,
        size,
        primaryColor: primaryColor || undefined,
        primaryHoverColor: primaryHoverColor || undefined,
        successColor: successColor || undefined,
        warningColor: warningColor || undefined,
        dangerColor: dangerColor || undefined,
        radius,
        componentHeight,
        fontSize,
        space,
        motion,
        scrollbarSize,
        zIndex,
        tokens,
      })
    "
  >
    <slot />
  </section>
  <div
    v-else
    class="lu-config-provider"
    :class="surface || theme !== 'inherit' ? 'lu-config-provider--surface' : undefined"
    :data-lu-theme="theme === 'inherit' ? undefined : theme"
    :style="
      serializeConfigStyle({
        theme,
        size,
        primaryColor: primaryColor || undefined,
        primaryHoverColor: primaryHoverColor || undefined,
        successColor: successColor || undefined,
        warningColor: warningColor || undefined,
        dangerColor: dangerColor || undefined,
        radius,
        componentHeight,
        fontSize,
        space,
        motion,
        scrollbarSize,
        zIndex,
        tokens,
      })
    "
  >
    <slot />
  </div>
</template>

<style scoped>
.lu-config-provider {
  display: block;
  font-family: var(--ui-font-sans, system-ui, -apple-system, sans-serif);
}

.lu-config-provider--surface {
  background-color: var(--ui-page-bg, #ffffff);
  color: var(--ui-dark, #4c5161);
}
</style>
