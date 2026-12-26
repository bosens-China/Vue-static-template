<script setup lang="ts">
import { href, usePage } from 'vite-plugin-vue-static'
import type { LuMenuGroup } from '@vue-static-template/lulu/types'
import SectionLayout from '@/components/SectionLayout.vue'
import { docsNavGroups as navGroups } from '@/data/docs'

const page = usePage()
const normalizedPath = page.pathname.replace(/\.html$/, '').replace(/\/+$/, '') || '/'

const menuGroups: readonly LuMenuGroup[] = navGroups.map((group) => ({
  title: group.title,
  items: group.items.map((item) => ({
    label: item.label,
    href: href('/docs/[slug]', { slug: item.slug }),
    active: normalizedPath === `/docs/${item.slug}`,
  })),
}))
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
