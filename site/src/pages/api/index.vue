<script setup lang="ts">
import '@/styles/api-index.css'
import { definePageMeta, ref, usePage, useTemplateRef } from 'vite-plugin-vue-static'
import LuEmpty from '@vue-static-template/lulu/LuEmpty.vue'
import LuInput from '@vue-static-template/lulu/LuInput.vue'
import LuTag from '@vue-static-template/lulu/LuTag.vue'
import { apiIndexGroups } from '@/data/api'

definePageMeta({
  title: 'API 参考 · Vue Static Template',
  description:
    'Vue Static Template 全部公开 API 字典索引：按单文件组件宏、响应式原语、Vite 8 插件、CLI 与官方扩展包快速筛选并直达符号详情。',
  lang: 'zh-CN',
})

const page = usePage()
const groups = apiIndexGroups
const totalSymbols = groups.reduce(
  (sum, group) => sum + group.categories.reduce((catSum, cat) => catSum + cat.items.length, 0),
  0,
)

const indexHost = useTemplateRef<HTMLElement>('apiIndexHost')
const activeGroup = ref('全部')
const keyword = ref('')
const visibleCount = ref(totalSymbols)

function applyFilters(groupName: string, kw: string) {
  const host = indexHost.value
  if (!host) {
    return
  }
  const needle = kw.trim().toLowerCase()
  let count = 0

  host.querySelectorAll<HTMLElement>('[data-api-item]').forEach((el) => {
    const itemGroup = el.dataset.apiGroup ?? ''
    const search = el.dataset.apiSearch ?? ''
    const matched =
      (groupName === '全部' || itemGroup === groupName) &&
      (needle.length === 0 || search.includes(needle))
    el.hidden = !matched
    if (matched) {
      count += 1
    }
  })

  host.querySelectorAll<HTMLElement>('[data-api-category]').forEach((catEl) => {
    const matched = catEl.querySelectorAll('[data-api-item]:not([hidden])').length
    catEl.hidden = matched === 0
  })

  host.querySelectorAll<HTMLElement>('[data-api-group-sec]').forEach((secEl) => {
    const matched = secEl.querySelectorAll('[data-api-item]:not([hidden])').length
    secEl.hidden = matched === 0
    const countEl = secEl.querySelector<HTMLElement>('[data-api-group-count]')
    if (countEl) {
      countEl.textContent = String(matched)
    }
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
        <div class="api-index-tags">
          <LuTag variant="primary" size="sm">API 参考</LuTag>
          <LuTag variant="default" appearance="outline" size="sm">一符号一锚点</LuTag>
        </div>
        <h1 class="api-index-title">API 索引</h1>
        <p class="api-index-desc">
          按功能域组织的完整符号字典。输入名称或关键词实时筛选，点击任意 API 直达类型签名与示例。
        </p>
      </div>

      <div class="api-index-search" @input="onSearchInput">
        <LuInput
          name="apiFilter"
          type="search"
          size="sm"
          prefix-icon="search"
          placeholder="过滤 API（如 ref、usePage、vueStatic）..."
          aria-label="过滤 API 索引"
        />
      </div>
    </header>

    <div class="api-index-tabs" role="tablist" aria-label="按模块筛选 API">
      <button
        type="button"
        role="tab"
        class="api-idx-tab"
        :aria-selected="activeGroup === '全部' ? 'true' : 'false'"
        :class="activeGroup === '全部' ? 'api-idx-tab--active' : undefined"
        @click="selectGroup('全部')"
      >
        全部 ({{ totalSymbols }})
      </button>
      <button
        v-for="group in groups"
        :key="group.group"
        type="button"
        role="tab"
        class="api-idx-tab"
        :aria-selected="activeGroup === group.group ? 'true' : 'false'"
        :class="activeGroup === group.group ? 'api-idx-tab--active' : undefined"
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
                <a :href="page.rootPrefix + item.path" class="api-idx-link">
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
      <LuEmpty
        icon="search"
        title="未找到匹配的 API"
        description="尝试更换关键词，或按 ⌘K 使用全站命令面板检索指南和组件。"
      />
    </div>
  </div>
</template>
