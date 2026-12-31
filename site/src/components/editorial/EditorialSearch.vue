<script setup lang="ts">
import '@/styles/editorial/search.css'
import { ref, usePage, useTemplateRef } from 'vite-plugin-vue-static'
import { useDialog } from '@/composables/useDialog'
import {
  getEditorialQuickLinks,
  renderEditorialSearchList,
  type EditorialSearchItem,
} from './search-render'

const { locale, rootPrefix } = usePage()
const isEn = locale === 'en'
const indexUrl = `${rootPrefix}assets/command-index-${locale}.json`

const triggerText = isEn ? 'Search' : '搜索'
const triggerAria = isEn ? 'Open documentation search' : '打开文档搜索'
const placeholderText = isEn ? 'Search docs…' : '搜索文档…'
const loadingText = isEn ? 'Loading search index…' : '正在加载搜索索引…'
const emptyText = isEn ? 'No matching results found.' : '未找到匹配内容，换个关键词试试'
const navHint = isEn ? 'Navigate' : '切换'
const openHint = isEn ? 'Open' : '打开'
const closeHint = isEn ? 'Close' : '关闭'
const clearAria = isEn ? 'Clear query' : '清空搜索词'
const closeAria = isEn ? 'Close search' : '关闭搜索'

const dialogEl = useTemplateRef<HTMLDialogElement>('dialogEl')
const inputEl = useTemplateRef<HTMLInputElement>('inputEl')
const listEl = useTemplateRef<HTMLDivElement>('listEl')
const dialog = useDialog(dialogEl)

const isLoading = ref(false)
const isEmpty = ref(false)
const hasQuery = ref(false)
const matchCount = ref(0)

let cachedItems: readonly EditorialSearchItem[] | null = null
let loadingPromise: Promise<void> | null = null
let activeItems: EditorialSearchItem[] = []
let activeIndex = 0

function navigateTo(item: EditorialSearchItem) {
  dialog.close()
  if (typeof window !== 'undefined' && item.id) {
    window.location.href = `${rootPrefix}${item.id}`
  }
}

function updateActiveHighlight() {
  const box = listEl.value
  if (!box) return
  const buttons = box.querySelectorAll<HTMLButtonElement>('.ed-sr-item')
  buttons.forEach((btn, idx) => {
    const active = idx === activeIndex
    btn.classList.toggle('is-active', active)
    btn.setAttribute('aria-selected', active ? 'true' : 'false')
    if (active) btn.scrollIntoView({ block: 'nearest' })
  })
}

function renderList(rawQuery: string) {
  const box = listEl.value
  if (!box) return
  const q = rawQuery.trim().toLowerCase()
  hasQuery.value = q.length > 0

  let list: EditorialSearchItem[]
  if (!q) {
    list = getEditorialQuickLinks(locale)
  } else {
    list = []
    for (const item of cachedItems ?? []) {
      const hay =
        `${item.title} ${item.subtitle ?? ''} ${item.group} ${item.keywords ?? ''}`.toLowerCase()
      if (hay.includes(q)) list.push(item)
      if (list.length >= 30) break
    }
  }

  activeItems = list
  activeIndex = 0
  matchCount.value = list.length
  isEmpty.value = list.length === 0

  renderEditorialSearchList(
    box,
    list,
    q,
    (idx) => {
      activeIndex = idx
      updateActiveHighlight()
    },
    navigateTo,
  )
}

async function ensureLoaded() {
  if (cachedItems) return
  if (loadingPromise) return loadingPromise
  isLoading.value = true
  loadingPromise = (async () => {
    try {
      const res = await fetch(indexUrl)
      if (res.ok) cachedItems = (await res.json()) as EditorialSearchItem[]
    } catch {
      // Leave cachedItems null so subsequent open/input retries after transient failures.
    } finally {
      isLoading.value = false
      loadingPromise = null
    }
  })()
  return loadingPromise
}

