<script setup lang="ts">
import './LuCommand.css'
import { ref, useId, useTemplateRef, watch } from 'vite-plugin-vue-static'
import LuIcon from '../icon/LuIcon.vue'
import LuKbd from '../kbd/LuKbd.vue'
import {
  fetchCommandIndex,
  registerCommandShortcut,
  renderRemoteCommandItems,
  resolveCommandHref,
} from '../../../dist/utils/command.js'
import type { LuCommandItem } from '../../../dist/types.js'

export type { LuCommandItem }

const {
  open,
  showTrigger = true,
  triggerVariant = 'default',
  items = [],
  indexUrl = '',
  hrefPrefix = '',
  triggerLabel = '搜索组件...',
  triggerAriaLabel = '打开全局搜索',
  dialogLabel = '站内搜索',
  inputAriaLabel = '搜索内容',
  placeholder = '输入组件名、中文名或场景关键词...',
  shortcut,
  shortcutKey,
  emptyText = '没有找到匹配的组件或内容',
  loadingText = '正在加载搜索索引...',
  enableGlobalShortcut = true,
} = defineProps<{
  open?: boolean
  showTrigger?: boolean
  triggerVariant?: 'default' | 'ghost'
  items?: readonly LuCommandItem[]
  indexUrl?: string
  hrefPrefix?: string
  triggerLabel?: string
  triggerAriaLabel?: string
  dialogLabel?: string
  inputAriaLabel?: string
  placeholder?: string
  shortcut?: string
  shortcutKey?: string
  emptyText?: string
  loadingText?: string
  enableGlobalShortcut?: boolean
}>()

const emit = defineEmits<{
  select: [item: LuCommandItem]
  'update:open': [open: boolean]
}>()

const resolvedShortcut =
  shortcut !== undefined
    ? shortcut
    : shortcutKey !== undefined
      ? shortcutKey
        ? `⌘${shortcutKey.toUpperCase()}`
        : ''
      : '⌘K'
const activeKey = shortcutKey !== undefined ? shortcutKey.toLowerCase() : 'k'
const allowGlobal = enableGlobalShortcut && activeKey.length > 0

const baseId = useId()
const listId = `${baseId}-list`
const dialogEl = useTemplateRef<HTMLDialogElement>('cmdDialog')
const inputEl = useTemplateRef<HTMLInputElement>('cmdInput')
const listEl = useTemplateRef<HTMLDivElement>('cmdList')

const isOpen = ref(false)
const activeIdx = ref(0)
const activeOptionId = ref('')
const matchCount = ref(items.length)
const isLoading = ref(false)
const loadError = ref('')
let remoteItems: readonly LuCommandItem[] | null = null
let loadedUrl = ''
let backdropPressStarted = false
let handledClose = false

function activeItemsList(): readonly LuCommandItem[] {
  return remoteItems ?? items
}

function visibleButtons(): HTMLButtonElement[] {
  const box = listEl.value
  return box
    ? Array.from(box.querySelectorAll<HTMLButtonElement>('[data-cmd-item]')).filter(
        (btn) => !btn.hidden,
      )
    : []
}

function highlightActive(index: number) {
  const btns = visibleButtons()
  if (btns.length === 0) {
    activeIdx.value = 0
    activeOptionId.value = ''
    return
  }
  const safe = ((index % btns.length) + btns.length) % btns.length
  activeIdx.value = safe
  activeOptionId.value = btns[safe].id
  btns.forEach((btn, idx) => {
    const isAct = idx === safe
    btn.classList.toggle('lu-cmd-item--active', isAct)
    btn.setAttribute('aria-selected', isAct ? 'true' : 'false')
    if (isAct) btn.scrollIntoView({ block: 'nearest' })
  })
}

function applyFilter(raw: string) {
  const q = raw.trim().toLowerCase()
  const box = listEl.value
  if (!box) return
  let count = 0
  box.querySelectorAll<HTMLButtonElement>('[data-cmd-item]').forEach((btn) => {
    const matched = !q || (btn.dataset.search ?? '').toLowerCase().includes(q)
    btn.hidden = !matched
    if (matched) count += 1
  })
  matchCount.value = count
  highlightActive(0)
}

