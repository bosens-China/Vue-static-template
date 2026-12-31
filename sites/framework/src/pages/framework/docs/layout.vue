<script setup lang="ts">
import { href, usePage } from 'vite-plugin-vue-static'
import FrameworkShell from '@/components/shell/FrameworkShell.vue'
import SidebarNav from '@/components/shell/SidebarNav.vue'
import { docsNavGroups } from '@/data/docs'
import { enDocsNavGroups } from '@/i18n/docs-en'
import { getFrameworkUi } from '@/i18n/ui'

const page = usePage()
const isEn = page.locale === 'en'
const ui = getFrameworkUi(page.locale).docs
const navGroups = isEn ? enDocsNavGroups : docsNavGroups

const sidebarGroups = navGroups.map((group, idx) => {
  const items = group.items.map((item) => ({
    label: item.label,
    href: href('/framework/docs/[slug]', { slug: item.slug }),
    active: page.params.slug === item.slug,
  }))
  const hasActive = items.some((item) => item.active)
  return {
    title: group.title,
    open: idx < 2 || hasActive,
    items,
  }
})

const activeLabel =
  navGroups.flatMap((group) => group.items).find((item) => item.slug === page.params.slug)?.label ??
  ui.mobileTitle
</script>

<template>
  <FrameworkShell
    activeTab="guide"
    :sidebarAriaLabel="ui.siderAria"
    :mobileTitle="ui.mobileTitle"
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
