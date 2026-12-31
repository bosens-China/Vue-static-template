<script setup lang="ts">
import '@/styles/editorial/article.css'
import './overview.css'
import { definePageMeta, href, ref, usePage, useTemplateRef } from 'vite-plugin-vue-static'
import { groupComponentsByCategory, loadAllComponentMetas } from '@/data/lulu/index.js'
import { enLuluCategoryLabels, enLuluComponentMeta, enLuluUi } from '@/i18n/en'

const page = usePage()
const isEn = page.locale === 'en'

definePageMeta({
  title: isEn ? enLuluUi.metaTitle : 'LuLu 组件库 · Vue Static Template',
  description: isEn
    ? enLuluUi.metaDescription
    : '浏览全部 51 篇组件文档（覆盖 54 个零 VDOM 导出组件），按 8 大分类快速查阅交互演示、API 与 CSS 设计令牌。',
})

const allLabel = isEn ? enLuluUi.allLabel : '全部'
const allMetas = loadAllComponentMetas()
const grouped = groupComponentsByCategory(allMetas).map((group) => {
  const categoryLabel = isEn
    ? (enLuluCategoryLabels[group.category] ?? group.category)
    : group.category
  return {
    category: categoryLabel,
    items: group.items.map((item) => {
      const en = isEn ? enLuluComponentMeta[item.slug] : undefined
      const title = en?.title ?? item.title
      const summary = en?.summary ?? item.summary
      const tierBadge = en?.tierLabel ?? (item.tier.includes('0 B') ? '0 B JS' : '交互')
      return {
        ...item,
        title,
        summary,
        tierBadge,
        searchText: `${item.name} ${title} ${item.title} ${categoryLabel} ${summary}`.toLowerCase(),
      }
    }),
  }
})

const gettingStartedHref = href('/lulu/[slug]', { slug: 'getting-started' })
const themingHref = href('/lulu/[slug]', { slug: 'theming' })

const gridHost = useTemplateRef<HTMLElement>('overviewGrid')
const activeCategory = ref(allLabel)
const keyword = ref('')
const visibleCount = ref(allMetas.length)

function applyFilters(cat: string, kw: string) {
  const host = gridHost.value
  if (!host) return
  const needle = kw.trim().toLowerCase()
  let count = 0
  host.querySelectorAll<HTMLElement>('[data-ov-card]').forEach((card) => {
    const cCat = card.dataset.ovCategory ?? ''
    const cSearch = card.dataset.ovSearch ?? ''
    const ok =
      (cat === allLabel || cCat === cat) && (needle.length === 0 || cSearch.includes(needle))
    card.hidden = !ok
    if (ok) count += 1
  })
  host.querySelectorAll<HTMLElement>('[data-ov-group]').forEach((sec) => {
    const matched = sec.querySelectorAll('[data-ov-card]:not([hidden])').length
    sec.hidden = matched === 0
    const countEl = sec.querySelector<HTMLElement>('[data-ov-group-count]')
    if (countEl) countEl.textContent = String(matched)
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
  <div class="lv-page">
    <header class="lv-head">
      <div class="lv-copy">
        <p class="ed-cat">@vue-static-template/lulu</p>
        <h1 class="ed-h1">{{ isEn ? enLuluUi.title : 'LuLu 组件库' }}</h1>
        <p v-if="isEn" class="ed-lead">{{ enLuluUi.description }}</p>
        <p v-else class="ed-lead">
          官方零 VDOM Vue 3 SFC 组件库：纯展示组件严格 0 B JS，交互组件编译为细粒度原生 DOM
          绑定，基于三层原生 CSS 设计令牌驱动亮/暗双色。
        </p>
        <div class="lv-actions">
          <a :href="gettingStartedHref" class="lv-link-primary">
            {{ isEn ? enLuluUi.quickStartCta : '快速上手' }} →
          </a>
          <a :href="themingHref" class="lv-link-secondary">
            {{ isEn ? enLuluUi.themingCta : '主题定制与排版' }}
          </a>
        </div>
      </div>

      <label class="lv-search">
        <svg
          class="lv-search-icon"
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.7"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.3-4.3" />
        </svg>
        <input
          name="ovSearch"
          type="search"
          class="lv-search-input"
          :placeholder="isEn ? enLuluUi.searchPlaceholder : '过滤组件名称或关键词...'"
          :aria-label="isEn ? enLuluUi.searchAriaLabel : '过滤组件总览'"
          @input="onSearchInput"
        />
      </label>
    </header>

    <div
      class="lv-tabs"
      role="tablist"
      :aria-label="isEn ? enLuluUi.filterAriaLabel : '按分类筛选组件'"
    >
      <button
        type="button"
        role="tab"
        class="lv-tab"
        :aria-selected="activeCategory === allLabel ? 'true' : 'false'"
        :class="activeCategory === allLabel ? 'is-active' : undefined"
        @click="selectCategory(allLabel)"
      >
        {{ allLabel }} ({{ allMetas.length }})
      </button>
      <button
        v-for="group in grouped"
        :key="group.category"
        type="button"
        role="tab"
        class="lv-tab"
        :aria-selected="activeCategory === group.category ? 'true' : 'false'"
        :class="activeCategory === group.category ? 'is-active' : undefined"
        @click="selectCategory(group.category)"
      >
        {{ group.category }} ({{ group.items.length }})
      </button>
    </div>

    <div ref="overviewGrid" class="lv-groups">
      <section v-for="group in grouped" :key="group.category" class="lv-group" data-ov-group="true">
        <div class="lv-group-head">
          <h2 class="lv-group-title">{{ group.category }}</h2>
          <span class="lv-group-count" data-ov-group-count="true">{{ group.items.length }}</span>
        </div>
        <div class="lv-grid">
          <a
            v-for="item in group.items"
            :key="item.slug"
            :href="href('/lulu/[slug]', { slug: item.slug })"
            class="lv-card"
            data-ov-card="true"
            :data-ov-category="group.category"
            :data-ov-search="item.searchText"
          >
            <div class="lv-card-head">
              <span class="lv-card-name">{{ item.name }}</span>
              <span class="lv-card-tier">{{ item.tierBadge }}</span>
            </div>
            <p class="lv-card-sub">{{ item.title }}</p>
            <p class="lv-card-summary">{{ item.summary }}</p>
          </a>
        </div>
      </section>
    </div>

    <div v-show="visibleCount === 0" class="lv-empty">
      <p class="lv-empty-title">{{ isEn ? enLuluUi.emptyTitle : '未找到匹配的组件' }}</p>
      <p class="lv-empty-desc">
        {{
          isEn
            ? enLuluUi.emptyDescription
            : '可尝试清除搜索关键词，或使用顶部 ⌘K 全局命令面板检索。'
        }}
      </p>
    </div>
  </div>
</template>
