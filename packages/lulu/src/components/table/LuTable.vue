<script setup lang="ts">
import './LuTable.css'
import { computed, ref, useTemplateRef } from 'vite-plugin-vue-static'
import { buildPaginationModel, clampPage } from '../../../dist/utils/pagination.js'
import type { LuTableColumn } from '../../../dist/utils/table.js'

const {
  columns = [],
  rows = [],
  striped = true,
  bordered = false,
  compact = false,
  loading = false,
  loadingText = '正在加载数据...',
  pagination = false,
  pageSize = 5,
  defaultPage = 1,
  total,
  emptyText = '暂无匹配数据',
  caption = '',
} = defineProps<{
  columns?: readonly LuTableColumn[]
  rows?: readonly Record<string, string | number>[]
  striped?: boolean
  bordered?: boolean
  compact?: boolean
  loading?: boolean
  loadingText?: string
  pagination?: boolean
  pageSize?: number
  defaultPage?: number
  total?: number
  emptyText?: string
  caption?: string
}>()

const emit = defineEmits<{ pageChange: [page: number] }>()

type LuTableCellSlot = (props: {
  row: Record<string, string | number>
  value: string | number | undefined
  column: LuTableColumn
}) => unknown

defineSlots<
  {
    toolbar?: () => unknown
    tbody?: () => unknown
    body?: () => unknown
    empty?: () => unknown
  } & Record<`cell-${string}`, LuTableCellSlot | undefined>
>()

const pagedTbodyEl = useTemplateRef<HTMLTableSectionElement>('pagedTbody')
const safeSize = Number.isFinite(pageSize) ? Math.max(1, Math.floor(pageSize)) : 5
const safeTotalProp =
  total !== undefined && Number.isFinite(total) ? Math.max(0, Math.floor(total)) : undefined
const staticTotal = safeTotalProp !== undefined ? safeTotalProp : rows.length
const staticInitialPage = clampPage(defaultPage, Math.max(1, Math.ceil(staticTotal / safeSize)))
const staticShouldSlice =
  rows.length > safeSize && !(safeTotalProp !== undefined && safeTotalProp > rows.length)
const initialStart = staticShouldSlice ? (staticInitialPage - 1) * safeSize : 0
const initialEnd = staticShouldSlice ? Math.min(rows.length, initialStart + safeSize) : rows.length

const currentPage = ref(Number.isFinite(defaultPage) ? Math.max(1, Math.floor(defaultPage)) : 1)
const resolvedTotal = computed(() =>
  safeTotalProp !== undefined ? safeTotalProp : (pagedTbodyEl.value?.rows.length ?? 0),
)
const totalPages = computed(() => Math.max(1, Math.ceil(resolvedTotal.value / safeSize)))
const activePage = computed(() => clampPage(currentPage.value, totalPages.value))
const paginationModel = computed(() => buildPaginationModel(activePage.value, totalPages.value))

const rangeSummary = computed(() => {
  const tot = resolvedTotal.value
  if (tot === 0) return '共 0 条'
  const start = (activePage.value - 1) * safeSize + 1
  const end = Math.min(tot, activePage.value * safeSize)
  return `第 ${start}–${end} 条 / 共 ${tot} 条`
})

function syncVisibleRows(page: number) {
  const tbody = pagedTbodyEl.value
  if (!tbody) return
  const trList = tbody.querySelectorAll<HTMLTableRowElement>('tr')
  if (trList.length <= safeSize || (safeTotalProp !== undefined && safeTotalProp > trList.length))
    return
  const startIdx = (page - 1) * safeSize
  const endIdx = Math.min(trList.length, startIdx + safeSize)
  trList.forEach((tr, idx) => {
    const isVisible = idx >= startIdx && idx < endIdx
    tr.hidden = !isVisible
    tr.classList.toggle('lu-table-row--even', isVisible && (idx - startIdx) % 2 === 1)
    tr.classList.toggle('lu-table-row--last', isVisible && idx === endIdx - 1)
  })
}

function goToPage(next: number) {
  const clamped = clampPage(next, totalPages.value)
  if (clamped === activePage.value) return
  currentPage.value = clamped
  syncVisibleRows(clamped)
  emit('pageChange', clamped)
}

function prevPage() {
  goToPage(activePage.value - 1)
}

function nextPage() {
  goToPage(activePage.value + 1)
}
</script>

