<script setup lang="ts">
import '@/styles/search.css'
import { ref, usePage, useTemplateRef } from 'vite-plugin-vue-static'
import type { SearchIndexItem } from '@/data/types'
import { getHooksQuickLinks, renderSearchList } from '@/utils/search-render'

const { locale, rootPrefix } = usePage()
const isEn = locale === 'en'
const indexUrl = `${rootPrefix}hooks/assets/search-index-${locale}.json`

const triggerText = isEn ? 'Search' : '搜索'
const triggerAria = isEn ? 'Search Hooks docs' : '搜索 Hooks 文档'
const placeholderText = isEn ? 'Search hooks…' : '搜索 Hook 或指南…'
const loadingText = isEn ? 'Loading index…' : '加载索引中…'
const emptyText = isEn ? 'No matching results.' : '未找到匹配内容'
const navHint = isEn ? '↑↓ Navigate' : '↑↓ 切换'
const openHint = isEn ? '↵ Open' : '↵ 打开'

const dialogEl = useTemplateRef<HTMLDialogElement>('dialogEl')
const inputEl = useTemplateRef<HTMLInputElement>('inputEl')
const listEl = useTemplateRef<HTMLDivElement>('listEl')

const isLoading = ref(false)
const isEmpty = ref(false)
const matchCount = ref(0)

let cachedItems: readonly SearchIndexItem[] | null = null
let loadingPromise: Promise<void> | null = null
let activeItems: SearchIndexItem[] = []
let activeIndex = 0

function navigateTo(item: SearchIndexItem) {
  dialogEl.value?.close()
  if (typeof window !== 'undefined' && item.id) {
    window.location.href = `${rootPrefix}${item.id}`
  }
}

function updateActive() {
  const box = listEl.value
  if (!box) return
  const buttons = box.querySelectorAll<HTMLButtonElement>('.hk-sr-item')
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
  let list: SearchIndexItem[]

  if (!q) {
    list = getHooksQuickLinks(locale === 'en' ? 'en' : 'zh')
  } else {
    list = []
    for (const item of cachedItems ?? []) {
      const hay = `${item.title} ${item.subtitle} ${item.group} ${item.keywords}`.toLowerCase()
      if (hay.includes(q)) list.push(item)
      if (list.length >= 24) break
    }
  }

  activeItems = list
  activeIndex = 0
  matchCount.value = list.length
  isEmpty.value = list.length === 0
  renderSearchList(
    box,
    list,
    (idx) => {
      activeIndex = idx
      updateActive()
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
      if (res.ok) cachedItems = (await res.json()) as SearchIndexItem[]
    } catch {
      // Allow retry on next open if offline or transient error.
    } finally {
      isLoading.value = false
      loadingPromise = null
    }
  })()
  return loadingPromise
}

async function openModal() {
  const dlg = dialogEl.value
  if (!dlg) return
  if (!dlg.open) dlg.showModal()
  if (inputEl.value) {
    inputEl.value.focus()
    inputEl.value.select()
  }
  renderList(inputEl.value?.value ?? '')
  await ensureLoaded()
  if ((inputEl.value?.value ?? '').trim()) renderList(inputEl.value?.value ?? '')
}

function closeModal() {
  dialogEl.value?.close()
}

function handleBackdropClick(event: MouseEvent) {
  if (event.target === dialogEl.value) closeModal()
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
    updateActive()
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    activeIndex = (activeIndex - 1 + activeItems.length) % activeItems.length
    updateActive()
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
    class="hk-ds-trigger"
    :aria-label="triggerAria"
    aria-haspopup="dialog"
    @click="openModal"
  >
    <svg class="hk-svg" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="11" cy="11" r="7.5" />
      <path d="m20 20-3.8-3.8" />
    </svg>
    <span class="hk-ds-trigger-text">{{ triggerText }}</span>
    <kbd class="hk-ds-kbd">⌘K</kbd>
  </button>

  <dialog
    ref="dialogEl"
    class="hk-ds-dialog"
    :aria-label="triggerAria"
    @click="handleBackdropClick"
  >
    <div class="hk-ds-head">
      <svg class="hk-svg" width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="11" cy="11" r="7.5" />
        <path d="m20 20-3.8-3.8" />
      </svg>
      <input
        ref="inputEl"
        type="text"
        class="hk-ds-input"
        :placeholder="placeholderText"
        :aria-label="placeholderText"
        autocomplete="off"
        spellcheck="false"
        @input="handleInput"
        @keydown="handleInputKeydown"
      />
      <button type="button" class="hk-ds-esc" @click="closeModal">Esc</button>
    </div>

    <div class="hk-ds-body">
      <div v-show="isLoading" class="hk-ds-state">{{ loadingText }}</div>
      <div v-show="!isLoading && isEmpty" class="hk-ds-state">{{ emptyText }}</div>
      <div
        v-show="!isLoading && !isEmpty"
        ref="listEl"
        class="hk-ds-list"
        role="listbox"
        :aria-label="triggerAria"
      ></div>
    </div>

    <div class="hk-ds-foot">
      <div class="hk-ds-hints">
        <span>{{ navHint }}</span>
        <span>{{ openHint }}</span>
      </div>
      <span>{{ matchCount }}</span>
    </div>
  </dialog>
</template>
