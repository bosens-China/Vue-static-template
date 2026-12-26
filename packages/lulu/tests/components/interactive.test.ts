import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { buildPaginationModel, clampPage } from '../../src/utils/pagination.js'
import { clampRangeValue, computeRangePercent } from '../../src/utils/range.js'
import { filterAndSortRows, paginateRows } from '../../src/utils/table.js'

const readSrc = (rel: string) =>
  readFileSync(fileURLToPath(new URL(`../../src/${rel}`, import.meta.url)), 'utf8')

describe('LuPagination', () => {
  it('clamps pages and builds ellipsis ranges', () => {
    expect(clampPage(0, 13)).toBe(1)
    expect(clampPage(99, 13)).toBe(13)

    const mid = buildPaginationModel(7, 13)
    expect(mid.currentPage).toBe(7)
    expect(mid.items.some((item) => item.type === 'ellipsis')).toBe(true)
    expect(mid.hasPrev).toBe(true)
    expect(mid.hasNext).toBe(true)
  })
})

describe('LuRange', () => {
  it('clamps bounds, snaps step, and computes percentage', () => {
    expect(clampRangeValue(65, 0, 100, 2)).toBe(66)
    expect(clampRangeValue(-10, 0, 100, 5)).toBe(0)
    expect(clampRangeValue(150, 0, 100, 5)).toBe(100)
    expect(computeRangePercent(50, 0, 100)).toBe(50)
  })
})

describe('LuTab, LuSegmented, and LuDrop event delegation', () => {
  it('delegates item events without baking option literals or runtime array reads', () => {
    const tabSfc = readSrc('components/tab/LuTab.vue')
    const segSfc = readSrc('components/segmented/LuSegmented.vue')
    const dropSfc = readSrc('components/drop/LuDrop.vue')

    expect(tabSfc).toContain('@click="handleTabListClick"')
    expect(tabSfc).toContain(':data-tab-key="item.key"')
    expect(tabSfc).not.toContain('@click="selectByIndex')

    expect(segSfc).toContain('@change="handleGroupChange"')
    expect(segSfc).not.toContain('@change="selectOption')

    expect(dropSfc).toContain('@click="onPanelClick"')
    expect(dropSfc).toContain(':data-value="item.value"')
    expect(dropSfc).not.toContain('@click="handleSelect(')
  })
})

describe('LuTable', () => {
  it('slices and sorts rows deterministically', () => {
    const rows = [
      { name: 'LuTable', size: 18 },
      { name: 'LuButton', size: 0 },
      { name: 'LuForm', size: 20 },
      { name: 'LuCard', size: 0 },
      { name: 'LuDrawer', size: 17 },
    ]
    const sorted = filterAndSortRows(rows, { sortKey: 'name', sortOrder: 'asc' })
    expect(sorted[0].name).toBe('LuButton')

    const page2 = paginateRows(sorted, 2, 2)
    expect(page2.page).toBe(2)
    expect(page2.totalPages).toBe(3)
    expect(page2.items.length).toBe(2)
    expect(page2.items[0].name).toBe('LuDrawer')
  })

  it('derives runtime pagination row count from pagedTbody DOM instead of serializing rows prop', () => {
    const sfc = readSrc('components/table/LuTable.vue')
    expect(sfc).toContain('pagedTbodyEl.value?.rows.length ?? 0')
    expect(sfc.match(/const resolvedTotal = [^\n]+/)?.[0] ?? '').not.toMatch(/:\s*rows\.length\b/)
  })
})
