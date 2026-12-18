<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vite-plugin-vue-static'
import {
  loadSearchIndex,
  renderSearchResults,
  searchIndexedEntries,
  syncActiveResultItem,
  type IndexedEntry,
} from 'site/search/engine'

const { rootPrefix = './' } = defineProps<{
  rootPrefix?: string
}>()

const dialogEl = useTemplateRef<HTMLDialogElement>('searchDialog')
const inputEl = useTemplateRef<HTMLInputElement>('searchInput')
const resultsEl = useTemplateRef<HTMLDivElement>('resultsHost')

const query = ref('')
const statusText = ref('输入关键词搜索文档和 API')
const hasQuery = computed(() => query.value.trim().length > 0)
const isMac =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || '')
const shortcutLabel = ref(isMac ? '⌘K' : 'Ctrl K')

let indexedItems: IndexedEntry[] | null = null
let currentResults: IndexedEntry[] = []
let activeIndex = 0

function resolveHref(relPath: string): string {
  const prefix = dialogEl.value?.dataset.rootPrefix ?? './'
  return `${prefix}${relPath}`
}

function setActiveIndex(nextIndex: number, shouldScroll: boolean) {
  activeIndex = nextIndex
  if (resultsEl.value) {
    syncActiveResultItem(resultsEl.value, activeIndex, shouldScroll)
  }
}

function runSearch() {
  if (!indexedItems) return
  const result = searchIndexedEntries(indexedItems, query.value)
  currentResults = result.items
  activeIndex = 0
  statusText.value = result.statusText
  if (!resultsEl.value) return
  renderSearchResults({
    host: resultsEl.value,
    items: result.items,
    tokens: result.tokens,
    resolveHref,
    onHover: (idx) => setActiveIndex(idx, false),
    onSelect: closeSearch,
  })
}

async function ensureIndexLoaded() {
  if (indexedItems) {
    runSearch()
    return
  }
  statusText.value = '正在加载搜索索引⋯⋯'
  try {
    indexedItems = await loadSearchIndex(resolveHref('assets/search-index.json'))
    runSearch()
  } catch {
    statusText.value = '搜索索引加载失败，请通过本地服务或站点域名访问'
    resultsEl.value?.replaceChildren()
  }
}

function openSearch() {
  const dialog = dialogEl.value
  if (!dialog) return
  if (!dialog.open) dialog.showModal()
  void ensureIndexLoaded()
  window.requestAnimationFrame(() => {
    inputEl.value?.focus()
    inputEl.value?.select()
  })
}

function closeSearch() {
  dialogEl.value?.close()
}

function clearQuery() {
  query.value = ''
  runSearch()
  inputEl.value?.focus()
}

function handleInput() {
  runSearch()
}

function handleBackdropClick(event: MouseEvent) {
  if (event.target === dialogEl.value) {
    dialogEl.value?.close()
  }
}

function handleInputKeydown(event: KeyboardEvent) {
  if (event.isComposing || currentResults.length === 0) return
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    setActiveIndex((activeIndex + 1) % currentResults.length, true)
  } else if (event.key === 'ArrowUp') {
    event.preventDefault()
    setActiveIndex((activeIndex - 1 + currentResults.length) % currentResults.length, true)
  } else if (event.key === 'Enter') {
    const target = currentResults[activeIndex]
    if (!target) return
    event.preventDefault()
    closeSearch()
    window.location.href = resolveHref(target.path)
  }
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}

window.addEventListener('keydown', (event: KeyboardEvent) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    if (dialogEl.value?.open) {
      closeSearch()
    } else {
      openSearch()
    }
    return
  }
  if (
    event.key === '/' &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.altKey &&
    !dialogEl.value?.open &&
    !isEditableTarget(event.target)
  ) {
    event.preventDefault()
    openSearch()
  }
})
</script>

