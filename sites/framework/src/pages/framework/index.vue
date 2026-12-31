<script setup lang="ts">
import '@/styles/landing.css'
import { definePageMeta, href, usePage } from 'vite-plugin-vue-static'
import FrameworkShell from '@/components/shell/FrameworkShell.vue'
import HeroGraphic from '@/components/HeroGraphic.vue'
import { getFrameworkUi } from '@/i18n/ui'

const page = usePage()
const ui = getFrameworkUi(page.locale).overview

definePageMeta({
  title: ui.metaTitle,
  description: ui.metaDescription,
})

const guideHref = href('/framework/docs/[slug]', { slug: 'introduction' })
const apiHref = href('/framework/api/')
const playgroundHref = href('/framework/playground/')

const entryHrefMap = {
  guide: guideHref,
  api: apiHref,
  playground: playgroundHref,
}

const copyTimers = new WeakMap<HTMLElement, number>()

async function handleCopyInstall(event: Event) {
  const btn = event.currentTarget
  if (!(btn instanceof HTMLElement)) return
  const text = btn.dataset.copyText ?? ''
  if (!text || typeof navigator === 'undefined' || !navigator.clipboard) return
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    return
  }
  btn.dataset.copied = 'true'
  const prevTimer = copyTimers.get(btn)
  if (prevTimer !== undefined) window.clearTimeout(prevTimer)
  const timer = window.setTimeout(() => {
    delete btn.dataset.copied
    copyTimers.delete(btn)
  }, 1600)
  copyTimers.set(btn, timer)
}
</script>

<template>
  <FrameworkShell activeTab="overview" :hideSidebar="true">
    <main class="fw-ov">
      <section class="fw-ov-hero">
        <div class="fw-ov-hero-copy">
          <span class="fw-ov-eyebrow">{{ ui.eyebrow }}</span>
          <h1 class="fw-ov-h1">{{ ui.title }}</h1>
          <p class="fw-ov-sub">{{ ui.subtitle }}</p>
          <div class="fw-ov-actions">
            <a :href="guideHref" class="fw-btn-primary" data-prerender="eager">
              <span>{{ ui.primaryCta }}</span>
              <svg class="fw-svg" width="15" height="15" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 12h14m-6-6 6 6-6 6" />
              </svg>
            </a>
            <a :href="apiHref" class="fw-btn-ghost" data-prefetch="eager">{{ ui.secondaryApi }}</a>
            <a :href="playgroundHref" class="fw-btn-ghost">{{ ui.secondaryPlayground }}</a>
          </div>
          <div class="fw-ov-install">
            <span class="fw-ov-prompt" aria-hidden="true">$</span>
            <code class="fw-ov-cmd">{{ ui.installCmd }}</code>
            <button
              type="button"
              class="fw-copy-btn"
              :data-copy-text="ui.installCmd"
              :aria-label="ui.copyInstallAria"
              @click="handleCopyInstall"
            >
              <span class="fw-copy-idle">
                <svg class="fw-svg" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
                  <rect x="9" y="9" width="13" height="13" rx="2" />
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </svg>
              </span>
              <span class="fw-copy-ok" :aria-label="ui.copiedInstallLabel">
                <svg class="fw-svg" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M20 6 9 17l-5-5" />
                </svg>
              </span>
            </button>
          </div>
        </div>

        <div class="fw-ov-hero-visual">
          <HeroGraphic :isEn="page.locale === 'en'" />
        </div>
      </section>

      <section class="fw-ov-sec">
        <div class="fw-ov-sec-head">
          <h2>{{ ui.entriesHeading }}</h2>
        </div>
        <div class="fw-ov-grid">
          <a
            v-for="card in ui.entries"
            :key="card.id"
            :href="entryHrefMap[card.id]"
            class="fw-ov-card"
          >
            <span class="fw-badge">{{ card.badge }}</span>
            <h3>{{ card.title }}</h3>
            <p>{{ card.description }}</p>
            <span class="fw-ov-card-cta">
              <span>{{ card.cta }}</span>
              <svg class="fw-svg" width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 12h14m-6-6 6 6-6 6" />
              </svg>
            </span>
          </a>
        </div>
      </section>

      <section class="fw-ov-sec">
        <div class="fw-ov-sec-head">
          <h2>{{ ui.tiersHeading }}</h2>
          <p>{{ ui.tiersSubtitle }}</p>
        </div>
        <div class="fw-ov-grid">
          <article v-for="tier in ui.tiers" :key="tier.badge" class="fw-tier-card">
            <div class="fw-tier-top">
              <span class="fw-badge">{{ tier.badge }}</span>
              <span class="fw-tier-size">{{ tier.size }}</span>
            </div>
            <h3>{{ tier.title }}</h3>
            <p>{{ tier.description }}</p>
            <div class="fw-tier-foot">{{ tier.triggers }}</div>
          </article>
        </div>
      </section>
    </main>
  </FrameworkShell>
</template>
