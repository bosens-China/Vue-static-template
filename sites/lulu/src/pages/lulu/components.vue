<script setup lang="ts">
import '@/styles/overview.css'
import { definePageMeta, href, usePage, useTemplateRef } from 'vite-plugin-vue-static'
import LuTag from '@vue-static-template/lulu/LuTag.vue'
import { groupComponentsByCategory, loadAllComponentMetas } from '@/data/components.js'
import { enLuluComponentMeta } from '@/data/en/components.js'
import { enLuluCategoryLabels, enLuluUi, zhLuluUi } from '@/data/en/ui.js'

const page = usePage()
const isEn = page.locale === 'en'
const ui = isEn ? enLuluUi : zhLuluUi

definePageMeta({
  title: ui.catalogMetaTitle,
  description: ui.catalogMetaDescription,
})

const allLabel = ui.allLabel
const allMetas = loadAllComponentMetas()
const staticCount = allMetas.filter((item) => item.isZeroJs).length
const interactiveCount = allMetas.length - staticCount

const grouped = groupComponentsByCategory(allMetas).map((group, idx) => {
  const categoryLabel = isEn
    ? (enLuluCategoryLabels[group.category] ?? group.category)
    : group.category
  return {
    anchorId: `cat-${idx + 1}`,
    category: categoryLabel,
    items: group.items.map((item) => {
      const en = isEn ? enLuluComponentMeta[item.slug] : undefined
      const title = en?.title ?? item.title
      const summary = en?.summary ?? item.summary
      const tierBadge = en?.tierLabel ?? (item.isZeroJs ? '0 B JS' : '交互')
      const aliasText = item.aliases.join(' ')
      return {
        ...item,
        title,
        summary,
        tierBadge,
        tierKey: item.isZeroJs ? 'static' : 'interactive',
        aliasLabel: item.aliases.length > 0 ? `+ ${item.aliases.join(', ')}` : '',
        searchText:
          `${item.name} ${item.slug} ${aliasText} ${title} ${item.title} ${categoryLabel} ${summary}`.toLowerCase(),
      }
    }),
  }
})

const toolbarEl = useTemplateRef<HTMLElement>('ovToolbar')
const gridHost = useTemplateRef<HTMLElement>('overviewGrid')
const emptyEl = useTemplateRef<HTMLElement>('ovEmpty')

let activeCat = ''
let activeTier = 'all'
let keyword = ''

function applyFilters() {
  const host = gridHost.value
  if (!host) return
  const needle = keyword.trim().toLowerCase()
  let count = 0
  host.querySelectorAll<HTMLElement>('[data-ov-card]').forEach((card) => {
    const cCat = card.dataset.ovCategory ?? ''
    const cTier = card.dataset.ovTier ?? ''
    const cSearch = card.dataset.ovSearch ?? ''
    const ok =
      (!activeCat || cCat === activeCat) &&
      (activeTier === 'all' || cTier === activeTier) &&
      (needle.length === 0 || cSearch.includes(needle))
    card.hidden = !ok
    if (ok) count += 1
  })
  host.querySelectorAll<HTMLElement>('[data-ov-group]').forEach((sec) => {
    const matched = sec.querySelectorAll('[data-ov-card]:not([hidden])').length
    sec.hidden = matched === 0
    const countEl = sec.querySelector<HTMLElement>('[data-ov-group-count]')
    if (countEl) countEl.textContent = String(matched)
  })
  if (emptyEl.value) emptyEl.value.hidden = count !== 0
}

function onToolbarClick(event: MouseEvent) {
  const target = event.target as HTMLElement | null
  const toolbar = toolbarEl.value
  if (!target || !toolbar) return

  const tierBtn = target.closest<HTMLButtonElement>('[data-tier-btn]')
  if (tierBtn) {
    activeTier = tierBtn.dataset.tierBtn || 'all'
    toolbar.querySelectorAll<HTMLButtonElement>('[data-tier-btn]').forEach((btn) => {
      const on = btn === tierBtn
      btn.classList.toggle('is-active', on)
      btn.setAttribute('aria-pressed', on ? 'true' : 'false')
    })
    applyFilters()
    return
  }

  const catBtn = target.closest<HTMLButtonElement>('[data-cat-btn]')
  if (catBtn) {
    activeCat = catBtn.dataset.catBtn ?? ''
    toolbar.querySelectorAll<HTMLButtonElement>('[data-cat-btn]').forEach((btn) => {
      const on = btn === catBtn
      btn.classList.toggle('is-active', on)
      btn.setAttribute('aria-selected', on ? 'true' : 'false')
    })
    applyFilters()
  }
}

