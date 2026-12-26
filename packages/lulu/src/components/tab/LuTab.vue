<script setup lang="ts">
import { ref, useId, useTemplateRef, watch } from 'vite-plugin-vue-static'
import type { LuTabItem } from '../../../dist/types.js'

export type { LuTabItem }

const {
  items = [
    { key: 'tab1', label: '概览' },
    { key: 'tab2', label: '配置' },
  ],
  modelValue = '',
  defaultActive = '',
  variant = 'line',
} = defineProps<{
  items?: readonly LuTabItem[]
  modelValue?: string
  defaultActive?: string
  variant?: 'line' | 'card' | 'pill'
}>()

const emit = defineEmits<{
  'update:modelValue': [key: string]
  change: [key: string]
}>()

defineSlots<Record<string, (() => unknown) | undefined>>()

const baseId = useId()
const rootEl = useTemplateRef<HTMLDivElement>('tabsRoot')
const tabListEl = useTemplateRef<HTMLDivElement>('tabListRef')

const staticDefaultItem = defaultActive
  ? items.find((item) => item.key === defaultActive && !item.disabled)
  : undefined
const staticInitKey = (staticDefaultItem ?? items.find((item) => !item.disabled))?.key ?? ''

const activeKey = ref('')

function getTabButtons(): HTMLButtonElement[] {
  return tabListEl.value
    ? Array.from(tabListEl.value.querySelectorAll<HTMLButtonElement>(':scope > [role="tab"]'))
    : []
}

function resolveDomTabKey(preferredKey: string): string {
  const tabs = getTabButtons()
  if (preferredKey) {
    const matched = tabs.find((btn) => !btn.disabled && btn.dataset.tabKey === preferredKey)
    if (matched) return preferredKey
  }
  const currentActive = tabs.find(
    (btn) => !btn.disabled && btn.getAttribute('aria-selected') === 'true',
  )
  if (currentActive?.dataset.tabKey) return currentActive.dataset.tabKey
  return tabs.find((btn) => !btn.disabled)?.dataset.tabKey ?? ''
}

function syncTabsDom(preferredKey: string) {
  const root = rootEl.value
  if (!root) return
  const resolved = resolveDomTabKey(preferredKey)
  activeKey.value = resolved
  getTabButtons().forEach((btn) => {
    const isAct = btn.dataset.tabKey === resolved && !btn.disabled
    btn.classList.toggle('lu-tab-trigger--active', isAct)
    btn.setAttribute('aria-selected', isAct ? 'true' : 'false')
    btn.tabIndex = isAct ? 0 : -1
  })
  const panelsWrap = root.querySelector(':scope > .lu-tabs-panels')
  const panels = panelsWrap
    ? Array.from(panelsWrap.children).filter((el): el is HTMLElement => el instanceof HTMLElement)
    : []
  panels.forEach((panel) => {
    panel.hidden = panel.dataset.panelKey !== resolved
  })
}

watch(
  [() => modelValue, () => defaultActive, () => rootEl.value],
  ([nextModel, nextDefault]) => {
    if (!rootEl.value) return
    syncTabsDom(nextModel || nextDefault || activeKey.value)
  },
  { immediate: true },
)

function activateTab(btn: HTMLButtonElement, moveFocus = false) {
  const key = btn.dataset.tabKey ?? ''
  if (!key || btn.disabled) return
  syncTabsDom(key)
  emit('update:modelValue', key)
  emit('change', key)
  if (moveFocus) btn.focus()
}

function handleTabListClick(event: MouseEvent) {
  const target = event.target instanceof Element ? event.target : null
  const btn = target?.closest<HTMLButtonElement>('[role="tab"]')
  if (!btn || btn.parentElement !== tabListEl.value || btn.disabled) return
  activateTab(btn)
}

function handleTabKeydown(event: KeyboardEvent) {
  const enabledTabs = getTabButtons().filter((btn) => !btn.disabled)
  if (enabledTabs.length <= 1) return
  if (event.key === 'Home') {
    event.preventDefault()
    activateTab(enabledTabs[0], true)
    return
  }
  if (event.key === 'End') {
    event.preventDefault()
    activateTab(enabledTabs[enabledTabs.length - 1], true)
    return
  }
  if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
  event.preventDefault()
  const dir = event.key === 'ArrowRight' ? 1 : -1
  const curIdx = enabledTabs.findIndex((btn) => btn.dataset.tabKey === activeKey.value)
  const baseIdx = curIdx >= 0 ? curIdx : 0
  const nextIdx = (baseIdx + dir + enabledTabs.length) % enabledTabs.length
  activateTab(enabledTabs[nextIdx], true)
}
</script>

