<script setup lang="ts">
import LuIcon from '../icon/LuIcon.vue'
import type { LuIconName } from '../../../dist/utils/icons.js'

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
  items: readonly LuMenuItem[]
}

const {
  mode = 'vertical',
  groups = [],
  items = [],
  activeHref = '',
  ariaLabel = '导航菜单',
} = defineProps<{
  mode?: 'vertical' | 'horizontal'
  groups?: readonly LuMenuGroup[]
  items?: readonly LuMenuItem[]
  activeHref?: string
  ariaLabel?: string
}>()
</script>

<template>
  <nav class="lu-menu" :class="`lu-menu--${mode}`" :aria-label="ariaLabel">
    <div
      v-for="group in groups.length > 0 ? groups : items.length > 0 ? [{ title: '', items }] : []"
      class="lu-menu-group"
    >
      <div v-if="mode === 'vertical' && group.title" class="lu-menu-group-title">
        {{ group.title }}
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
  </nav>
</template>

<style scoped>
.lu-menu {
  box-sizing: border-box;
  font-size: var(--lu-menu-font-size, 14px);
  line-height: 1.45;
  color: var(--ui-dark, #4c5161);
}

.lu-menu--vertical {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.lu-menu-group-title {
  margin-bottom: 6px;
  padding-left: 12px;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: var(--ui-heading, #1e2433);
}

.lu-menu-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.lu-menu--vertical .lu-menu-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  border-left: 1px solid var(--ui-light-border, #ededef);
}

.lu-menu--horizontal {
  display: flex;
  align-items: center;
  gap: 4px;
  overflow-x: auto;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }
}

.lu-menu--horizontal .lu-menu-group {
  display: flex;
  align-items: center;
}

.lu-menu--horizontal .lu-menu-list {
  display: flex;
  align-items: center;
  gap: 4px;
}

.lu-menu-item {
  min-width: 0;
}

.lu-menu-link {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 12px;
  border-radius: var(--lu-menu-radius, var(--ui-radius, 4px));
  color: var(--ui-gray, #767f90);
  text-decoration: none;
  white-space: nowrap;
  transition:
    color var(--ui-animate-time, 0.2s) ease,
    background-color var(--ui-animate-time, 0.2s) ease;

  &:hover:not(.lu-menu-link--disabled) {
    color: var(--ui-heading, #1e2433);
    background-color: var(--ui-list-hover, #f0f7ff);
  }

  &:focus-visible {
    outline: 2px solid var(--ui-blue, #2a80eb);
    outline-offset: -2px;
  }
}

.lu-menu--vertical .lu-menu-link {
  margin-left: -1px;
  border-top-left-radius: 0;
  border-bottom-left-radius: 0;

  &::before {
    content: '';
    position: absolute;
    left: 0;
    top: 6px;
    bottom: 6px;
    width: 2px;
    border-radius: 2px;
    background-color: transparent;
    transition: background-color var(--ui-animate-time, 0.2s) ease;
  }
}

.lu-menu--vertical .lu-menu-link--active {
  color: var(--ui-blue, #2a80eb);
  font-weight: 600;
  background-color: var(
    --ui-list-selected,
    color-mix(in srgb, var(--ui-blue, #2a80eb) 12%, transparent)
  );

  &::before {
    background-color: var(--ui-blue, #2a80eb);
  }

  &:hover:not(.lu-menu-link--disabled) {
    color: var(--ui-blue, #2a80eb);
    background-color: var(
      --ui-list-selected,
      color-mix(in srgb, var(--ui-blue, #2a80eb) 12%, transparent)
    );
  }
}

.lu-menu--horizontal .lu-menu-link {
  padding: 8px 12px;

  &::after {
    content: '';
    position: absolute;
    left: 12px;
    right: 12px;
    bottom: 0;
    height: 2px;
    border-radius: 2px;
    background-color: transparent;
    transition: background-color var(--ui-animate-time, 0.2s) ease;
  }
}

.lu-menu--horizontal .lu-menu-link--active {
  color: var(--ui-blue, #2a80eb);
  font-weight: 600;

  &::after {
    background-color: var(--ui-blue, #2a80eb);
  }
}

.lu-menu-link--disabled {
  color: var(--ui-disabled, #ccd0d7);
  cursor: not-allowed;
}

.lu-menu-icon {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
}

.lu-menu-label {
  overflow: hidden;
  text-overflow: ellipsis;
}

.lu-menu-badge {
  margin-left: auto;
  padding: 1px 6px;
  border-radius: 999px;
  background-color: var(--ui-light, #f7f9fa);
  border: 1px solid var(--ui-light-border, #ededef);
  font-size: 12px;
  font-weight: 500;
  line-height: 1.4;
  color: var(--ui-gray, #767f90);
  flex-shrink: 0;
}

.lu-menu-link--active .lu-menu-badge {
  color: var(--ui-blue, #2a80eb);
  border-color: color-mix(in srgb, var(--ui-blue, #2a80eb) 30%, transparent);
  background-color: var(--ui-white, #ffffff);
}

.lu-menu--vertical .lu-menu-badge {
  padding: 0;
  border: 0;
  border-radius: 0;
  background-color: transparent;
  font-size: 12px;
  font-weight: 400;
  color: var(--ui-dark-gray, #a2a9b6);
  flex-shrink: 0;
}

.lu-menu--vertical
  .lu-menu-link:hover:not(.lu-menu-link--disabled, .lu-menu-link--active)
  .lu-menu-badge {
  color: var(--ui-gray, #767f90);
}

.lu-menu--vertical .lu-menu-link--active .lu-menu-badge {
  color: color-mix(in srgb, var(--ui-blue, #2a80eb) 78%, var(--ui-gray, #767f90));
  border-color: transparent;
  background-color: transparent;
}

.lu-menu-ext {
  display: inline-flex;
  align-items: center;
  opacity: 0.65;
  flex-shrink: 0;
}
</style>
