<script setup lang="ts">
import { href, usePage } from 'vite-plugin-vue-static'
import type { LuMenuGroup } from '@vue-static-template/lulu/types'
import SectionLayout from '@/components/SectionLayout.vue'
import { docsNavGroups as navGroups } from '@/data/docs'

const page = usePage()

const componentsHref = href('/components/')
const useHref = href('/use/[slug]', { slug: 'overview' })
const apiHref = href('/api/[slug]', { slug: 'overview' })
const playgroundHref = href('/playground/')

const menuGroups: readonly LuMenuGroup[] = [
  ...navGroups.map((group) => ({
    title: group.title,
    items: group.items.map((item) => ({
      label: item.label,
      href: href('/docs/[slug]', { slug: item.slug }),
      active: page.pathname === `/docs/${item.slug}`,
      prerender: 'eager' as const,
    })),
  })),
  {
    title: '更多频道',
    items: [
      { label: 'LuLu 组件库', href: componentsHref, icon: 'layout-grid', prerender: 'eager' },
      { label: 'Hooks', href: useHref, icon: 'zap', prerender: 'eager' },
      { label: '底层 & API', href: apiHref, icon: 'code', prerender: 'eager' },
      { label: '在线游乐场', href: playgroundHref, icon: 'terminal' },
    ],
  },
]
</script>

<template>
  <SectionLayout
    title="文档目录"
    :menuGroups="menuGroups"
    siderPersistKey="vst-docs"
    siderAriaLabel="文档侧边导航"
    mobileAriaLabel="移动端文档目录"
  >
    <slot />
  </SectionLayout>
</template>
