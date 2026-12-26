<script setup lang="ts">
import './LuLayout.css'
import {
  buildSiderPersistHtml,
  deriveSiderViewTransitionIdent,
  sanitizeViewTransitionIdent,
} from '../../../dist/utils/layout.js'
import type { LuLayoutProps } from '../../../dist/types.js'

export type { LuLayoutProps }

const {
  siderWidth = '264px',
  siderPosition = 'left',
  headerOffset = '0px',
  maxWidth = '',
  stickyHeader = true,
  stickySider = true,
  bordered = true,
  minHeight = '',
  siderAriaLabel = '侧边导航',
  hideSiderOnMobile = false,
  mobileBreakpoint = 'lg',
  siderPersistKey = '',
  headerTransitionName = '',
} = defineProps<LuLayoutProps>()

defineSlots<{
  header?: () => unknown
  'sider-header'?: () => unknown
  sider?: () => unknown
  default?: () => unknown
  footer?: () => unknown
}>()

const siderPersistHtml = buildSiderPersistHtml(siderPersistKey)
</script>

<template>
  <div
    class="lu-layout"
    :class="[
      bordered ? 'lu-layout--bordered' : '',
      siderPosition === 'right' ? 'lu-layout--sider-right' : '',
      stickyHeader ? 'lu-layout--sticky-header' : '',
      stickySider ? 'lu-layout--sticky-sider' : '',
      maxWidth ? 'lu-layout--boxed' : '',
      hideSiderOnMobile ? 'lu-layout--hide-sider-mobile' : '',
      `lu-layout--mobile-${mobileBreakpoint}`,
      sanitizeViewTransitionIdent(headerTransitionName) ? 'lu-layout--vt-header' : '',
      deriveSiderViewTransitionIdent(siderPersistKey) ? 'lu-layout--vt-sider' : '',
    ]"
    :style="
      [
        `--_layout-sider-width: ${siderWidth}`,
        `--_layout-header-offset: ${headerOffset}`,
        maxWidth ? `--_layout-max-width: ${maxWidth}` : '',
        minHeight ? `min-height: ${minHeight}` : '',
        sanitizeViewTransitionIdent(headerTransitionName)
          ? `--_layout-header-vt: ${sanitizeViewTransitionIdent(headerTransitionName)}`
          : '',
        deriveSiderViewTransitionIdent(siderPersistKey)
          ? `--_layout-sider-vt: ${deriveSiderViewTransitionIdent(siderPersistKey)}`
          : '',
      ]
        .filter(Boolean)
        .join('; ')
    "
  >
    <header v-if="$slots.header" class="lu-layout-header"><slot name="header" /></header>

    <div class="lu-layout-body">
      <aside
        v-if="$slots.sider || $slots['sider-header']"
        class="lu-layout-sider"
        :aria-label="siderAriaLabel"
      >
        <div v-if="$slots['sider-header']" class="lu-layout-sider-header">
          <slot name="sider-header" />
        </div>
        <div v-if="$slots.sider" class="lu-layout-sider-scroll">
          <div class="lu-sider-in"><slot name="sider" /></div>
        </div>
      </aside>
      <span
        v-if="siderPersistHtml && ($slots.sider || $slots['sider-header'])"
        class="lu-layout-sider-restore"
        hidden
        v-html="siderPersistHtml"
      />
      <div class="lu-layout-main"><slot /></div>
    </div>

    <footer v-if="$slots.footer" class="lu-layout-footer"><slot name="footer" /></footer>
  </div>
</template>
