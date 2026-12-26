<script setup lang="ts">
import { computed, ref, watch } from 'vite-plugin-vue-static'
import { buildPaginationModel, clampPage } from '../../../dist/utils/pagination.js'
import type { LuSize } from '../../../dist/types.js'

const {
  total = 120,
  pageSize = 10,
  modelValue,
  currentPage = 1,
  siblingCount = 1,
  size = 'md',
} = defineProps<{
  total?: number
  pageSize?: number
  modelValue?: number
  currentPage?: number
  siblingCount?: number
  size?: LuSize
}>()

const emit = defineEmits<{
  'update:modelValue': [page: number]
  change: [page: number]
}>()

const safeTotal = computed(() => (Number.isFinite(total) ? Math.max(0, Math.floor(total)) : 0))
const safePageSize = computed(() =>
  Number.isFinite(pageSize) ? Math.max(1, Math.floor(pageSize)) : 10,
)
const totalPages = computed(() => Math.max(1, Math.ceil(safeTotal.value / safePageSize.value)))
const initialTotal = Number.isFinite(total) ? Math.max(0, Math.floor(total)) : 0
const initialPageSize = Number.isFinite(pageSize) ? Math.max(1, Math.floor(pageSize)) : 10
const initialPages = Math.max(1, Math.ceil(initialTotal / initialPageSize))
const page = ref(clampPage(modelValue ?? currentPage, initialPages))
const model = computed(() => buildPaginationModel(page.value, totalPages.value, siblingCount))
const summaryText = computed(
  () => `第 ${model.value.currentPage} / ${model.value.totalPages} 页 · 共 ${safeTotal.value} 条`,
)

watch(
  () => modelValue,
  (nextPage) => {
    if (nextPage === undefined) {
      return
    }
    const clamped = clampPage(nextPage, totalPages.value)
    if (clamped !== page.value) {
      page.value = clamped
    }
  },
  { immediate: true },
)

watch(totalPages, (nextTotalPages) => {
  const clamped = clampPage(page.value, nextTotalPages)
  if (clamped !== page.value) {
    page.value = clamped
    emit('update:modelValue', clamped)
    emit('change', clamped)
  }
})

function goToPage(nextPage: number) {
  const clamped = clampPage(nextPage, totalPages.value)
  if (clamped === page.value) {
    return
  }
  page.value = clamped
  emit('update:modelValue', clamped)
  emit('change', clamped)
}

function goPrev() {
  if (model.value.hasPrev) {
    goToPage(page.value - 1)
  }
}

function goNext() {
  if (model.value.hasNext) {
    goToPage(page.value + 1)
  }
}
</script>

<template>
  <nav class="lu-pagination" :class="`lu-pagination--${size}`" aria-label="分页导航">
    <div class="lu-pagination-controls">
      <button
        type="button"
        class="lu-page-btn"
        :disabled="!model.hasPrev"
        aria-label="上一页"
        @click="goPrev"
      >
        上一页
      </button>

      <span class="lu-pagination-pages">
        <template v-for="item in model.items">
          <span v-if="item.type === 'ellipsis'" class="lu-page-ellipsis" aria-hidden="true">…</span>
          <button
            v-else
            type="button"
            class="lu-page-btn lu-page-num"
            :class="{ 'lu-page-btn--active': item.active }"
            :aria-current="item.active ? 'page' : undefined"
            @click="goToPage(item.page)"
          >
            {{ item.page }}
          </button>
        </template>
      </span>

      <button
        type="button"
        class="lu-page-btn"
        :disabled="!model.hasNext"
        aria-label="下一页"
        @click="goNext"
      >
        下一页
      </button>
    </div>
    <span class="lu-pagination-summary">{{ summaryText }}</span>
  </nav>
</template>

<style scoped>
.lu-pagination {
  --_pg-size: var(--lu-pagination-item-size, 34px);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.lu-pagination--sm {
  --_pg-size: var(--lu-pagination-item-size, 28px);
}

.lu-pagination--lg {
  --_pg-size: var(--lu-pagination-item-size, 40px);
}

.lu-pagination-controls {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.lu-pagination-pages,
.lu-pagination-pages :deep([data-list]) {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.lu-page-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: var(--_pg-size);
  height: var(--_pg-size);
  padding: 0 10px;
  border: 1px solid var(--ui-border, #d0d0d5);
  border-radius: var(--lu-pagination-radius, var(--ui-radius, 4px));
  background-color: var(--ui-white, #ffffff);
  color: var(--ui-dark, #4c5161);
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition:
    border-color var(--ui-animate-time, 0.2s) ease,
    color var(--ui-animate-time, 0.2s) ease,
    background-color var(--ui-animate-time, 0.2s) ease;

  &:hover:not(:disabled) {
    border-color: var(--ui-blue, #2a80eb);
    color: var(--ui-blue, #2a80eb);
  }

  &:focus-visible {
    outline: 2px solid var(--ui-blue, #2a80eb);
    outline-offset: 2px;
  }

  &:disabled {
    opacity: var(--ui-opacity, 0.45);
    cursor: not-allowed;
  }

  &.lu-page-btn--active {
    border-color: var(--ui-blue, #2a80eb);
    background-color: var(--ui-blue, #2a80eb);
    color: #ffffff;
  }
}

.lu-pagination--sm .lu-page-btn {
  padding: 0 8px;
  font-size: 12px;
}

.lu-pagination--lg .lu-page-btn {
  padding: 0 14px;
  font-size: 14px;
}

.lu-page-num {
  font-family: var(--ui-font-mono, monospace);
  font-variant-numeric: tabular-nums;
}

.lu-page-ellipsis {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  height: var(--_pg-size);
  color: var(--ui-gray, #767f90);
  user-select: none;
}

.lu-pagination-summary {
  font-size: 13px;
  color: var(--ui-gray, #767f90);
  font-family: var(--ui-font-mono, monospace);
  font-variant-numeric: tabular-nums;
}
</style>
