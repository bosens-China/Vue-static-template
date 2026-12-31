<script setup lang="ts">
import { href, usePage } from 'vite-plugin-vue-static'
import EditorialLayout from '@/components/editorial/EditorialLayout.vue'
import { apiNavGroups as navGroups } from '@/data/api'
import { getSiteUi } from '@/i18n'
import { enApiGroupLabels, enApiPageMeta, enApiUi } from '@/i18n/en'

const page = usePage()
const isEn = page.locale === 'en'
const ui = getSiteUi(page.locale)
const normalizedPath = page.pathname.replace(/\.html$/, '').replace(/\/+$/, '') || '/'
const apiBase = isEn ? '/en/api' : '/api'

const docsHref = href('/docs/[slug]', { slug: 'introduction' })
const apiHref = href('/api/')
const playgroundHref = href('/playground/')

const navLinks = [
  { label: ui.nav.docs, href: docsHref },
  { label: ui.nav.playground, href: playgroundHref },
]

const sidebarGroups = [
  {
    title: isEn ? enApiUi.sidebarOverviewGroup : '总览',
    items: [
      {
        label: isEn ? enApiUi.sidebarIndexLabel : 'API 索引',
        href: apiHref,
        active: normalizedPath === apiBase || normalizedPath === `${apiBase}/index`,
      },
    ],
  },
  ...navGroups.map((group) => ({
    title: isEn ? (enApiGroupLabels[group.title] ?? group.title) : group.title,
    items: group.items.map((item) => ({
      label: isEn ? (enApiPageMeta[item.slug]?.title ?? item.label) : item.label,
      href: href('/api/[slug]', { slug: item.slug }),
      active: normalizedPath === `${apiBase}/${item.slug}`,
    })),
  })),
]
</script>

<template>
  <EditorialLayout
    siteBrand="framework"
    :siteName="isEn ? 'API Reference' : 'API 参考'"
    :siteHref="apiHref"
    :navLinks="navLinks"
    :sidebarGroups="sidebarGroups"
    :sidebarAriaLabel="isEn ? 'API sidebar navigation' : 'API 侧边导航'"
    :mobileTitle="isEn ? enApiUi.sidebarTitle : 'API 目录'"
    :mobileAriaLabel="isEn ? 'Mobile API index' : '移动端 API 目录'"
  >
    <slot />
  </EditorialLayout>
</template>
