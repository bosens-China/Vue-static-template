<script setup lang="ts">
import { useTemplateRef, watchEffect } from 'vite-plugin-vue-static'
import LuIcon from '../icon/LuIcon.vue'
import {
  bindLuTocScrollSpy,
  normalizeTocItems,
  type LuTocInputItem,
} from '../../../dist/utils/toc.js'

const {
  items = [],
  title = '本页目录',
  activeOffset = 100,
  sticky = true,
  collapsibleOnMobile = true,
  syncHash = true,
  minDepth = 2,
  maxDepth = 3,
} = defineProps<{
  items?: readonly LuTocInputItem[]
  title?: string
  activeOffset?: number
  sticky?: boolean
  collapsibleOnMobile?: boolean
  syncHash?: boolean
  minDepth?: number
  maxDepth?: number
}>()

const tocRoot = useTemplateRef<HTMLElement>('tocRoot')

watchEffect((onCleanup) => {
  const el = tocRoot.value
  if (!el) {
    return
  }
  const cleanup = bindLuTocScrollSpy(el, {
    activeOffset,
    syncHash,
  })
  onCleanup(cleanup)
})
</script>

<template>
  <aside
    v-if="normalizeTocItems(items, { minDepth, maxDepth }).length > 0"
    ref="tocRoot"
    class="lu-toc"
    :class="[sticky ? 'lu-toc--sticky' : '', collapsibleOnMobile ? 'lu-toc--collapsible' : '']"
  >
    <details v-if="collapsibleOnMobile" class="lu-toc-mobile">
      <summary class="lu-toc-mobile-summary">
        <span class="lu-toc-mobile-label">
          <LuIcon name="list" :size="15" />
          <span>{{ title }}</span>
        </span>
        <span class="lu-toc-chevron" aria-hidden="true">
          <LuIcon name="chevron-down" :size="15" />
        </span>
      </summary>
      <nav :aria-label="title">
        <ul class="lu-toc-list lu-toc-list--mobile">
          <li
            v-for="(item, idx) in normalizeTocItems(items, { minDepth, maxDepth })"
            class="lu-toc-item"
          >
            <a
              :href="`#${item.id}`"
              :data-lu-toc-id="item.id"
              class="lu-toc-link"
              :class="[
                item.level === 3 ? 'lu-toc-link--sub' : '',
                idx === 0 ? 'lu-toc-link--active' : '',
              ]"
              :aria-current="idx === 0 ? 'location' : undefined"
            >
              {{ item.title }}
            </a>
          </li>
        </ul>
      </nav>
    </details>

    <nav class="lu-toc-desktop lu-toc-scroll" :aria-label="title">
      <div class="lu-toc-title">{{ title }}</div>
      <ul class="lu-toc-list">
        <li
          v-for="(item, idx) in normalizeTocItems(items, { minDepth, maxDepth })"
          class="lu-toc-item"
        >
          <a
            :href="`#${item.id}`"
            :data-lu-toc-id="item.id"
            class="lu-toc-link"
            :class="[
              item.level === 3 ? 'lu-toc-link--sub' : '',
              idx === 0 ? 'lu-toc-link--active' : '',
            ]"
            :aria-current="idx === 0 ? 'location' : undefined"
          >
            {{ item.title }}
          </a>
        </li>
      </ul>
    </nav>
  </aside>
</template>

