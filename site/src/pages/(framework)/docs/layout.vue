<script setup lang="ts">
import { href, usePage } from 'vite-plugin-vue-static'
import EditorialLayout from '@/components/editorial/EditorialLayout.vue'
import { docsNavGroups } from '@/data/docs'
import { enDocsNavGroups, getSiteUi } from '@/i18n'

const page = usePage()
const isEn = page.locale === 'en'
const ui = getSiteUi(page.locale)
const navGroups = isEn ? enDocsNavGroups : docsNavGroups

const introHref = href('/docs/[slug]', { slug: 'introduction' })
const navLinks = [
  { label: ui.nav.api, href: href('/api/') },
  { label: ui.nav.playground, href: href('/playground/') },
]

const sidebarGroups = navGroups.map((group) => ({
  title: group.title,
  items: group.items.map((item) => ({
    label: item.label,
    href: href('/docs/[slug]', { slug: item.slug }),
    active: page.params.slug === item.slug,
  })),
}))
</script>

<template>
  <EditorialLayout
    siteBrand="framework"
    :siteName="isEn ? 'Guide' : '指南'"
    :siteHref="introHref"
    :navLinks="navLinks"
    :sidebarGroups="sidebarGroups"
    :sidebarAriaLabel="ui.docsLayout.siderAriaLabel"
    :mobileTitle="ui.docsLayout.title"
    :mobileAriaLabel="ui.docsLayout.mobileAriaLabel"
  >
    <slot />
  </EditorialLayout>
</template>
