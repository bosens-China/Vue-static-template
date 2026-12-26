<script setup lang="ts">
import { definePageMeta, href, ref, useTemplateRef } from 'vite-plugin-vue-static'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import LuCard from '@vue-static-template/lulu/LuCard.vue'
import LuEmpty from '@vue-static-template/lulu/LuEmpty.vue'
import LuInput from '@vue-static-template/lulu/LuInput.vue'
import LuSpace from '@vue-static-template/lulu/LuSpace.vue'
import LuTag from '@vue-static-template/lulu/LuTag.vue'
import { groupComponentsByCategory, loadAllComponentMetas } from '@/data/lulu/index.js'

definePageMeta({
  title: 'LuLu 组件库 · Vue Static Template',
  description:
    '浏览全部 51 篇组件文档（覆盖 54 个零 VDOM 导出组件），按 8 大分类快速查阅交互演示、API 与 CSS 设计令牌。',
  lang: 'zh-CN',
})

const allMetas = loadAllComponentMetas()
const grouped = groupComponentsByCategory(allMetas).map((group) => ({
  category: group.category,
  items: group.items.map((item) => ({
    ...item,
    tierBadge: item.tier.includes('0 B') ? '0 B JS' : '交互',
    searchText: `${item.name} ${item.title} ${item.category} ${item.summary}`.toLowerCase(),
  })),
}))

const gettingStartedHref = href('/components/[slug]', { slug: 'getting-started' })
const themingHref = href('/components/[slug]', { slug: 'theming' })

const gridHost = useTemplateRef<HTMLElement>('overviewGrid')
const activeCategory = ref('全部')
const keyword = ref('')
const visibleCount = ref(allMetas.length)

function applyFilters(cat: string, kw: string) {
  const host = gridHost.value
  if (!host) {
    return
  }
  const needle = kw.trim().toLowerCase()
  let count = 0
  host.querySelectorAll<HTMLElement>('[data-ov-card]').forEach((card) => {
    const cCat = card.dataset.ovCategory ?? ''
    const cSearch = card.dataset.ovSearch ?? ''
    const ok = (cat === '全部' || cCat === cat) && (needle.length === 0 || cSearch.includes(needle))
    card.hidden = !ok
    if (ok) {
      count += 1
    }
  })
  host.querySelectorAll<HTMLElement>('[data-ov-group]').forEach((sec) => {
    const matched = sec.querySelectorAll('[data-ov-card]:not([hidden])').length
    sec.hidden = matched === 0
    const countEl = sec.querySelector<HTMLElement>('[data-ov-group-count]')
    if (countEl) {
      countEl.textContent = String(matched)
    }
  })
  visibleCount.value = count
}

function selectCategory(cat: string) {
  activeCategory.value = cat
  applyFilters(cat, keyword.value)
}

function onSearchInput(event: Event) {
  const target = event.target as HTMLInputElement | null
  keyword.value = target?.value ?? ''
  applyFilters(activeCategory.value, keyword.value)
}
</script>