async function ensureRemoteIndex() {
  const url = indexUrl.trim()
  if (!url || loadedUrl === url || isLoading.value) return
  isLoading.value = true
  loadError.value = ''
  try {
    const fetched = await fetchCommandIndex(url)
    if (url !== indexUrl.trim()) return
    loadedUrl = url
    remoteItems = fetched
    if (listEl.value) {
      renderRemoteCommandItems(listEl.value, fetched, listEl.value.id || 'lu-cmd')
    }
    if (dialogEl.value?.open) {
      applyFilter(inputEl.value?.value ?? '')
    } else {
      matchCount.value = fetched.length
    }
  } catch {
    if (url !== indexUrl.trim()) return
    loadError.value = '搜索索引加载失败，请稍后重试'
    matchCount.value = 0
  } finally {
    isLoading.value = false
  }
}

function showDialog(): boolean {
  const dlg = dialogEl.value
  if (!dlg || dlg.open) return false
  backdropPressStarted = false
  dlg.showModal()
  isOpen.value = true
  if (inputEl.value) {
    inputEl.value.value = ''
    inputEl.value.focus()
  }
  if (indexUrl.trim() && loadedUrl !== indexUrl.trim()) void ensureRemoteIndex()
  else applyFilter('')
  return true
}

function hideDialog(): boolean {
  const wasOpen = Boolean(dialogEl.value?.open || isOpen.value)
  if (dialogEl.value?.open) {
    handledClose = true
    dialogEl.value.close()
  }
  backdropPressStarted = false
  isOpen.value = false
  activeOptionId.value = ''
  return wasOpen
}

function openPalette() {
  if (showDialog()) emit('update:open', true)
}

function closePalette() {
  if (hideDialog()) emit('update:open', false)
}

function onDialogClose() {
  if (dialogEl.value?.open) return
  backdropPressStarted = false
  isOpen.value = false
  activeOptionId.value = ''
  if (handledClose) {
    handledClose = false
    return
  }
  emit('update:open', false)
}

function syncOpenState(next: boolean | undefined) {
  if (next === undefined || !dialogEl.value) return
  if (next) showDialog()
  else hideDialog()
}

watch([() => open, () => dialogEl.value], ([next]) => syncOpenState(next), { immediate: true })

function onBackdropPointerDown(event: PointerEvent) {
  backdropPressStarted = event.target === dialogEl.value
}

function onBackdropClick(event: MouseEvent) {
  const shouldClose = backdropPressStarted && event.target === dialogEl.value
  backdropPressStarted = false
  if (shouldClose) closePalette()
}

function onInput(event: Event) {
  const target = event.target as HTMLInputElement | null
  applyFilter(target ? target.value : '')
}

function selectByIndex(idx: number) {
  const item = activeItemsList()[idx]
  if (!item) return
  emit('select', item)
  closePalette()
  const targetHref = item.href ? resolveCommandHref(item.href, hrefPrefix) : ''
  if (targetHref && typeof window !== 'undefined') window.location.href = targetHref
}

function onListClick(event: MouseEvent) {
  const btn = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-cmd-item]')
  if (!btn) return
  const idx = Number(btn.dataset.idx)
  if (Number.isFinite(idx)) selectByIndex(idx)
}

function onInputKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    highlightActive(activeIdx.value + 1)
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    highlightActive(activeIdx.value - 1)
  } else if (event.key === 'Escape') {
    event.preventDefault()
    closePalette()
  } else if (event.key === 'Enter') {
    event.preventDefault()
    const chosen = visibleButtons()[activeIdx.value]
    if (chosen) {
      const idx = Number(chosen.dataset.idx)
      if (Number.isFinite(idx)) selectByIndex(idx)
    }
  }
}

if (typeof window !== 'undefined' && allowGlobal) {
  registerCommandShortcut({
    key: activeKey,
    isConnected: () => Boolean(dialogEl.value?.isConnected),
    isOpen: () => Boolean(dialogEl.value?.open),
    toggle: () => {
      if (dialogEl.value?.open) closePalette()
      else openPalette()
    },
  })
}
</script>

