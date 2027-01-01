<script setup lang="ts">
import { href, usePage } from 'vite-plugin-vue-static'
import FrameworkShell from '@/components/shell/FrameworkShell.vue'
import SidebarNav from '@/components/shell/SidebarNav.vue'
import { apiNavGroups } from '@/data/api'
import { enApiGroupLabels, enApiPageMeta, enApiUi } from '@/i18n/api-en'

const page = usePage()
const isEn = page.locale === 'en'
const normalizedPath = page.pathname.replace(/\.html$/, '').replace(/\/+$/, '') || '/'
const apiBase = isEn ? '/en/framework/api' : '/framework/api'
const isApiIndex =
  normalizedPath === apiBase ||
  normalizedPath === `${apiBase}/index` ||
  normalizedPath.endsWith('/framework/api') ||
  normalizedPath.endsWith('/framework/api/index')
const localePrefix = isEn ? `${page.rootPrefix}en/` : page.rootPrefix

const apiHref = href('/framework/api/')
const hooksHref = `${localePrefix}hooks/`

const SIDEBAR_SHORT_LABELS: Record<string, string> = {
  markdown: 'markdown',
  node: 'node',
  core: 'core',
}

const sidebarGroups = [
  {
    title: isEn ? enApiUi.sidebarOverviewGroup : '总览',
    items: [
      {
        label: isEn ? enApiUi.sidebarIndexLabel : 'API 索引',
        href: apiHref,
        active: isApiIndex,
      },
    ],
  },
  ...apiNavGroups.map((group) => ({
    title: isEn ? (enApiGroupLabels[group.title] ?? group.title) : group.title,
    items: group.items.map((item) => ({
      label:
        SIDEBAR_SHORT_LABELS[item.slug] ??
        (isEn ? (enApiPageMeta[item.slug]?.title ?? item.label) : item.label),
      href: href('/framework/api/[slug]', { slug: item.slug }),
      active: normalizedPath === `${apiBase}/${item.slug}`,
    })),
  })),
  {
    title: isEn ? enApiUi.sidebarEcosystemGroup : '生态扩展',
    items: [
      {
        label: isEn ? enApiUi.sidebarHooksLink : 'Hooks (use)',
        href: hooksHref,
        active: false,
        external: true,
      },
    ],
  },
]

const activeLabel =
  sidebarGroups.flatMap((group) => group.items).find((item) => item.active)?.label ??
  (isEn ? enApiUi.sidebarTitle : 'API 目录')
</script>

<template>
  <FrameworkShell
    activeTab="api"
    :hideSidebar="isApiIndex"
    :sidebarAriaLabel="isEn ? 'API sidebar navigation' : 'API 侧边导航'"
    :mobileTitle="isEn ? enApiUi.sidebarTitle : 'API 目录'"
    :activeLabel="activeLabel"
  >
    <template #sidebar>
      <SidebarNav :groups="sidebarGroups" />
    </template>
    <template #drawer-sidebar>
      <SidebarNav :groups="sidebarGroups" />
    </template>
    <slot />
  </FrameworkShell>
</template>
