<script setup lang="ts">
import '@/styles/search.css'
import { ref, usePage, useTemplateRef } from 'vite-plugin-vue-static'
import { getFrameworkUi } from '@/i18n/ui'
import {
  getFrameworkQuickLinks,
  renderFrameworkSearchList,
  type SearchDisplayItem,
} from './search-render'

const page = usePage()
const locale = page.locale
const rootPrefix = page.rootPrefix
const ui = getFrameworkUi(locale).search
const indexUrl = `${rootPrefix}framework/assets/search-index-${locale}.json`

const dialogEl = useTemplateRef<HTMLDialogElement>('dialogEl')
const inputEl = useTemplateRef<HTMLInputElement>('inputEl')
const listEl = useTemplateRef<HTMLDivElement>('listEl')

const isLoading = ref(false)
const isEmpty = ref(false)
const hasQuery = ref(false)
const matchCount = ref(0)

let backdropPressed = false
let cachedItems: readonly SearchDisplayItem[] | null = null
let loadingPromise: Promise<void> | null = null
let activeItems: SearchDisplayItem[] = []
let activeIndex = 0

function navigateTo(item: SearchDisplayItem) {
  backdropPressed = false
  dialogEl.value?.close()
  if (typeof window !== 'undefined' && item.id) {
    window.location.href = `${rootPrefix}${item.id}`
  }
}

function updateActiveHighlight() {
  const box = listEl.value
  if (!box) return
  const buttons = box.querySelectorAll<HTMLButtonElement>('.fw-sr-item')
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

  let list: SearchDisplayItem[]
  if (!q) {
    list = getFrameworkQuickLinks(locale)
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

  renderFrameworkSearchList(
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
      if (res.ok) cachedItems = (await res.json()) as SearchDisplayItem[]
    } catch {
      // Allow retry on subsequent open/input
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
  backdropPressed = false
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
  backdropPressed = false
  dialogEl.value?.close()
}

function clearQuery() {
  if (!inputEl.value) return
  inputEl.value.value = ''
  inputEl.value.focus()
  renderList('')
}

function handleBackdropPointerDown(event: MouseEvent) {
  backdropPressed = event.target === dialogEl.value
}

function handleBackdropClick(event: MouseEvent) {
  const shouldClose = backdropPressed && event.target === dialogEl.value
  backdropPressed = false
  if (shouldClose) dialogEl.value?.close()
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
    class="fw-sr-trigger"
    :aria-label="ui.triggerAria"
    aria-haspopup="dialog"
    @click="openModal"
  >
    <svg class="fw-svg" width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="11" cy="11" r="7.5" />
      <path d="m20 20-3.8-3.8" />
    </svg>
    <span class="fw-sr-trigger-text">{{ ui.triggerLabel }}</span>
    <kbd class="fw-sr-kbd">⌘K</kbd>
  </button>

  <dialog
    ref="dialogEl"
    class="fw-sr-dialog"
    :aria-label="ui.triggerAria"
    @pointerdown="handleBackdropPointerDown"
    @click="handleBackdropClick"
  >
    <div class="fw-sr-head">
      <svg class="fw-svg" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="11" cy="11" r="7.5" />
        <path d="m20 20-3.8-3.8" />
      </svg>
      <input
        ref="inputEl"
        type="text"
        class="fw-sr-input"
        :placeholder="ui.placeholder"
        :aria-label="ui.placeholder"
        autocomplete="off"
        spellcheck="false"
        @input="handleInput"
        @keydown="handleInputKeydown"
      />
      <button
        v-show="hasQuery"
        type="button"
        class="fw-sr-clear"
        :aria-label="ui.clearAria"
        @click="clearQuery"
      >
        <svg class="fw-svg" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
      </button>
      <button type="button" class="fw-sr-esc" :aria-label="ui.closeAria" @click="closeModal">
        Esc
      </button>
    </div>

    <div class="fw-sr-body">
      <div v-show="isLoading" class="fw-sr-state">{{ ui.loading }}</div>
      <div v-show="!isLoading && isEmpty" class="fw-sr-state">{{ ui.empty }}</div>
      <div
        v-show="!isLoading && !isEmpty"
        ref="listEl"
        class="fw-sr-list"
        role="listbox"
        :aria-label="ui.triggerAria"
      ></div>
    </div>

    <div class="fw-sr-foot">
      <div class="fw-sr-hints">
        <span class="fw-sr-hint">
          <kbd class="fw-sr-key">↑</kbd><kbd class="fw-sr-key">↓</kbd>{{ ui.navHint }}
        </span>
        <span class="fw-sr-hint"><kbd class="fw-sr-key">↵</kbd>{{ ui.openHint }}</span>
        <span class="fw-sr-hint"><kbd class="fw-sr-key">Esc</kbd>{{ ui.closeHint }}</span>
      </div>
      <span>{{ matchCount }}</span>
    </div>
  </dialog>
</template>