<template>
  <span class="lu-cmd-host">
    <button
      v-if="showTrigger"
      type="button"
      class="lu-cmd-trigger"
      :class="triggerVariant === 'ghost' ? 'lu-cmd-trigger--ghost' : undefined"
      :aria-label="triggerAriaLabel"
      @click="openPalette"
    >
      <LuIcon name="search" :size="15" />
      <span class="lu-cmd-trigger-text">{{ triggerLabel }}</span>
      <span v-if="resolvedShortcut" class="lu-cmd-trigger-kbd"
        ><LuKbd size="sm">{{ resolvedShortcut }}</LuKbd></span
      >
    </button>

    <dialog
      ref="cmdDialog"
      class="lu-cmd-dialog"
      :aria-label="dialogLabel"
      @pointerdown="onBackdropPointerDown"
      @click="onBackdropClick"
      @close="onDialogClose"
    >
      <div class="lu-cmd-panel">
        <div class="lu-cmd-searchbar">
          <LuIcon name="search" :size="17" />
          <input
            ref="cmdInput"
            type="text"
            role="combobox"
            aria-autocomplete="list"
            :aria-expanded="isOpen ? 'true' : 'false'"
            :aria-controls="listId"
            :aria-activedescendant="activeOptionId || undefined"
            class="lu-cmd-input"
            :placeholder="placeholder"
            autocomplete="off"
            :aria-label="inputAriaLabel"
            @input="onInput"
            @keydown="onInputKeydown"
          />
          <button type="button" class="lu-cmd-close" aria-label="关闭搜索" @click="closePalette">
            <LuKbd size="sm">Esc</LuKbd>
          </button>
        </div>

        <div ref="cmdList" :id="listId" class="lu-cmd-results" role="listbox" @click="onListClick">
          <button
            v-for="(item, idx) in items"
            :id="`${baseId}-opt-${idx}`"
            type="button"
            role="option"
            tabindex="-1"
            :aria-selected="idx === 0 ? 'true' : 'false'"
            class="lu-cmd-item"
            :class="idx === 0 ? 'lu-cmd-item--active' : undefined"
            data-cmd-item
            :data-idx="idx"
            :data-search="`${item.title} ${item.subtitle ?? ''} ${item.group} ${item.keywords ?? ''}`"
          >
            <span class="lu-cmd-item-main">
              <span class="lu-cmd-item-title">{{ item.title }}</span>
              <span v-if="item.subtitle" class="lu-cmd-item-sub">{{ item.subtitle }}</span>
            </span>
            <span class="lu-cmd-item-group">{{ item.group }}</span>
          </button>

          <div v-show="isLoading" class="lu-cmd-empty" role="status" aria-live="polite">
            <LuIcon name="refresh-cw" :size="20" />
            <p class="lu-cmd-empty-text">{{ loadingText }}</p>
          </div>
          <div v-show="!isLoading && Boolean(loadError)" class="lu-cmd-empty" role="alert">
            <LuIcon name="alert-circle" :size="20" />
            <p class="lu-cmd-empty-text">{{ loadError }}</p>
          </div>
          <div v-show="!isLoading && !loadError && matchCount === 0" class="lu-cmd-empty">
            <LuIcon name="search" :size="22" />
            <p class="lu-cmd-empty-text">{{ emptyText }}</p>
          </div>
        </div>

        <footer class="lu-cmd-footer">
          <span class="lu-cmd-hint"><LuKbd size="sm">↑</LuKbd><LuKbd size="sm">↓</LuKbd> 切换</span>
          <span class="lu-cmd-hint"><LuKbd size="sm">↵</LuKbd> 跳转</span>
          <span class="lu-cmd-hint"><LuKbd size="sm">Esc</LuKbd> 关闭</span>
          <span class="lu-cmd-count">{{ matchCount }} 项</span>
        </footer>
      </div>
    </dialog>
  </span>
</template>
