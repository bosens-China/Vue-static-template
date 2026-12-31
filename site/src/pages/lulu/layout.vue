<script setup lang="ts">
import '@vue-static-template/lulu/tokens.css'
import '@/styles/theme.css'
import { href, usePage } from 'vite-plugin-vue-static'
import EditorialLayout from '@/components/editorial/EditorialLayout.vue'
import {
  groupComponentsByCategory,
  loadAllComponentMetas,
  loadAllLuluGuideMetas,
} from '@/data/lulu/index.js'
import { enLuluCategoryLabels, enLuluGuides, enLuluUi } from '@/i18n/en'

const page = usePage()
const isEn = page.locale === 'en'
const normalizedPath = page.pathname.replace(/\.html$/, '').replace(/\/+$/, '') || '/'
const luluBase = isEn ? '/en/lulu' : '/lulu'

const guides = loadAllLuluGuideMetas()
const allComponents = loadAllComponentMetas()
const componentGroups = groupComponentsByCategory(allComponents)

const overviewHref = href('/lulu/')
const gettingStartedHref = href('/lulu/[slug]', { slug: 'getting-started' })
const themingHref = href('/lulu/[slug]', { slug: 'theming' })

const navLinks = [
  {
    label: isEn ? 'Overview' : '总览',
    href: overviewHref,
    active: normalizedPath === luluBase || normalizedPath === `${luluBase}/index`,
  },
  {
    label: isEn ? 'Quick Start' : '快速上手',
    href: gettingStartedHref,
    active: normalizedPath === `${luluBase}/getting-started`,
  },
  {
    label: isEn ? 'Theming' : '主题定制',
    href: themingHref,
    active: normalizedPath === `${luluBase}/theming`,
  },
]

const sidebarGroups = [
  {
    title: isEn ? enLuluUi.sidebarGuidesGroup : '概览与指南',
    items: [
      {
        label: isEn ? enLuluUi.sidebarOverviewLabel : '组件总览',
        href: overviewHref,
        active: normalizedPath === luluBase || normalizedPath === `${luluBase}/index`,
      },
      ...guides.map((guide) => ({
        label: isEn ? (enLuluGuides[guide.slug]?.title ?? guide.title) : guide.title,
        href: href('/lulu/[slug]', { slug: guide.slug }),
        active: normalizedPath === `${luluBase}/${guide.slug}`,
      })),
    ],
  },
  ...componentGroups.map((group) => ({
    title: isEn ? (enLuluCategoryLabels[group.category] ?? group.category) : group.category,
    items: group.items.map((item) => ({
      label: item.name,
      href: href('/lulu/[slug]', { slug: item.slug }),
      active: normalizedPath === `${luluBase}/${item.slug}`,
    })),
  })),
]
</script>

<template>
  <EditorialLayout
    siteBrand="lulu"
    siteName="LuLu UI"
    :siteHref="overviewHref"
    :navLinks="navLinks"
    :sidebarGroups="sidebarGroups"
    :sidebarAriaLabel="isEn ? 'LuLu UI sidebar navigation' : '组件侧边导航'"
    :mobileTitle="isEn ? enLuluUi.sidebarTitle : '组件目录'"
    :mobileAriaLabel="isEn ? 'Mobile component menu' : '移动端组件目录'"
  >
    <slot />
  </EditorialLayout>
</template>