<template>
  <div class="inline-flex items-center">
    <button
      type="button"
      title="搜索文档和 API"
      aria-label="搜索文档和 API"
      class="sr-trigger inline-flex items-center justify-center sm:justify-between gap-2 w-9 sm:w-44 h-9 sm:px-3 rounded-lg border border-input bg-muted/40 text-muted-foreground text-xs sm:text-sm cursor-pointer"
      @click="openSearch"
    >
      <span class="inline-flex items-center gap-2 min-w-0">
        <span class="i-lucide-search text-base shrink-0" aria-hidden="true"></span>
        <span class="hidden sm:inline truncate">搜索文档⋯⋯</span>
      </span>
      <kbd
        class="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded border border-border bg-background font-mono text-[11px] leading-none text-muted-foreground shrink-0"
      >
        {{ shortcutLabel }}
      </kbd>
    </button>

    <dialog
      ref="searchDialog"
      :data-root-prefix="rootPrefix"
      aria-label="站内搜索"
      class="sr-dialog w-[min(94vw,640px)] rounded-2xl border border-border bg-card text-card-foreground p-0 shadow-2xl overflow-hidden"
      @click="handleBackdropClick"
    >
      <div class="flex items-center gap-2.5 px-4 py-3 border-b border-border bg-background/60">
        <span class="i-lucide-search text-lg text-primary shrink-0" aria-hidden="true"></span>
        <input
          ref="searchInput"
          v-model="query"
          type="search"
          autocomplete="off"
          placeholder="搜索指南、语法、ESLint、npx skills 或 API⋯⋯"
          aria-label="搜索关键词"
          class="sr-input flex-1 min-w-0 bg-transparent text-sm sm:text-base text-foreground outline-none"
          @input="handleInput"
          @keydown="handleInputKeydown"
        />
        <button
          v-show="hasQuery"
          type="button"
          title="清空搜索词"
          aria-label="清空搜索词"
          class="inline-flex items-center justify-center w-7 h-7 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
          @click="clearQuery"
        >
          <span class="i-lucide-x text-sm" aria-hidden="true"></span>
        </button>
        <button
          type="button"
          class="inline-flex items-center px-2 py-1 rounded-md border border-border bg-muted/50 text-xs text-muted-foreground hover:text-foreground cursor-pointer shrink-0"
          @click="closeSearch"
        >
          ESC
        </button>
      </div>

      <div class="px-4 py-2 border-b border-border/70 bg-muted/30 text-xs text-muted-foreground">
        {{ statusText }}
      </div>

      <div
        ref="resultsHost"
        role="listbox"
        aria-label="搜索结果"
        class="sr-results max-h-[min(60vh,440px)] overflow-y-auto p-2 space-y-1"
      ></div>

      <footer
        class="hidden sm:flex items-center justify-between px-4 py-2.5 border-t border-border bg-muted/30 text-[11px] text-muted-foreground"
      >
        <div class="flex items-center gap-3">
          <span>↑↓ 切换</span>
          <span>Enter 跳转</span>
          <span>ESC 关闭</span>
        </div>
        <span>零依赖静态索引 · search-index.json</span>
      </footer>
    </dialog>
  </div>
</template>

<style scoped>
.sr-trigger {
  transition:
    border-color 0.15s ease,
    color 0.15s ease,
    background-color 0.15s ease;

  &:hover {
    border-color: hsl(var(--primary));
    color: hsl(var(--foreground));
    background-color: hsl(var(--background));
  }
}

.sr-dialog {
  margin: min(11vh, 88px) auto auto;
  color: hsl(var(--card-foreground));
  background-color: hsl(var(--card));
}

.sr-dialog::backdrop {
  background-color: rgba(15, 23, 42, 0.55);
  backdrop-filter: blur(3px);
}

.sr-input::-webkit-search-cancel-button {
  display: none;
}

.sr-results {
  scrollbar-width: thin;
}

.sr-dialog :deep(.sr-empty) {
  padding: 2.25rem 1rem;
  text-align: center;
  font-size: 0.875rem;
  color: hsl(var(--muted-foreground));
}

.sr-dialog :deep(.sr-item) {
  display: block;
  padding: 0.75rem 0.875rem;
  border-radius: 0.75rem;
  border: 1px solid transparent;
  text-decoration: none;
  color: inherit;
  transition:
    background-color 0.12s ease,
    border-color 0.12s ease;
}

.sr-dialog :deep(.sr-item.is-active) {
  background-color: hsl(var(--primary-soft) / 0.75);
  border-color: hsl(var(--primary) / 0.35);
}

.sr-dialog :deep(.sr-top) {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.25rem;
}

.sr-dialog :deep(.sr-badge) {
  display: inline-flex;
  align-items: center;
  padding: 0.0625rem 0.4375rem;
  border-radius: 9999px;
  font-size: 0.6875rem;
  font-weight: 600;
  line-height: 1.4;
}

.sr-dialog :deep(.sr-badge-doc) {
  background-color: hsl(var(--primary-soft));
  color: hsl(var(--primary));
}

.sr-dialog :deep(.sr-badge-api) {
  background-color: hsl(var(--secondary));
  color: hsl(var(--secondary-foreground));
}

.sr-dialog :deep(.sr-badge-page) {
  background-color: hsl(var(--accent));
  color: hsl(var(--accent-foreground));
}

.sr-dialog :deep(.sr-meta) {
  font-size: 0.75rem;
  color: hsl(var(--muted-foreground));
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sr-dialog :deep(.sr-heading) {
  font-size: 0.9375rem;
  font-weight: 600;
  color: hsl(var(--foreground));
  line-height: 1.4;
}

.sr-dialog :deep(.sr-excerpt) {
  margin: 0.25rem 0 0;
  font-size: 0.8125rem;
  line-height: 1.5;
  color: hsl(var(--muted-foreground));
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.sr-dialog :deep(.sr-mark) {
  padding: 0 0.125rem;
  border-radius: 0.25rem;
  background-color: hsl(var(--primary) / 0.2);
  color: hsl(var(--primary));
  font-weight: 600;
}
</style>
