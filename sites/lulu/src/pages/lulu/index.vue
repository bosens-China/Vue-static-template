<script setup lang="ts">
import '@/styles/home.css'
import { definePageMeta, href, usePage } from 'vite-plugin-vue-static'
import LuAlert from '@vue-static-template/lulu/LuAlert.vue'
import LuBadge from '@vue-static-template/lulu/LuBadge.vue'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import LuContainer from '@vue-static-template/lulu/LuContainer.vue'
import LuProgress from '@vue-static-template/lulu/LuProgress.vue'
import LuTag from '@vue-static-template/lulu/LuTag.vue'
import HeroGraphic from '@/components/HeroGraphic.vue'
import ThemePresetBar from '@/components/shell/ThemePresetBar.vue'
import { groupComponentsByCategory, loadAllComponentMetas } from '@/data/components.js'
import { enLuluCategoryLabels, enLuluUi, zhLuluUi } from '@/data/en/ui.js'

const page = usePage()
const isEn = page.locale === 'en'
const ui = isEn ? enLuluUi : zhLuluUi

definePageMeta({
  title: ui.metaTitle,
  description: ui.metaDescription,
})

const gettingStartedHref = href('/lulu/[slug]', { slug: 'getting-started' })
const componentsHref = href('/lulu/components')

const allMetas = loadAllComponentMetas(isEn ? 'en' : 'zh')
const categories = groupComponentsByCategory(allMetas).map((group, idx) => ({
  anchorHref: `${componentsHref}#cat-${idx + 1}`,
  title: isEn ? (enLuluCategoryLabels[group.category] ?? group.category) : group.category,
  count: group.items.length,
  featured: group.items.slice(0, 4).map((item) => ({
    name: item.name,
    href: href('/lulu/[slug]', { slug: item.slug }),
  })),
}))
</script>

<template>
  <div class="lulu-home">
    <section class="lulu-home-hero">
      <LuContainer size="xl" padding="md">
        <div class="lulu-home-hero-grid">
          <div class="lulu-home-hero-copy">
            <span class="lulu-home-eyebrow">{{ ui.heroEyebrow }}</span>
            <h1 class="lulu-home-h1">{{ ui.heroTitle }}</h1>
            <p class="lulu-home-lead">{{ ui.description }}</p>

            <div class="lulu-home-actions">
              <LuButton variant="primary" size="lg" :href="gettingStartedHref">
                {{ ui.primaryCta }}
              </LuButton>
              <LuButton variant="default" size="lg" :href="componentsHref">
                {{ ui.secondaryCta }}
              </LuButton>
            </div>

            <div class="lulu-home-install">
              <code>{{ ui.installCommand }}</code>
              <button
                type="button"
                class="lulu-home-copy-btn"
                :data-copy-text="ui.installCommand"
                :data-copy-idle="ui.copyIdle"
                :data-copy-done="ui.copyDone"
                :aria-label="ui.copyInstallAria"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.75"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
                  <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
                </svg>
                <span data-copy-label="true">{{ ui.copyIdle }}</span>
              </button>
            </div>
          </div>

          <div class="lulu-home-hero-visual">
            <HeroGraphic />
          </div>
        </div>
      </LuContainer>
    </section>

    <section class="lulu-home-section">
      <LuContainer size="xl" padding="md">
        <div class="lulu-showcase-card">
          <div class="lulu-showcase-controls">
            <div class="lulu-showcase-copy">
              <h2 class="lulu-showcase-title">{{ ui.showcaseTitle }}</h2>
              <p class="lulu-showcase-desc">{{ ui.showcaseLead }}</p>
            </div>
            <ThemePresetBar />
          </div>

          <div class="lulu-showcase-stage">
            <div class="lulu-showcase-row">
              <LuButton variant="primary" size="sm" :href="gettingStartedHref">
                {{ ui.showcasePrimaryBtn }}
              </LuButton>
              <LuButton variant="default" size="sm" :href="componentsHref">
                {{ ui.showcaseDefaultBtn }}
              </LuButton>
              <LuButton variant="ghost" size="sm" :href="gettingStartedHref">
                {{ ui.showcaseGhostBtn }}
              </LuButton>
              <LuBadge :count="12" variant="primary">
                <LuButton variant="default" size="sm" :href="componentsHref">LuBadge</LuButton>
              </LuBadge>
            </div>

            <div class="lulu-showcase-row">
              <LuTag variant="primary" appearance="solid" size="sm">
                {{ ui.showcaseTagTokens }}
              </LuTag>
              <LuTag variant="primary" size="sm">{{ ui.showcaseTagZeroJs }}</LuTag>
              <LuTag variant="success" size="sm">{{ ui.showcaseTagA11y }}</LuTag>
              <LuTag variant="default" appearance="outline" size="sm">54 Exports</LuTag>
            </div>

            <div class="lulu-showcase-progress">
              <LuProgress :label="ui.showcaseProgressLabel" :value="82" variant="primary" />
            </div>

            <LuAlert variant="info" :title="ui.showcaseAlertTitle">
              {{ ui.showcaseAlertBody }}
            </LuAlert>
          </div>
        </div>
      </LuContainer>
    </section>

    <section class="lulu-home-section">
      <LuContainer size="xl" padding="md">
        <div class="lulu-home-section-head">
          <h2 class="lulu-home-h2">{{ ui.pillarsHeading }}</h2>
        </div>

        <div class="lulu-pillars-grid">
          <article v-for="pillar in ui.pillars" :key="pillar.id" class="lulu-pillar-card">
            <span class="lulu-pillar-tag">{{ pillar.tag }}</span>
            <h3 class="lulu-pillar-title">{{ pillar.title }}</h3>
            <p class="lulu-pillar-body">{{ pillar.body }}</p>
          </article>
        </div>
      </LuContainer>
    </section>

    <section class="lulu-home-section">
      <LuContainer size="xl" padding="md">
        <div class="lulu-home-section-head">
          <h2 class="lulu-home-h2">{{ ui.directoryTitle }}</h2>
          <p class="lulu-home-sub">{{ ui.directoryLead }}</p>
        </div>

        <div class="lulu-dir-grid">
          <article v-for="cat in categories" :key="cat.title" class="lulu-dir-card">
            <div class="lulu-dir-head">
              <h3 class="lulu-dir-title">{{ cat.title }}</h3>
              <span class="lulu-dir-count">{{ cat.count }}</span>
            </div>

            <div class="lulu-dir-chips">
              <a
                v-for="item in cat.featured"
                :key="item.href"
                :href="item.href"
                class="lulu-dir-chip"
              >
                {{ item.name }}
              </a>
            </div>

            <a :href="cat.anchorHref" class="lulu-dir-more">
              <span>{{ ui.directoryViewAll }}</span>
              <svg
                width="14"
                height="14"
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
          </article>
        </div>

        <div class="lulu-dir-footer">
          <LuButton variant="default" :href="componentsHref">
            {{ ui.directoryAllCta }}
          </LuButton>
        </div>
      </LuContainer>
    </section>
  </div>
</template>
