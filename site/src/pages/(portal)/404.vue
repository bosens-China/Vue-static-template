<script setup lang="ts">
import { definePageMeta, href, usePage } from 'vite-plugin-vue-static'
import EditorialLayout from '@/components/editorial/EditorialLayout.vue'
import { getSiteUi } from '@/i18n'

const page = usePage()
const ui = getSiteUi(page.locale)
const copy = ui.notFound

definePageMeta({
  title: copy.metaTitle,
  description: copy.metaDescription,
})

const homeHref = href('/')
const docsHref = href('/docs/[slug]', { slug: 'introduction' })
const luluHref = href('/lulu/')
const hooksHref = href('/hooks/[slug]', { slug: 'overview' })
</script>

<template>
  <EditorialLayout
    siteBrand="portal"
    :siteName="ui.hub.hubLabel"
    :siteHref="homeHref"
    :hideSidebar="true"
  >
    <main class="ed-404">
      <h1 class="ed-404-code" :aria-label="copy.headingAria">404</h1>
      <p class="ed-404-title">{{ copy.title }}</p>
      <p class="ed-404-desc">{{ copy.description }}</p>
      <a :href="homeHref" class="ed-404-cta">{{ copy.backHome }} →</a>
      <nav class="ed-404-links" :aria-label="copy.headingAria">
        <a :href="docsHref" class="ed-404-link">{{ copy.browseDocs }}</a>
        <a :href="luluHref" class="ed-404-link">{{ copy.browseLulu }}</a>
        <a :href="hooksHref" class="ed-404-link">{{ copy.browseHooks }}</a>
      </nav>
    </main>
  </EditorialLayout>
</template>

<style scoped>
.ed-404 {
  width: 100%;
  max-width: 560px;
  margin: 0 auto;
  padding: clamp(72px, 14vh, 136px) 24px 80px;
  text-align: center;
}
.ed-404-code {
  font: 800 clamp(3.5rem, 9vw, 5.5rem) / 1 var(--mono);
  letter-spacing: -0.05em;
  color: var(--ink);
}
.ed-404-title {
  margin-top: 18px;
  font: 700 1.375rem / 1.35 var(--sans);
  letter-spacing: -0.02em;
  color: var(--ink);
}
.ed-404-desc {
  margin: 10px auto 0;
  max-width: 44ch;
  color: var(--ink2);
}
.ed-404-cta {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 44px;
  margin-top: 28px;
  padding: 0 24px;
  border-radius: 999px;
  background: var(--acc);
  color: var(--acc-ink);
  font-weight: 600;
  &:hover {
    opacity: 0.9;
    transform: translateY(-1px);
  }
}
.ed-404-links {
  margin-top: 24px;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px 22px;
}
.ed-404-link {
  display: inline-flex;
  align-items: center;
  height: 32px;
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--ink2);
  border-bottom: 1px solid var(--rule2);
  &:hover {
    color: var(--acc);
    border-bottom-color: var(--acc);
  }
}
</style>