<template>
  <div class="ov-page">
    <header class="ov-hero">
      <div class="ov-hero-copy">
        <div class="ov-tags">
          <LuTag variant="primary" size="sm">@vue-static-template/lulu</LuTag>
          <LuTag variant="default" appearance="outline" size="sm">54 个组件 · 51 篇文档</LuTag>
          <LuTag variant="default" appearance="outline" size="sm">8 大分类</LuTag>
        </div>
        <h1 class="ov-title">LuLu 组件库</h1>
        <p class="ov-desc">
          面向 <code>vite-plugin-vue-static</code> 的官方零 VDOM Vue 3 SFC 组件库：纯展示组件严格 0
          B JS，交互组件编译为细粒度原生 DOM 绑定，基于三层原生 CSS 设计令牌驱动亮/暗双色。
        </p>
        <LuSpace size="sm" wrap>
          <LuButton variant="primary" size="sm" icon="book-open" :href="gettingStartedHref">
            快速上手
          </LuButton>
          <LuButton variant="default" size="sm" icon="palette" :href="themingHref">
            主题定制与排版
          </LuButton>
        </LuSpace>
      </div>

      <div class="ov-search" @input="onSearchInput">
        <LuInput
          name="ovSearch"
          type="search"
          size="sm"
          prefix-icon="search"
          placeholder="过滤组件名称或关键词..."
          aria-label="过滤组件总览"
        />
      </div>
    </header>

    <div class="ov-filter-bar" role="tablist" aria-label="按分类筛选组件">
      <button
        type="button"
        role="tab"
        class="ov-tab"
        :aria-selected="activeCategory === '全部' ? 'true' : 'false'"
        :class="activeCategory === '全部' ? 'ov-tab--active' : undefined"
        @click="selectCategory('全部')"
      >
        全部 ({{ allMetas.length }})
      </button>
      <button
        v-for="group in grouped"
        :key="group.category"
        type="button"
        role="tab"
        class="ov-tab"
        :aria-selected="activeCategory === group.category ? 'true' : 'false'"
        :class="activeCategory === group.category ? 'ov-tab--active' : undefined"
        @click="selectCategory(group.category)"
      >
        {{ group.category }} ({{ group.items.length }})
      </button>
    </div>

    <div ref="overviewGrid" class="ov-groups">
      <section v-for="group in grouped" :key="group.category" class="ov-group" data-ov-group="true">
        <div class="ov-group-head">
          <h2 class="ov-group-title">{{ group.category }}</h2>
          <span class="ov-group-count" data-ov-group-count="true">{{ group.items.length }}</span>
        </div>
        <div class="ov-card-grid">
          <div
            v-for="item in group.items"
            :key="item.slug"
            class="ov-card-wrap"
            data-ov-card="true"
            :data-ov-category="item.category"
            :data-ov-search="item.searchText"
          >
            <LuCard
              :title="item.name"
              :subtitle="item.title"
              :badge="item.tierBadge"
              :href="href('/components/[slug]', { slug: item.slug })"
              hoverable
              padding="md"
              class="ov-card"
            >
              <p class="ov-card-summary">{{ item.summary }}</p>
            </LuCard>
          </div>
        </div>
      </section>
    </div>

    <div v-show="visibleCount === 0" class="ov-empty">
      <LuEmpty
        icon="search"
        title="未找到匹配的组件"
        description="可尝试清除搜索关键词，或使用顶部 ⌘K 全局命令面板检索。"
      />
    </div>
  </div>
</template>

<style scoped>
.ov-page {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.ov-hero {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 260px;
  align-items: end;
  gap: 24px;
  padding-bottom: 24px;
  border-bottom: 1px solid var(--ui-light-border, #ededef);
}

.ov-hero-copy {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-width: 680px;
  min-width: 0;
}

.ov-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.ov-title {
  margin: 0;
  font-size: clamp(26px, 3.2vw, 34px);
  font-weight: 700;
  letter-spacing: -0.015em;
  line-height: 1.25;
  color: var(--ui-heading, #1e2433);
}

.ov-desc {
  margin: 0;
  font-size: 15px;
  line-height: 1.7;
  color: var(--ui-gray, #767f90);
}

.ov-desc code {
  padding: 2px 5px;
  border-radius: 4px;
  background-color: var(--ui-code-bg, #f6f8fa);
  font-family: var(--ui-font-mono, ui-monospace, monospace);
  font-size: 0.875em;
  color: var(--ui-heading, #1e2433);
}

.ov-search {
  width: 100%;
  min-width: 0;
}

.ov-filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.ov-tab {
  height: 32px;
  padding: 0 12px;
  border: 1px solid var(--ui-border, #d0d0d5);
  border-radius: var(--ui-radius, 6px);
  background: var(--ui-white, #ffffff);
  color: var(--ui-dark, #4c5161);
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition:
    border-color var(--ui-animate-time, 0.2s) ease,
    color var(--ui-animate-time, 0.2s) ease;

  &:hover {
    border-color: var(--ui-blue, #047857);
    color: var(--ui-blue, #047857);
  }
}

.ov-tab--active {
  border-color: var(--ui-blue, #047857);
  background-color: var(--ui-list-selected, #ecfdf5);
  color: var(--ui-blue, #047857);
  font-weight: 600;
}

.ov-groups {
  display: flex;
  flex-direction: column;
  gap: 36px;
}

.ov-group {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.ov-card-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr));
  gap: 14px;
  align-items: stretch;
}

.ov-group[hidden],
.ov-card-wrap[hidden] {
  display: none;
}

.ov-group-head {
  display: flex;
  align-items: center;
  gap: 8px;
}

.ov-group-title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--ui-heading, #1e2433);
}

.ov-group-count {
  padding: 1px 7px;
  border-radius: 999px;
  background-color: var(--ui-light, #f7f9fa);
  font-family: var(--ui-font-mono, ui-monospace, monospace);
  font-size: 12px;
  color: var(--ui-gray, #767f90);
}

.ov-card-wrap {
  display: flex;
  min-width: 0;
}

.ov-card {
  width: 100%;
}

.ov-card-summary {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--ui-gray, #767f90);
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.ov-empty {
  padding: 24px 0;
}

@media (max-width: 860px) {
  .ov-hero {
    grid-template-columns: 1fr;
    align-items: start;
    gap: 16px;
  }

  .ov-search {
    width: min(320px, 100%);
  }
}
</style>
