import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compileSource } from '@vue-static-template/node'
import { describe, expect, it } from 'vitest'
import { buildPaginationModel, clampPage } from '../../src/utils/pagination.js'
import { clampRangeValue, computeRangePercent } from '../../src/utils/range.js'
import { filterAndSortRows, paginateRows } from '../../src/utils/table.js'

const pkgRoot = fileURLToPath(new URL('../..', import.meta.url))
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

  it('compiles LuSegmented, LuPagination, and LuTab with defineModel() for controlled and uncontrolled usage', async () => {
    const source = `<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuPagination from '@vue-static-template/lulu/LuPagination.vue'
import LuSegmented from '@vue-static-template/lulu/LuSegmented.vue'
import LuTab from '@vue-static-template/lulu/LuTab.vue'

const period = ref('week')
const page = ref(5)
const tab = ref('overview')

const periodOptions = [
  { value: 'day', label: '日' },
  { value: 'week', label: '周' },
  { value: 'month', label: '月' },
]
const tabItems = [
  { key: 'overview', label: '概览' },
  { key: 'config', label: '配置' },
]
</script>

<template>
  <main>
    <LuSegmented v-model="period" :options="periodOptions" />
    <LuSegmented :options="periodOptions" default-value="month" />
    <LuPagination v-model="page" :total="128" :page-size="10" />
    <LuPagination :total="64" :page-size="10" :current-page="2" />
    <LuTab v-model="tab" :items="tabItems" variant="line">
      <template #overview><p>概览内容</p></template>
      <template #config><p>配置内容</p></template>
    </LuTab>
    <LuTab :items="tabItems" variant="pill" default-active="config">
      <template #overview><p>概览</p></template>
      <template #config><p>配置</p></template>
    </LuTab>
  </main>
</template>
`
    const res = await compileSource(source, {
      rootDir: pkgRoot,
      filePath: resolve(pkgRoot, 'src/__nav_define_model_test__.vue'),
      template: false,
    })

    expect(res.html).toContain('第 5 / 13 页 · 共 128 条')
    expect(res.html).toContain('第 2 / 7 页 · 共 64 条')
    expect(res.html).toContain('data-tab-key="overview"')
    expect(res.html).toContain('lu-segmented-input')

    const segScript = res.scripts.find((s) => s.fileName.includes('segmented'))?.code ?? ''
    const pagScript = res.scripts.find((s) => s.fileName.includes('pagination'))?.code ?? ''
    const tabScript = res.scripts.find((s) => s.fileName.includes('tab'))?.code ?? ''

    for (const code of [segScript, pagScript, tabScript]) {
      expect(code).toContain('useModel(')
      expect(code).toContain('onUpdateModelValue')
    }
    expect(segScript).not.toContain('periodOptions')
    expect(tabScript).not.toContain('tabItems')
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
