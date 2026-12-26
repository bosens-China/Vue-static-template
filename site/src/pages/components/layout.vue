<script setup lang="ts">
import { href, usePage } from 'vite-plugin-vue-static'
import type { LuMenuGroup } from '@vue-static-template/lulu/types'
import SectionLayout from '@/components/SectionLayout.vue'
import {
  groupComponentsByCategory,
  loadAllComponentMetas,
  loadAllLuluGuideMetas,
} from '@/data/lulu/index.js'

const page = usePage()
const normalizedPath = page.pathname.replace(/\.html$/, '').replace(/\/+$/, '') || '/'

const guides = loadAllLuluGuideMetas()
const allComponents = loadAllComponentMetas()
const componentGroups = groupComponentsByCategory(allComponents)

const menuGroups: readonly LuMenuGroup[] = [
  {
    title: '概览与指南',
    items: [
      {
        label: '组件总览',
        href: href('/components/'),
        icon: 'layout-grid',
        badge: String(allComponents.length),
        active: normalizedPath === '/components' || normalizedPath === '/components/index',
        prerender: 'eager' as const,
      },
      ...guides.map((guide) => ({
        label: guide.title,
        href: href('/components/[slug]', { slug: guide.slug }),
        icon: guide.slug === 'theming' ? ('palette' as const) : ('book-open' as const),
        active: normalizedPath === `/components/${guide.slug}`,
        prerender: 'eager' as const,
      })),
    ],
  },
  ...componentGroups.map((group) => ({
    title: group.category,
    items: group.items.map((item) => ({
      label: item.name,
      badge: item.title,
      href: href('/components/[slug]', { slug: item.slug }),
      active: normalizedPath === `/components/${item.slug}`,
      prerender: 'eager' as const,
    })),
  })),
]
</script>

<template>
  <SectionLayout
    title="组件目录"
    :menuGroups="menuGroups"
    siderPersistKey="vst-lulu"
    siderAriaLabel="组件侧边导航"
    mobileAriaLabel="移动端组件目录"
  >
    <slot />
  </SectionLayout>
</template>