async function openModal() {
  if (!dialogEl.value) return
  dialog.open()
  if (inputEl.value) {
    inputEl.value.focus()
    inputEl.value.select()
  }
  renderList(inputEl.value?.value ?? '')
  await ensureLoaded()
  if ((inputEl.value?.value ?? '').trim()) renderList(inputEl.value?.value ?? '')
}

function closeModal() {
  dialog.close()
}

function clearQuery() {
  if (!inputEl.value) return
  inputEl.value.value = ''
  inputEl.value.focus()
  renderList('')
}

function handleBackdropPointerDown(event: MouseEvent) {
  dialog.handleBackdropPointerDown(event)
}

function handleBackdropClick(event: MouseEvent) {
  dialog.handleBackdropClick(event)
}

async function handleInput() {
  const val = inputEl.value?.value ?? ''
  if (val.trim() && !cachedItems) await ensureLoaded()
  renderList(val)
}

function handleInputKeydown(event: KeyboardEvent) {
  if (activeItems.length === 0) return
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    activeIndex = (activeIndex + 1) % activeItems.length
    updateActiveHighlight()
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    activeIndex = (activeIndex - 1 + activeItems.length) % activeItems.length
    updateActiveHighlight()
  } else if (event.key === 'Enter') {
    event.preventDefault()
    const target = activeItems[activeIndex]
    if (target) navigateTo(target)
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (event: KeyboardEvent) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault()
      if (dialogEl.value?.open) closeModal()
      else void openModal()
    }
  })
}
</script>

<template>
  <button
    type="button"
    class="ed-ds-trigger"
    :aria-label="triggerAria"
    aria-haspopup="dialog"
    @click="openModal"
  >
    <svg
      class="ed-ds-trigger-icon"
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7.5" />
      <path d="m20 20-3.8-3.8" />
    </svg>
    <span class="ed-ds-trigger-text">{{ triggerText }}</span>
    <kbd class="ed-ds-kbd">⌘K</kbd>
  </button>

  <dialog
    ref="dialogEl"
    class="ed-ds-dialog"
    :aria-label="triggerAria"
    @pointerdown="handleBackdropPointerDown"
    @click="handleBackdropClick"
  >
    <div class="ed-ds-head">
      <svg
        class="ed-ds-form-icon"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="7.5" />
        <path d="m20 20-3.8-3.8" />
      </svg>
      <input
        ref="inputEl"
        type="text"
        class="ed-ds-input"
        :placeholder="placeholderText"
        :aria-label="placeholderText"
        autocomplete="off"
        spellcheck="false"
        @input="handleInput"
        @keydown="handleInputKeydown"
      />
      <button
        v-show="hasQuery"
        type="button"
        class="ed-ds-clear"
        :aria-label="clearAria"
        @click="clearQuery"
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
      </button>
      <button type="button" class="ed-ds-esc" :aria-label="closeAria" @click="closeModal">
        Esc
      </button>
    </div>

    <div class="ed-ds-body">
      <div v-show="isLoading" class="ed-ds-state">{{ loadingText }}</div>
      <div v-show="!isLoading && isEmpty" class="ed-ds-state">{{ emptyText }}</div>
      <div
        v-show="!isLoading && !isEmpty"
        ref="listEl"
        class="ed-ds-list"
        role="listbox"
        :aria-label="triggerAria"
      ></div>
    </div>

    <div class="ed-ds-foot">
      <div class="ed-ds-hints">
        <span class="ed-ds-hint"
          ><kbd class="ed-ds-key">↑</kbd><kbd class="ed-ds-key">↓</kbd>{{ navHint }}</span
        >
        <span class="ed-ds-hint"><kbd class="ed-ds-key">↵</kbd>{{ openHint }}</span>
        <span class="ed-ds-hint"><kbd class="ed-ds-key">Esc</kbd>{{ closeHint }}</span>
      </div>
      <span class="ed-ds-count">{{ matchCount }}</span>
    </div>
  </dialog>
</template>