function onSearchInput(event: Event) {
  const target = event.target as HTMLInputElement | null
  keyword = target?.value ?? ''
  applyFilters()
}
</script>

<template>
  <div class="lulu-ov">
    <header class="lulu-ov-header">
      <p class="lulu-ov-eyebrow">{{ ui.heroEyebrow }}</p>
      <h1 class="lulu-ov-h1">{{ ui.catalogTitle }}</h1>
      <p class="lulu-ov-lead">{{ ui.catalogLead }}</p>

      <div class="lulu-ov-stats">
        <LuTag variant="primary" size="sm">
          {{ isEn ? '54 Exports · 8 Categories' : '54 个导出组件 · 8 大分类' }}
        </LuTag>
        <LuTag variant="success" size="sm">
          {{ isEn ? `${staticCount} Static (0 B JS)` : `${staticCount} 个纯静态 (0 B JS)` }}
        </LuTag>
        <LuTag variant="default" appearance="outline" size="sm">
          {{
            isEn ? `${interactiveCount} Progressive Interactive` : `${interactiveCount} 个按需交互`
          }}
        </LuTag>
      </div>
    </header>

    <section ref="ovToolbar" class="lulu-ov-toolbar" @click="onToolbarClick">
      <div class="lulu-ov-filter-row">
        <label class="lulu-ov-search">
          <span class="lulu-ov-search-icon" aria-hidden="true">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
          </span>
          <input
            name="ovSearch"
            type="search"
            class="lulu-ov-search-input"
            :placeholder="ui.searchPlaceholder"
            :aria-label="ui.searchAriaLabel"
            @input="onSearchInput"
          />
        </label>

        <div class="lulu-tier-group" role="group" :aria-label="ui.tierFilterAriaLabel">
          <button
            type="button"
            class="lulu-tier-btn is-active"
            data-tier-btn="all"
            aria-pressed="true"
          >
            {{ ui.tierAll }}
          </button>
          <button type="button" class="lulu-tier-btn" data-tier-btn="static" aria-pressed="false">
            {{ ui.tierStatic }} ({{ staticCount }})
          </button>
          <button
            type="button"
            class="lulu-tier-btn"
            data-tier-btn="interactive"
            aria-pressed="false"
          >
            {{ ui.tierInteractive }} ({{ interactiveCount }})
          </button>
        </div>
      </div>

      <div class="lulu-cat-pills" role="tablist" :aria-label="ui.filterAriaLabel">
        <button
          type="button"
          role="tab"
          class="lulu-cat-pill is-active"
          data-cat-btn=""
          aria-selected="true"
        >
          {{ allLabel }} ({{ allMetas.length }})
        </button>
        <button
          v-for="group in grouped"
          :key="group.category"
          type="button"
          role="tab"
          class="lulu-cat-pill"
          :data-cat-btn="group.category"
          aria-selected="false"
        >
          {{ group.category }} ({{ group.items.length }})
        </button>
      </div>
    </section>

    <div ref="overviewGrid" class="lulu-ov-groups">
      <section
        v-for="group in grouped"
        :id="group.anchorId"
        :key="group.category"
        class="lulu-ov-group"
        data-ov-group="true"
      >
        <div class="lulu-ov-group-head">
          <h2 class="lulu-ov-group-title">{{ group.category }}</h2>
          <span class="lulu-ov-group-count" data-ov-group-count="true">{{
            group.items.length
          }}</span>
        </div>
        <div class="lulu-ov-grid">
          <a
            v-for="item in group.items"
            :key="item.slug"
            :href="href('/lulu/[slug]', { slug: item.slug })"
            class="lulu-ov-card"
            data-ov-card="true"
            :data-ov-category="group.category"
            :data-ov-tier="item.tierKey"
            :data-ov-search="item.searchText"
          >
            <div class="lulu-ov-card-head">
              <span class="lulu-ov-card-name">{{ item.name }}</span>
              <LuTag :variant="item.isZeroJs ? 'success' : 'primary'" size="sm">
                {{ item.tierBadge }}
              </LuTag>
            </div>
            <p class="lulu-ov-card-sub">{{ item.title }}</p>
            <p class="lulu-ov-card-summary">{{ item.summary }}</p>
            <span v-if="item.aliasLabel" class="lulu-ov-aliases">{{ item.aliasLabel }}</span>
          </a>
        </div>
      </section>
    </div>

    <div ref="ovEmpty" hidden class="lulu-ov-empty">
      <p class="lulu-ov-empty-title">{{ ui.emptyTitle }}</p>
      <p class="lulu-ov-empty-desc">{{ ui.emptyDescription }}</p>
    </div>
  </div>
</template>
