<script setup lang="ts">
import { href, usePage } from 'vite-plugin-vue-static'
import type { LuMenuGroup } from '@vue-static-template/lulu/types'
import SectionLayout from '@/components/SectionLayout.vue'
import { apiNavGroups as navGroups } from '@/data/api'

const page = usePage()

const docsHref = href('/docs/[slug]', { slug: 'introduction' })
const componentsHref = href('/components/')
const useHref = href('/use/[slug]', { slug: 'overview' })
const playgroundHref = href('/playground/')

const menuGroups: readonly LuMenuGroup[] = [
  ...navGroups.map((group) => ({
    title: group.title,
    items: group.items.map((item) => ({
      label: item.label,
      href: href('/api/[slug]', { slug: item.slug }),
      active: page.pathname === `/api/${item.slug}`,
      prerender: 'eager' as const,
    })),
  })),
  {
    title: '相关入口',
    items: [
      { label: '框架文档', href: docsHref, icon: 'book-open', prerender: 'eager' },
      { label: 'LuLu 组件库', href: componentsHref, icon: 'layout-grid', prerender: 'eager' },
      { label: 'Hooks', href: useHref, icon: 'zap', prerender: 'eager' },
      { label: '在线游乐场', href: playgroundHref, icon: 'terminal' },
    ],
  },
]
</script>

<template>
  <SectionLayout
    title="底层 & API 目录"
    :menuGroups="menuGroups"
    siderPersistKey="vst-api"
    siderAriaLabel="API 侧边导航"
    mobileAriaLabel="移动端 API 目录"
  >
    <slot />
  </SectionLayout>
</template>
