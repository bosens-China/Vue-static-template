<script setup lang="ts">
import './LuMenu.css'
import LuIcon from '../icon/LuIcon.vue'
import type { LuIconName } from '../../../dist/utils/icons.js'

export type LuMenuVariant = 'default' | 'tree'

export interface LuMenuItem {
  label: string
  href: string
  active?: boolean
  badge?: string
  icon?: LuIconName
  external?: boolean
  disabled?: boolean
  prerender?: boolean | 'eager' | 'hover'
}

export interface LuMenuGroup {
  title?: string
  open?: boolean
  count?: number
  items: readonly LuMenuItem[]
}

const {
  mode = 'vertical',
  variant = 'default',
  collapsible = false,
  defaultOpen = true,
  showCount = false,
  groups = [],
  items = [],
  activeHref = '',
  ariaLabel = '导航菜单',
} = defineProps<{
  mode?: 'vertical' | 'horizontal'
  variant?: LuMenuVariant
  collapsible?: boolean
  defaultOpen?: boolean
  showCount?: boolean
  groups?: readonly LuMenuGroup[]
  items?: readonly LuMenuItem[]
  activeHref?: string
  ariaLabel?: string
}>()

const normalizedGroups: readonly LuMenuGroup[] =
  groups.length > 0 ? groups : items.length > 0 ? [{ title: '', items }] : []
</script>

<template>
  <nav
    class="lu-menu"
    :class="[`lu-menu--${mode}`, variant === 'tree' ? 'lu-menu--tree' : '']"
    :aria-label="ariaLabel"
  >
    <template v-for="group in normalizedGroups">
      <details
        v-if="mode === 'vertical' && collapsible && group.title"
        class="lu-menu-group lu-menu-group--collapsible"
        :open="
          (group.open !== undefined
            ? group.open
            : defaultOpen ||
              group.items.some(
                (item) => item.active || (activeHref !== '' && item.href === activeHref),
              )) || undefined
        "
      >
        <summary class="lu-menu-group-summary">
          <span class="lu-menu-group-summary-title">{{ group.title }}</span>
          <span class="lu-menu-group-meta">
            <span v-if="showCount" class="lu-menu-group-count">{{
              group.count ?? group.items.length
            }}</span>
            <span class="lu-menu-group-chevron" aria-hidden="true">
              <LuIcon name="chevron-right" :size="12" />
            </span>
          </span>
        </summary>
        <ul class="lu-menu-list">
          <li v-for="item in group.items" class="lu-menu-item">
            <span
              v-if="item.disabled"
              class="lu-menu-link lu-menu-link--disabled"
              aria-disabled="true"
            >
              <span v-if="item.icon" class="lu-menu-icon" aria-hidden="true">
                <LuIcon :name="item.icon" :size="15" />
              </span>
              <span class="lu-menu-label">{{ item.label }}</span>
              <span v-if="item.badge" class="lu-menu-badge">{{ item.badge }}</span>
            </span>
            <a
              v-else
              :href="item.href"
              :target="item.external ? '_blank' : undefined"
              :rel="item.external ? 'noopener noreferrer' : undefined"
              :data-prerender="
                item.prerender === true || item.prerender === 'eager'
                  ? 'eager'
                  : item.prerender === 'hover'
                    ? 'hover'
                    : undefined
              "
              :aria-current="
                item.active || (activeHref !== '' && item.href === activeHref) ? 'page' : undefined
              "
              class="lu-menu-link"
              :class="[
                item.active || (activeHref !== '' && item.href === activeHref)
                  ? 'lu-menu-link--active'
                  : '',
              ]"
            >
              <span v-if="item.icon" class="lu-menu-icon" aria-hidden="true">
                <LuIcon :name="item.icon" :size="15" />
              </span>
              <span class="lu-menu-label">{{ item.label }}</span>
              <span v-if="item.badge" class="lu-menu-badge">{{ item.badge }}</span>
              <span v-if="item.external" class="lu-menu-ext" aria-hidden="true">
                <LuIcon name="external-link" :size="12" />
              </span>
            </a>
          </li>
        </ul>
      </details>
      <div v-else class="lu-menu-group">
        <div v-if="mode === 'vertical' && group.title" class="lu-menu-group-title">
          <span class="lu-menu-group-title-text">{{ group.title }}</span>
          <span v-if="showCount" class="lu-menu-group-count">{{
            group.count ?? group.items.length
          }}</span>
        </div>
        <ul class="lu-menu-list">
          <li v-for="item in group.items" class="lu-menu-item">
            <span
              v-if="item.disabled"
              class="lu-menu-link lu-menu-link--disabled"
              aria-disabled="true"
            >
              <span v-if="item.icon" class="lu-menu-icon" aria-hidden="true">
                <LuIcon :name="item.icon" :size="15" />
              </span>
              <span class="lu-menu-label">{{ item.label }}</span>
              <span v-if="item.badge" class="lu-menu-badge">{{ item.badge }}</span>
            </span>
            <a
              v-else
              :href="item.href"
              :target="item.external ? '_blank' : undefined"
              :rel="item.external ? 'noopener noreferrer' : undefined"
              :data-prerender="
                item.prerender === true || item.prerender === 'eager'
                  ? 'eager'
                  : item.prerender === 'hover'
                    ? 'hover'
                    : undefined
              "
              :aria-current="
                item.active || (activeHref !== '' && item.href === activeHref) ? 'page' : undefined
              "
              class="lu-menu-link"
              :class="[
                item.active || (activeHref !== '' && item.href === activeHref)
                  ? 'lu-menu-link--active'
                  : '',
              ]"
            >
              <span v-if="item.icon" class="lu-menu-icon" aria-hidden="true">
                <LuIcon :name="item.icon" :size="15" />
              </span>
              <span class="lu-menu-label">{{ item.label }}</span>
              <span v-if="item.badge" class="lu-menu-badge">{{ item.badge }}</span>
              <span v-if="item.external" class="lu-menu-ext" aria-hidden="true">
                <LuIcon name="external-link" :size="12" />
              </span>
            </a>
          </li>
        </ul>
      </div>
    </template>
  </nav>
</template>
