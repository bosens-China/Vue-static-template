<script setup lang="ts">
import '@/styles/article/api-index.css'
import { definePageMeta, ref, usePage, useTemplateRef } from 'vite-plugin-vue-static'
import { apiIndexGroups } from '@/data/api'
import { enApiGroupLabels, enApiItemTitles, enApiPageMeta, enApiUi } from '@/i18n/api-en'

const page = usePage()
const isEn = page.locale === 'en'

definePageMeta({
  title: isEn ? enApiUi.indexMetaTitle : 'API 参考 · Vue Static Template',
  description: isEn
    ? enApiUi.indexMetaDescription
    : 'Vue Static Template 全部公开 API 字典索引：按单文件组件宏、响应式原语、Vite 8 插件、CLI 与官方扩展包快速筛选并直达符号详情。',
})

const localePrefix = isEn ? `${page.rootPrefix}en/` : page.rootPrefix
const hooksHref = `${localePrefix}hooks/`
const allLabel = isEn ? enApiUi.allTab : '全部'

const groups = apiIndexGroups.map((group) => ({
  group: isEn ? (enApiGroupLabels[group.group] ?? group.group) : group.group,
  categories: group.categories.map((cat) => {
    const firstPath = cat.items[0]?.path ?? ''
    const apiSlugMatch = firstPath.match(/^framework\/api\/([^.]+)\.html/)
    const enMeta = isEn && apiSlugMatch ? enApiPageMeta[apiSlugMatch[1]!] : undefined
    return {
      title: enMeta?.title ?? cat.title,
      items: isEn
        ? cat.items.map((item) => {
            const hashIdx = item.path.indexOf('#')
            const itemId = hashIdx >= 0 ? item.path.slice(hashIdx + 1) : ''
            const enName = itemId ? enApiItemTitles[itemId] : undefined
            return enName ? { ...item, name: enName } : item
          })
        : cat.items,
    }
  }),
}))

const totalSymbols = groups.reduce(
  (sum, group) => sum + group.categories.reduce((catSum, cat) => catSum + cat.items.length, 0),
  0,
)

const indexHost = useTemplateRef<HTMLElement>('apiIndexHost')
const activeGroup = ref(allLabel)
const keyword = ref('')
const visibleCount = ref(totalSymbols)

function applyFilters(groupName: string, kw: string) {
  const host = indexHost.value
  if (!host) return
  const needle = kw.trim().toLowerCase()
  let count = 0

  host.querySelectorAll<HTMLElement>('[data-api-item]').forEach((el) => {
    const itemGroup = el.dataset.apiGroup ?? ''
    const search = el.dataset.apiSearch ?? ''
    const matched =
      (groupName === allLabel || itemGroup === groupName) &&
      (needle.length === 0 || search.includes(needle))
    el.hidden = !matched
    if (matched) count += 1
  })

  host.querySelectorAll<HTMLElement>('[data-api-category]').forEach((catEl) => {
    const matched = catEl.querySelectorAll('[data-api-item]:not([hidden])').length
    catEl.hidden = matched === 0
  })

  host.querySelectorAll<HTMLElement>('[data-api-group-sec]').forEach((secEl) => {
    const matched = secEl.querySelectorAll('[data-api-item]:not([hidden])').length
    secEl.hidden = matched === 0
    const countEl = secEl.querySelector<HTMLElement>('[data-api-group-count]')
    if (countEl) countEl.textContent = String(matched)
  })

  visibleCount.value = count
}

function selectGroup(name: string) {
  activeGroup.value = name
  applyFilters(name, keyword.value)
}

function onSearchInput(event: Event) {
  const target = event.target as HTMLInputElement | null
  keyword.value = target?.value ?? ''
  applyFilters(activeGroup.value, keyword.value)
}
</script>