<style scoped>
.lu-toc {
  box-sizing: border-box;
  width: var(--lu-toc-width, 200px);
  flex: 0 0 var(--lu-toc-width, 200px);
  color: var(--ui-dark, #4c5161);
}

.lu-toc--sticky {
  position: sticky;
  top: var(--lu-toc-top, calc(var(--site-header-height, 60px) + 28px));
  align-self: flex-start;
}

.lu-toc-desktop {
  max-height: var(--lu-toc-max-height, calc(100vh - var(--site-header-height, 60px) - 56px));
  overflow-y: auto;
  overscroll-behavior: contain;

  &::-webkit-scrollbar {
    width: var(--ui-scrollbar-size, 6px);
    height: var(--ui-scrollbar-size, 6px);
  }
  &::-webkit-scrollbar-button {
    display: none;
    width: 0;
    height: 0;
  }
  &::-webkit-scrollbar-track {
    background: var(--ui-scrollbar-track, transparent);
  }
  &::-webkit-scrollbar-thumb {
    border-radius: var(--ui-scrollbar-radius, 999px);
    background-color: var(--ui-scrollbar-thumb, rgba(24, 24, 27, 0.18));
  }
  &::-webkit-scrollbar-thumb:hover {
    background-color: var(--ui-scrollbar-thumb-hover, rgba(24, 24, 27, 0.34));
  }
  &::-webkit-scrollbar-corner {
    background: transparent;
  }
}

@supports not selector(::-webkit-scrollbar) {
  .lu-toc-desktop {
    scrollbar-width: thin;
    scrollbar-color: var(--ui-scrollbar-thumb, rgba(24, 24, 27, 0.18)) transparent;
  }
}

.lu-toc-title {
  margin-bottom: 10px;
  padding-left: 15px;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: var(--ui-heading, #1e2433);
}

.lu-toc-list {
  margin: 0 0 0 1px;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 2px;
  border-left: 1px solid var(--ui-light-border, #ededef);
}

.lu-toc-item {
  min-width: 0;
}

.lu-toc-link {
  position: relative;
  display: block;
  padding: 4px 8px 4px 14px;
  font-size: 13px;
  line-height: 1.45;
  color: var(--ui-gray, #767f90);
  text-decoration: none;
  white-space: normal;
  overflow-wrap: break-word;
  transition: color var(--ui-animate-time, 0.2s) ease;

  &::before {
    content: '';
    position: absolute;
    left: -1px;
    top: 4px;
    bottom: 4px;
    width: 2px;
    border-radius: 2px;
    background-color: transparent;
    transition: background-color var(--ui-animate-time, 0.2s) ease;
  }

  &:hover {
    color: var(--ui-blue, #2a80eb);
  }

  &:focus-visible {
    outline: 2px solid var(--ui-blue, #2a80eb);
    outline-offset: 2px;
    border-radius: 3px;
  }
}

.lu-toc-link--sub {
  padding-left: 26px;
  font-size: 12px;
}

.lu-toc-link--active {
  color: var(--ui-blue, #2a80eb);
  font-weight: 600;

  &::before {
    background-color: var(--ui-blue, #2a80eb);
  }
}

.lu-toc-mobile {
  display: none;
  border: 1px solid var(--ui-border, #d0d0d5);
  border-radius: var(--lu-toc-radius, calc(var(--ui-radius, 4px) + 2px));
  background-color: var(--ui-light, #f7f9fa);
}

.lu-toc-mobile-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 14px;
  list-style: none;
  cursor: pointer;
  user-select: none;
  font-size: 13px;
  font-weight: 600;
  color: var(--ui-heading, #1e2433);

  &::-webkit-details-marker {
    display: none;
  }

  &:focus-visible {
    outline: 2px solid var(--ui-blue, #2a80eb);
    outline-offset: -2px;
    border-radius: var(--lu-toc-radius, calc(var(--ui-radius, 4px) + 2px));
  }
}

.lu-toc-mobile-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.lu-toc-chevron {
  display: inline-flex;
  align-items: center;
  color: var(--ui-gray, #767f90);
  transition: transform var(--ui-animate-time, 0.2s) ease;
}

.lu-toc-mobile[open] > .lu-toc-mobile-summary .lu-toc-chevron {
  transform: rotate(180deg);
}

.lu-toc-list--mobile {
  margin: 0;
  padding: 4px 10px 10px 14px;
  border-left: 0;
  border-top: 1px solid var(--ui-light-border, #ededef);
}

@media (max-width: 1024px) {
  .lu-toc--collapsible {
    position: static;
    width: 100%;
    flex: none;
  }

  .lu-toc--collapsible .lu-toc-desktop {
    display: none;
  }

  .lu-toc--collapsible .lu-toc-mobile {
    display: block;
  }
}
</style>
