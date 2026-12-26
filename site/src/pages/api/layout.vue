<script setup lang="ts">
import { href, usePage } from 'vite-plugin-vue-static'
import type { LuMenuGroup } from '@vue-static-template/lulu/types'
import SectionLayout from '@/components/SectionLayout.vue'
import { apiNavGroups as navGroups } from '@/data/api'

const page = usePage()
const normalizedPath = page.pathname.replace(/\.html$/, '').replace(/\/+$/, '') || '/'

const menuGroups: readonly LuMenuGroup[] = navGroups.map((group) => ({
  title: group.title,
  items: group.items.map((item) => ({
    label: item.label,
    href: href('/api/[slug]', { slug: item.slug }),
    active: normalizedPath === `/api/${item.slug}`,
  })),
}))
</script>

<template>
  <SectionLayout
    title="API 目录"
    :menuGroups="menuGroups"
    siderPersistKey="vst-api"
    siderAriaLabel="API 侧边导航"
    mobileAriaLabel="移动端 API 目录"
  >
    <slot />
  </SectionLayout>
</template>