<template>
  <main class="fw-api-idx">
    <header class="fw-api-hero">
      <div class="fw-api-hero-copy">
        <p class="fw-cat">{{ isEn ? 'Reference' : '参考手册' }}</p>
        <h1 class="fw-h1">{{ isEn ? enApiUi.indexTitle : 'API 索引' }}</h1>
        <p class="fw-lead">
          {{
            isEn
              ? enApiUi.indexDescription
              : '按功能域组织的完整符号字典。输入名称或关键词实时筛选，点击任意 API 直达类型签名与示例。'
          }}
        </p>
      </div>

      <label class="fw-api-search">
        <svg class="fw-svg" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="11" cy="11" r="7.5" />
          <path d="m20 20-3.8-3.8" />
        </svg>
        <input
          name="apiFilter"
          type="search"
          :placeholder="isEn ? enApiUi.searchPlaceholder : '过滤 API（如 ref、usePage、vueStatic）'"
          :aria-label="isEn ? enApiUi.searchAriaLabel : '过滤 API 索引'"
          @input="onSearchInput"
        />
      </label>
    </header>

    <div
      class="fw-api-tabs"
      role="tablist"
      :aria-label="isEn ? enApiUi.filterAriaLabel : '按模块筛选 API'"
    >
      <button
        type="button"
        role="tab"
        class="fw-api-tab"
        :aria-selected="activeGroup === allLabel ? 'true' : 'false'"
        :class="activeGroup === allLabel ? 'is-active' : undefined"
        @click="selectGroup(allLabel)"
      >
        <span>{{ allLabel }}</span>
        <span class="fw-api-tab-count">{{ totalSymbols }}</span>
      </button>
      <button
        v-for="group in groups"
        :key="group.group"
        type="button"
        role="tab"
        class="fw-api-tab"
        :aria-selected="activeGroup === group.group ? 'true' : 'false'"
        :class="activeGroup === group.group ? 'is-active' : undefined"
        @click="selectGroup(group.group)"
      >
        {{ group.group }}
      </button>
    </div>

    <div ref="apiIndexHost">
      <section
        v-for="group in groups"
        :key="group.group"
        class="fw-api-group"
        data-api-group-sec="true"
      >
        <div class="fw-api-group-head">
          <h2>{{ group.group }}</h2>
          <span class="fw-api-count" data-api-group-count="true">
            {{ group.categories.reduce((sum, cat) => sum + cat.items.length, 0) }}
          </span>
        </div>

        <div class="fw-api-cats">
          <div
            v-for="cat in group.categories"
            :key="cat.title"
            class="fw-api-cat"
            data-api-category="true"
          >
            <h3>{{ cat.title }}</h3>
            <ul class="fw-api-list">
              <li
                v-for="item in cat.items"
                :key="item.path"
                data-api-item="true"
                :data-api-group="group.group"
                :data-api-search="item.keywords"
              >
                <a :href="localePrefix + item.path" class="fw-api-link" :title="item.summary">
                  {{ item.name }}
                </a>
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>

    <div v-show="visibleCount === 0" class="fw-api-empty">
      <p>{{ isEn ? enApiUi.emptyTitle : '未找到匹配的 API' }}</p>
      <p>
        {{
          isEn
            ? enApiUi.emptyDescription
            : '尝试更换关键词，或按 ⌘K 使用文档搜索面板检索指南与符号。'
        }}
      </p>
    </div>

    <aside class="fw-api-ext-card">
      <div>
        <h2>
          {{ isEn ? enApiUi.hooksCardTitle : '组合式函数与共享 Store（@vue-static-template/use）' }}
        </h2>
        <p>
          {{
            isEn
              ? enApiUi.hooksCardDesc
              : '需要查阅 defineStore()、useLocalStorage()、防抖节流或 DOM 观察器？请前往独立的 Hooks 文档子站。'
          }}
        </p>
      </div>
      <a :href="hooksHref" class="fw-api-ext-link">
        <span>{{ isEn ? enApiUi.hooksCardCta : '前往 Hooks 文档' }}</span>
        <svg class="fw-svg" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 17 17 7M7 7h10v10" />
        </svg>
      </a>
    </aside>
  </main>
</template>
