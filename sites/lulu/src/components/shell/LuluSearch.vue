<script setup lang="ts">
import { ref, usePage, useTemplateRef } from 'vite-plugin-vue-static'
import LuKbd from '@vue-static-template/lulu/LuKbd.vue'
import { enLuluUi, zhLuluUi } from '@/data/en/ui.js'
import type { SearchRecord } from '@/data/types.js'

const { indexUrl, hrefPrefix } = defineProps<{
  indexUrl: string
  hrefPrefix: string
}>()

const page = usePage()
const isEn = page.locale === 'en'
const ui = isEn ? enLuluUi : zhLuluUi

const dialogEl = useTemplateRef<HTMLDialogElement>('searchDialog')
const inputEl = useTemplateRef<HTMLInputElement>('searchInput')
const listEl = useTemplateRef<HTMLDivElement>('searchList')

const isLoading = ref(false)
const loadFailed = ref(false)
const matchCount = ref(0)
let records: SearchRecord[] | null = null
let activeIdx = 0

function renderResults(query: string) {
  const list = listEl.value
  if (!list || !records) return
  const q = query.trim().toLowerCase()
  const matched = q
    ? records.filter((item) => item.keywords.includes(q) || item.title.toLowerCase().includes(q))
    : records.slice(0, 24)
  matchCount.value = matched.length
  activeIdx = 0
  list.textContent = ''
  const frag = document.createDocumentFragment()
  matched.forEach((item, idx) => {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = idx === 0 ? 'lulu-search-item is-active' : 'lulu-search-item'
    btn.dataset.searchPath = item.path
    btn.dataset.searchIdx = String(idx)

    const main = document.createElement('span')
    main.className = 'lulu-search-item-main'

    const title = document.createElement('span')
    title.className = 'lulu-search-item-title'
    title.textContent = item.title
    main.appendChild(title)

    const sub = document.createElement('span')
    sub.className = 'lulu-search-item-sub'
    sub.textContent = item.subtitle
    main.appendChild(sub)

    const group = document.createElement('span')
    group.className = 'lulu-search-item-group'
    group.textContent = item.group

    btn.appendChild(main)
    btn.appendChild(group)
    frag.appendChild(btn)
  })
  list.appendChild(frag)
}

function updateActive(next: number) {
  const list = listEl.value
  if (!list) return
  const items = Array.from(list.querySelectorAll<HTMLButtonElement>('.lulu-search-item'))
  if (items.length === 0) return
  activeIdx = ((next % items.length) + items.length) % items.length
  items.forEach((el, idx) => {
    const active = idx === activeIdx
    el.classList.toggle('is-active', active)
    if (active) el.scrollIntoView({ block: 'nearest' })
  })
}

async function ensureIndex() {
  if (records || isLoading.value) return
  isLoading.value = true
  loadFailed.value = false
  try {
    const res = await fetch(indexUrl)
    if (!res.ok) throw new Error(String(res.status))
    records = (await res.json()) as SearchRecord[]
    renderResults(inputEl.value?.value ?? '')
  } catch {
    loadFailed.value = true
    matchCount.value = 0
  } finally {
    isLoading.value = false
  }
}

function openSearch() {
  const dlg = dialogEl.value
  if (!dlg || dlg.open) return
  dlg.showModal()
  if (inputEl.value) {
    inputEl.value.value = ''
    inputEl.value.focus()
  }
  if (records) renderResults('')
  else void ensureIndex()
}

function closeSearch() {
  const dlg = dialogEl.value
  if (dlg?.open) dlg.close()
}

function onDialogClick(event: MouseEvent) {
  if (event.target === dialogEl.value) closeSearch()
}

function onQueryInput(event: Event) {
  const input = event.target as HTMLInputElement | null
  renderResults(input?.value ?? '')
}

function navigateTo(relPath: string) {
  closeSearch()
  if (typeof window !== 'undefined') {
    window.location.href = `${hrefPrefix}${relPath}`
  }
}

function onListClick(event: MouseEvent) {
  const btn = (event.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-search-path]')
  if (btn?.dataset.searchPath) navigateTo(btn.dataset.searchPath)
}

function onInputKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    updateActive(activeIdx + 1)
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    updateActive(activeIdx - 1)
  } else if (event.key === 'Escape') {
    event.preventDefault()
    closeSearch()
  } else if (event.key === 'Enter') {
    event.preventDefault()
    const activeBtn = listEl.value?.querySelector<HTMLButtonElement>('.lulu-search-item.is-active')
    if (activeBtn?.dataset.searchPath) navigateTo(activeBtn.dataset.searchPath)
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (event: KeyboardEvent) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault()
      if (dialogEl.value?.open) closeSearch()
      else openSearch()
    }
  })
}
</script>

<template>
  <span class="lulu-search-host">
    <button
      type="button"
      class="lulu-search-trigger"
      :aria-label="ui.searchDialogLabel"
      @click="openSearch"
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.75"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.3-4.3" />
      </svg>
      <span class="lulu-search-trigger-text">{{ ui.searchTrigger }}</span>
      <span class="lulu-search-trigger-kbd"><LuKbd size="sm">⌘K</LuKbd></span>
    </button>

    <dialog
      ref="searchDialog"
      class="lulu-search-dialog"
      :aria-label="ui.searchDialogLabel"
      @click="onDialogClick"
    >
      <div class="lulu-search-bar">
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.3-4.3" />
        </svg>
        <input
          ref="searchInput"
          type="search"
          class="lulu-search-input"
          autocomplete="off"
          :placeholder="ui.searchInputPlaceholder"
          :aria-label="ui.searchDialogLabel"
          @input="onQueryInput"
          @keydown="onInputKeydown"
        />
        <button
          type="button"
          class="lulu-search-close"
          :aria-label="ui.searchCloseHint"
          @click="closeSearch"
        >
          <LuKbd size="sm">Esc</LuKbd>
        </button>
      </div>

      <div ref="searchList" class="lulu-search-list" role="listbox" @click="onListClick"></div>

      <div v-show="isLoading" class="lulu-search-status" role="status">{{ ui.searchLoading }}</div>
      <div v-show="!isLoading && loadFailed" class="lulu-search-status" role="alert">
        {{ ui.searchError }}
      </div>
      <div v-show="!isLoading && !loadFailed && matchCount === 0" class="lulu-search-status">
        {{ ui.searchEmpty }}
      </div>

      <footer class="lulu-search-foot">
        <span class="lulu-search-hints">
          <span class="lulu-search-hint">
            <LuKbd size="sm">↑</LuKbd><LuKbd size="sm">↓</LuKbd> {{ ui.searchNavHint }}
          </span>
          <span class="lulu-search-hint"><LuKbd size="sm">↵</LuKbd> {{ ui.searchSelectHint }}</span>
          <span class="lulu-search-hint"
            ><LuKbd size="sm">Esc</LuKbd> {{ ui.searchCloseHint }}</span
          >
        </span>
        <span>{{ matchCount }}</span>
      </footer>
    </dialog>
  </span>
</template>