<template>
  <div class="lu-table-shell">
    <div class="lu-table-toolbar">
      <slot name="toolbar" />
    </div>

    <div class="lu-table-wrap" :aria-busy="loading ? 'true' : undefined">
      <div class="lu-table-scroll" :inert="(loading && rows.length > 0) || undefined">
        <table
          class="lu-table"
          :class="[
            striped ? 'lu-table--striped' : '',
            bordered ? 'lu-table--bordered' : '',
            compact ? 'lu-table--compact' : '',
            pagination && rows.length > 0 ? 'lu-table--paged' : '',
          ]"
        >
          <caption v-if="caption" class="lu-table-caption">
            {{ caption }}
          </caption>
          <thead v-if="columns.length > 0">
            <tr>
              <th
                v-for="col in columns"
                :style="col.width ? `width: ${col.width}` : undefined"
                :class="`lu-table-align--${col.align || 'left'}`"
              >
                {{ col.label }}
              </th>
            </tr>
          </thead>

          <tbody v-if="pagination && rows.length > 0" ref="pagedTbody">
            <tr
              v-for="(row, rowIdx) in rows"
              :hidden="
                (staticShouldSlice && (rowIdx < initialStart || rowIdx >= initialEnd)) || undefined
              "
              :class="[
                rowIdx >= initialStart && rowIdx < initialEnd && (rowIdx - initialStart) % 2 === 1
                  ? 'lu-table-row--even'
                  : '',
                rowIdx === initialEnd - 1 ? 'lu-table-row--last' : '',
              ]"
            >
              <td
                v-for="col in columns"
                :class="
                  [`lu-table-align--${col.align || 'left'}`, col.mono ? 'lu-table-mono' : ''].join(
                    ' ',
                  )
                "
              >
                <slot :name="`cell-${col.key}`" :row="row" :value="row[col.key]" :column="col">{{
                  row[col.key] ?? '—'
                }}</slot>
              </td>
            </tr>
          </tbody>
          <slot v-else name="tbody">
            <tbody>
              <template v-if="loading && rows.length === 0">
                <tr v-for="idx in [1, 2, 3]" class="lu-table-skeleton-row">
                  <td v-for="col in columns" :class="`lu-table-align--${col.align || 'left'}`">
                    <span class="lu-table-skeleton-bar" :data-row="idx"></span>
                  </td>
                </tr>
              </template>
              <slot v-else name="body">
                <tr v-for="row in rows">
                  <td
                    v-for="col in columns"
                    :class="
                      [
                        `lu-table-align--${col.align || 'left'}`,
                        col.mono ? 'lu-table-mono' : '',
                      ].join(' ')
                    "
                  >
                    <slot
                      :name="`cell-${col.key}`"
                      :row="row"
                      :value="row[col.key]"
                      :column="col"
                      >{{ row[col.key] ?? '—' }}</slot
                    >
                  </td>
                </tr>
                <tr v-if="rows.length === 0">
                  <td :colspan="columns.length || 1" class="lu-table-empty">
                    <slot name="empty">{{ emptyText }}</slot>
                  </td>
                </tr>
              </slot>
            </tbody>
          </slot>
        </table>
      </div>

      <div
        v-if="loading && rows.length > 0"
        class="lu-table-loading-overlay"
        role="status"
        aria-live="polite"
      >
        <span class="lu-table-spinner" aria-hidden="true"></span>
        <span class="lu-table-loading-text">{{ loadingText }}</span>
      </div>
    </div>

    <div v-if="pagination && (rows.length > 0 || (safeTotalProp ?? 0) > 0)" class="lu-table-footer">
      <span class="lu-table-summary">{{ rangeSummary }}</span>
      <nav class="lu-table-pager" aria-label="表格分页">
        <button
          type="button"
          class="lu-table-page-btn"
          :disabled="!paginationModel.hasPrev"
          aria-label="上一页"
          @click="prevPage"
        >
          上一页
        </button>
        <span class="lu-table-page-list">
          <template v-for="item in paginationModel.items">
            <span v-if="item.type === 'ellipsis'" class="lu-table-page-ellipsis" aria-hidden="true"
              >…</span
            >
            <button
              v-else
              type="button"
              class="lu-table-page-btn lu-table-page-num"
              :class="{ 'lu-table-page-btn--active': item.active }"
              :aria-current="item.active ? 'page' : undefined"
              @click="goToPage(item.page)"
            >
              {{ item.page }}
            </button>
          </template>
        </span>
        <button
          type="button"
          class="lu-table-page-btn"
          :disabled="!paginationModel.hasNext"
          aria-label="下一页"
          @click="nextPage"
        >
          下一页
        </button>
      </nav>
    </div>
  </div>
</template>
