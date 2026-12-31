<script setup lang="ts">
import { href, usePage } from 'vite-plugin-vue-static'
import EditorialLayout from '@/components/editorial/EditorialLayout.vue'
import { hooksNavGroups } from '@/data/use'
import { enHooksNavGroups, getSiteUi } from '@/i18n'

const page = usePage()
const isEn = page.locale === 'en'
const ui = getSiteUi(page.locale)
const normalizedPath = page.pathname.replace(/\.html$/, '').replace(/\/+$/, '') || '/'
const hooksBase = isEn ? '/en/hooks' : '/hooks'
const navGroups = isEn ? enHooksNavGroups : hooksNavGroups

const overviewHref = href('/hooks/[slug]', { slug: 'overview' })
const navLinks: readonly { label: string; href: string }[] = []

const sidebarGroups = navGroups.map((group) => ({
  title: group.title,
  items: group.items.map((item) => ({
    label: item.label,
    href: href('/hooks/[slug]', { slug: item.slug }),
    active: normalizedPath === `${hooksBase}/${item.slug}`,
  })),
}))
</script>

<template>
  <EditorialLayout
    siteBrand="hooks"
    :siteName="ui.hub.hooksName"
    :siteHref="overviewHref"
    :navLinks="navLinks"
    :sidebarGroups="sidebarGroups"
    :sidebarAriaLabel="isEn ? 'Hooks sidebar navigation' : 'Hooks 侧边导航'"
    :mobileTitle="isEn ? 'Hooks Reference' : 'Hooks 目录'"
    :mobileAriaLabel="isEn ? 'Mobile hooks menu' : '移动端 Hooks 目录'"
  >
    <slot />
  </EditorialLayout>
</template>