<template>
  <div ref="tabsRoot" class="lu-tabs" :class="`lu-tabs--${variant}`">
    <div
      ref="tabListRef"
      class="lu-tabs-list"
      role="tablist"
      @click="handleTabListClick"
      @keydown="handleTabKeydown"
    >
      <button
        v-for="(item, idx) in items"
        :id="`${baseId}-tab-${idx}`"
        type="button"
        role="tab"
        class="lu-tab-trigger"
        :class="[
          item.key === staticInitKey ? 'lu-tab-trigger--active' : '',
          item.disabled ? 'lu-tab-trigger--disabled' : '',
        ]"
        :data-tab-key="item.key"
        :aria-selected="item.key === staticInitKey ? 'true' : 'false'"
        :aria-controls="`${baseId}-panel-${idx}`"
        :disabled="item.disabled || undefined"
        :tabindex="item.key === staticInitKey ? 0 : -1"
      >
        {{ item.label }}
      </button>
    </div>

    <div class="lu-tabs-panels">
      <div
        v-for="(item, idx) in items"
        :id="`${baseId}-panel-${idx}`"
        class="lu-tab-panel"
        role="tabpanel"
        :data-panel-key="item.key"
        :aria-labelledby="`${baseId}-tab-${idx}`"
        :hidden="item.key !== staticInitKey || undefined"
      >
        <slot :name="item.key"><slot :name="`panel${idx + 1}`" /></slot>
      </div>
    </div>
  </div>
</template>

<style scoped>
.lu-tabs {
  display: flex;
  flex-direction: column;
  width: 100%;
}

.lu-tabs-list {
  display: flex;
  align-items: center;
  gap: 4px;
  border-bottom: 1px solid var(--ui-border, #d0d0d5);
  overflow-x: auto;
  overflow-y: hidden;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }
}

.lu-tab-trigger {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 40px;
  padding: 0 16px;
  border: 0;
  background: transparent;
  color: var(--ui-gray, #767f90);
  font-family: inherit;
  font-size: var(--ui-font, 14px);
  font-weight: 500;
  white-space: nowrap;
  flex-shrink: 0;
  cursor: pointer;
  transition:
    color var(--ui-animate-time, 0.2s) ease,
    background-color var(--ui-animate-time, 0.2s) ease;

  &:hover:not(:disabled) {
    color: var(--ui-heading, #1e2433);
  }

  &:focus-visible {
    outline: 2px solid var(--ui-blue, #2a80eb);
    outline-offset: -2px;
    border-radius: var(--ui-radius, 4px);
  }

  &.lu-tab-trigger--active {
    color: var(--ui-blue, #2a80eb);
    font-weight: 600;

    &::after {
      content: '';
      position: absolute;
      left: 0;
      right: 0;
      bottom: 0;
      height: 2px;
      background-color: var(--ui-blue, #2a80eb);
    }
  }

  &.lu-tab-trigger--disabled {
    opacity: var(--ui-opacity, 0.45);
    cursor: not-allowed;
  }
}

.lu-tabs--card {
  .lu-tabs-list {
    gap: 6px;
    padding: 0 4px;
  }

  .lu-tab-trigger {
    border: 1px solid transparent;
    border-bottom: 0;
    border-radius: var(--ui-radius, 4px) var(--ui-radius, 4px) 0 0;

    &.lu-tab-trigger--active {
      border-color: var(--ui-border, #d0d0d5);
      background-color: var(--ui-white, #ffffff);

      &::after {
        background-color: var(--ui-white, #ffffff);
      }
    }
  }
}

.lu-tabs--pill {
  .lu-tabs-list {
    box-sizing: border-box;
    display: inline-flex;
    align-self: flex-start;
    max-width: 100%;
    padding: 4px;
    gap: 4px;
    border-bottom: 0;
    border: 1px solid var(--ui-border, #d0d0d5);
    border-radius: calc(var(--ui-radius, 4px) + 2px);
    background-color: var(--ui-light, #f7f9fa);
  }

  .lu-tab-trigger {
    height: 32px;
    padding: 0 14px;
    border-radius: var(--ui-radius, 4px);

    &.lu-tab-trigger--active {
      background-color: var(--ui-white, #ffffff);
      color: var(--ui-heading, #1e2433);
      box-shadow: var(--ui-shadow-sm, 0 1px 4px rgba(15, 23, 42, 0.08));

      &::after {
        display: none;
      }
    }
  }
}

.lu-tabs-panels {
  padding-top: 16px;
}

.lu-tab-panel[hidden],
.lu-tab-panel:empty {
  display: none;
}
</style>
