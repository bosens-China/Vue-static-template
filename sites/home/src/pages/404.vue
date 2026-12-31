<script setup lang="ts">
import { definePageMeta, usePage } from 'vite-plugin-vue-static'
import { getNotFoundCopy } from '@/data/home.js'
import { createPortalLinks, normalizeLocale } from '@/data/links.js'

const page = usePage()
const locale = normalizeLocale(page.locale)
const copy = getNotFoundCopy(locale)
const links = createPortalLinks(page.rootPrefix, locale)

definePageMeta({
  title: copy.metaTitle,
  description: copy.metaDescription,
})
</script>

<template>
  <section class="vh-404">
    <h1 class="vh-404-code" :aria-label="copy.headingAria">404</h1>
    <p class="vh-404-title">{{ copy.title }}</p>
    <p class="vh-404-desc">{{ copy.description }}</p>

    <div class="vh-404-actions">
      <a :href="links.home" class="vh-cta">
        <span>{{ copy.backHome }}</span>
        <svg
          class="vh-arrow"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M5 12h14" />
          <path d="m12 5 7 7-7 7" />
        </svg>
      </a>
    </div>

    <nav class="vh-404-links" :aria-label="copy.navAria">
      <a :href="links.framework" class="vh-sublink">{{ copy.browseFramework }}</a>
      <a :href="links.lulu" class="vh-sublink">{{ copy.browseLulu }}</a>
      <a :href="links.hooks" class="vh-sublink">{{ copy.browseHooks }}</a>
    </nav>
  </section>
</template>
