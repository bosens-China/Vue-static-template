<script setup lang="ts">
import '@/styles/api-index.css'
import { definePageMeta, ref, usePage, useTemplateRef } from 'vite-plugin-vue-static'
import { apiIndexGroups } from '@/data/api'
import { stripInlineMarkdown } from '@/data/markdown-inline'
import { enApiGroupLabels, enApiPageMeta, enApiUi, enHooksEntries } from '@/i18n/en'

const page = usePage()
const isEn = page.locale === 'en'

definePageMeta({
  title: isEn ? enApiUi.indexMetaTitle : 'API 参考 · Vue Static Template',
  description: isEn
    ? enApiUi.indexMetaDescription
    : 'Vue Static Template 全部公开 API 字典索引：按单文件组件宏、响应式原语、Vite 8 插件、CLI 与官方扩展包快速筛选并直达符号详情。',
})

const localePrefix = isEn ? `${page.rootPrefix}en/` : page.rootPrefix
const allLabel = isEn ? enApiUi.allTab : '全部'

const enHooksBySlug = new Map(enHooksEntries.map((entry) => [entry.slug, entry]))

const groups = apiIndexGroups.map((group) => ({
  group: isEn ? (enApiGroupLabels[group.group] ?? group.group) : group.group,
  categories: group.categories.map((cat) => {
    const firstPath = cat.items[0]?.path ?? ''
    const apiSlugMatch = firstPath.match(/^api\/([^.]+)\.html/)
    if (isEn && apiSlugMatch) {
      const enMeta = enApiPageMeta[apiSlugMatch[1]!]
      return { title: enMeta?.title ?? cat.title, items: cat.items }
    }
    const hooksSlugMatch = firstPath.match(/^hooks\/([^.]+)\.html/)
    const enHook = isEn && hooksSlugMatch ? enHooksBySlug.get(hooksSlugMatch[1]!) : undefined
    if (enHook) {
      const secById = new Map(enHook.sections.map((sec) => [sec.id, sec]))
      return {
        title: enHook.title,
        items: cat.items.map((item) => {
          const hashId = item.path.split('#')[1] ?? ''
          const sec = secById.get(hashId)
          if (!sec) return item
          const summary = stripInlineMarkdown(sec.paragraphs[0] ?? '')
          return {
            ...item,
            name: sec.heading,
            summary,
            keywords: `${sec.heading} ${summary} ${enHook.title} ${enHook.group}`.toLowerCase(),
          }
        }),
      }
    }
    return { title: cat.title, items: cat.items }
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
  <div class="api-index-page">
    <header class="api-index-hero">
      <div class="api-index-copy">
        <p class="api-index-cat">{{ isEn ? 'Reference' : '参考手册' }}</p>
        <h1 class="api-index-title">{{ isEn ? enApiUi.indexTitle : 'API 索引' }}</h1>
        <p class="api-index-desc">
          {{
            isEn
              ? enApiUi.indexDescription
              : '按功能域组织的完整符号字典。输入名称或关键词实时筛选，点击任意 API 直达类型签名与示例。'
          }}
        </p>
      </div>

      <label class="api-index-search">
        <svg
          class="api-index-search-icon"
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
          name="apiFilter"
          type="search"
          class="api-index-input"
          :placeholder="isEn ? enApiUi.searchPlaceholder : '过滤 API（如 ref、usePage、vueStatic）'"
          :aria-label="isEn ? enApiUi.searchAriaLabel : '过滤 API 索引'"
          @input="onSearchInput"
        />
      </label>
    </header>

    <div
      class="api-index-tabs"
      role="tablist"
      :aria-label="isEn ? enApiUi.filterAriaLabel : '按模块筛选 API'"
    >
      <button
        type="button"
        role="tab"
        class="api-idx-tab"
        :aria-selected="activeGroup === allLabel ? 'true' : 'false'"
        :class="activeGroup === allLabel ? 'is-active' : undefined"
        @click="selectGroup(allLabel)"
      >
        {{ allLabel }} · {{ totalSymbols }}
      </button>
      <button
        v-for="group in groups"
        :key="group.group"
        type="button"
        role="tab"
        class="api-idx-tab"
        :aria-selected="activeGroup === group.group ? 'true' : 'false'"
        :class="activeGroup === group.group ? 'is-active' : undefined"
        @click="selectGroup(group.group)"
      >
        {{ group.group }}
      </button>
    </div>

    <div ref="apiIndexHost" class="api-index-groups">
      <section
        v-for="group in groups"
        :key="group.group"
        class="api-idx-group"
        data-api-group-sec="true"
      >
        <div class="api-idx-group-head">
          <h2 class="api-idx-group-title">{{ group.group }}</h2>
          <span class="api-idx-count" data-api-group-count="true">
            {{ group.categories.reduce((sum, cat) => sum + cat.items.length, 0) }}
          </span>
        </div>

        <div class="api-idx-categories">
          <div
            v-for="cat in group.categories"
            :key="cat.title"
            class="api-idx-card"
            data-api-category="true"
          >
            <h3 class="api-idx-cat-title">{{ cat.title }}</h3>
            <ul class="api-idx-list">
              <li
                v-for="item in cat.items"
                :key="item.path"
                class="api-idx-item"
                data-api-item="true"
                :data-api-group="group.group"
                :data-api-search="item.keywords"
              >
                <a :href="localePrefix + item.path" class="api-idx-link">
                  <span class="api-idx-name">{{ item.name }}</span>
                  <span v-if="item.badge" class="api-idx-badge">{{ item.badge }}</span>
                </a>
                <p class="api-idx-summary">{{ item.summary }}</p>
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>

    <div v-show="visibleCount === 0" class="api-idx-empty">
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.3-4.3" />
      </svg>
      <p class="api-idx-empty-title">{{ isEn ? enApiUi.emptyTitle : '未找到匹配的 API' }}</p>
      <p class="api-idx-empty-desc">
        {{
          isEn
            ? enApiUi.emptyDescription
            : '尝试更换关键词，或按 ⌘K 使用全站命令面板检索指南和组件。'
        }}
      </p>
    </div>
  </div>
</template>
