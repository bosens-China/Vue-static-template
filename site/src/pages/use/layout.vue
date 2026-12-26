<script setup lang="ts">
import { href, usePage } from 'vite-plugin-vue-static'
import type { LuMenuGroup } from '@vue-static-template/lulu/types'
import SectionLayout from '@/components/SectionLayout.vue'
import { hooksNavGroups as navGroups } from '@/data/use'

const page = usePage()
const normalizedPath = page.pathname.replace(/\.html$/, '').replace(/\/+$/, '') || '/'

const menuGroups: readonly LuMenuGroup[] = navGroups.map((group) => ({
  title: group.title,
  items: group.items.map((item) => ({
    label: item.label,
    href: href('/use/[slug]', { slug: item.slug }),
    active: normalizedPath === `/use/${item.slug}`,
  })),
}))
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
