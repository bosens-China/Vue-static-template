<script setup lang="ts">
import { href, usePage } from 'vite-plugin-vue-static'
import type { LuMenuGroup } from '@vue-static-template/lulu/types'
import SectionLayout from '@/components/SectionLayout.vue'
import { hooksNavGroups as navGroups } from '@/data/use'

const page = usePage()

const docsHref = href('/docs/[slug]', { slug: 'introduction' })
const componentsHref = href('/components/')
const apiHref = href('/api/[slug]', { slug: 'overview' })
const playgroundHref = href('/playground/')

const menuGroups: readonly LuMenuGroup[] = [
  ...navGroups.map((group) => ({
    title: group.title,
    items: group.items.map((item) => ({
      label: item.label,
      href: href('/use/[slug]', { slug: item.slug }),
      active: page.pathname === `/use/${item.slug}`,
      prerender: 'eager' as const,
    })),
  })),
  {
    title: '相关入口',
    items: [
      { label: '框架文档', href: docsHref, icon: 'book-open', prerender: 'eager' },
      { label: 'LuLu 组件库', href: componentsHref, icon: 'layout-grid', prerender: 'eager' },
      { label: '底层 & API', href: apiHref, icon: 'code', prerender: 'eager' },
      { label: '在线游乐场', href: playgroundHref, icon: 'terminal' },
    ],
  },
]
</script>

<template>
  <SectionLayout
    title="Hooks 目录"
    :menuGroups="menuGroups"
    siderPersistKey="vst-use"
    siderAriaLabel="Hooks 侧边导航"
    mobileAriaLabel="移动端 Hooks 目录"
  >
    <slot />
  </SectionLayout>
</template>
