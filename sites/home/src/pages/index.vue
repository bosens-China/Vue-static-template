<script setup lang="ts">
import { definePageMeta, ref, usePage } from 'vite-plugin-vue-static'
import HeroGraphic from '@/components/HeroGraphic.vue'
import { getHomeCopy } from '@/data/home.js'
import { createPortalLinks, normalizeLocale } from '@/data/links.js'

const page = usePage()
const locale = normalizeLocale(page.locale)
const copy = getHomeCopy(locale)
const links = createPortalLinks(page.rootPrefix, locale)

definePageMeta({
  title: copy.metaTitle,
  description: copy.metaDescription,
  meta: {
    'og:title': 'Vue Static Template',
    'og:description': copy.ogDescription,
    'og:type': 'website',
  },
})

const productCards = copy.products.map((product) => ({
  id: product.id,
  title: product.title,
  pkg: product.pkg,
  metric: product.metric,
  description: product.description,
  goAria: product.goAria,
  href: links[product.hrefKey],
  subLinks: product.subLinks.map((sub) => ({
    label: sub.label,
    href: links[sub.key],
  })),
}))

const packageItems = copy.packages.map((item, idx) => ({
  pkg: item.pkg,
  scope: item.scope,
  name: item.name,
  description: item.description,
  href: links.packages[idx] ?? links.framework,
}))

const copied = ref(false)
let timer = 0

async function handleCopyCli() {
  try {
    await navigator.clipboard.writeText('pnpm create vue-static')
  } catch {
    return
  }
  copied.value = true
  window.clearTimeout(timer)
  timer = window.setTimeout(() => {
    copied.value = false
  }, 1600)
}
</script>

<template>
  <section class="vh-hero">
    <div class="vh-hero-copy">
      <span class="vh-eyebrow">
        <span class="vh-eyebrow-dot" aria-hidden="true"></span>
        <span>{{ copy.eyebrow }}</span>
      </span>

      <h1 class="vh-hero-title">
        {{ copy.heroLead }}<span class="vh-accent">{{ copy.heroHighlight }}</span><br />{{
          copy.heroTail
        }}
      </h1>

      <p class="vh-hero-sub">{{ copy.subtitle }}</p>

      <div class="vh-hero-actions">
        <a :href="links.frameworkGuide" class="vh-cta">
          <span>{{ copy.heroCta }}</span>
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

        <button
          type="button"
          class="vh-cli"
          :data-copied="copied ? '' : undefined"
          :aria-label="copy.cliCopyAria"
          @click="handleCopyCli"
        >
          <span class="vh-cli-prompt" aria-hidden="true">$</span>
          <span>{{ copy.cliCommand }}</span>
          <span class="vh-cli-icon" aria-hidden="true">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <rect x="9" y="9" width="13" height="13" rx="2" />
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
            </svg>
          </span>
          <span class="vh-cli-status">
            <svg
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
              <path d="M20 6 9 17l-5-5" />
            </svg>
            <span>{{ copy.cliCopiedLabel }}</span>
          </span>
        </button>
      </div>
    </div>

    <div class="vh-hero-visual">
      <HeroGraphic />
    </div>
  </section>

  <section class="vh-compare" :aria-label="copy.compareAria">
    <div class="vh-compare-pane">
      <div class="vh-compare-head">
        <span>{{ copy.sourceTitle }}</span>
        <span>{{ copy.sourceKind }}</span>
      </div>
      <pre
        class="vh-code"
      ><span class="vh-punc">&lt;</span><span class="vh-tag">script</span> <span class="vh-attr">setup</span> <span class="vh-attr">lang</span><span class="vh-punc">=</span><span class="vh-str">"ts"</span><span class="vh-punc">&gt;</span>
<span class="vh-kw">import</span> <span class="vh-punc">{</span> <span class="vh-fn">ref</span> <span class="vh-punc">}</span> <span class="vh-kw">from</span> <span class="vh-str">'vite-plugin-vue-static'</span>
<span class="vh-kw">const</span> count <span class="vh-punc">=</span> <span class="vh-fn">ref</span><span class="vh-punc">(</span><span class="vh-num">0</span><span class="vh-punc">)</span>
<span class="vh-kw">function</span> <span class="vh-fn">inc</span><span class="vh-punc">()</span> <span class="vh-punc">{</span> count<span class="vh-punc">.</span>value<span class="vh-punc">++</span> <span class="vh-punc">}</span>
<span class="vh-punc">&lt;/</span><span class="vh-tag">script</span><span class="vh-punc">&gt;</span>

<span class="vh-punc">&lt;</span><span class="vh-tag">template</span><span class="vh-punc">&gt;</span>
  <span class="vh-punc">&lt;</span><span class="vh-tag">button</span> <span class="vh-attr">@click</span><span class="vh-punc">=</span><span class="vh-str">"inc"</span><span class="vh-punc">&gt;</span><span class="vh-punc">&#123;&#123;</span> count <span class="vh-punc">&#125;&#125;</span><span class="vh-punc">&lt;/</span><span class="vh-tag">button</span><span class="vh-punc">&gt;</span>
<span class="vh-punc">&lt;/</span><span class="vh-tag">template</span><span class="vh-punc">&gt;</span></pre>
    </div>

    <div class="vh-compare-pane">
      <div class="vh-compare-head">
        <span>{{ copy.outputTitle }}</span>
        <span class="vh-compare-badge">{{ copy.outputBadge }}</span>
      </div>
      <pre
        class="vh-code"
      >index.html                  <span class="vh-muted">{{ copy.htmlNote }}</span>
assets/css/common.css       <span class="vh-muted">{{ copy.commonCssNote }}</span>
assets/css/pages/index.css  <span class="vh-muted">{{ copy.pageCssNote }}</span>
assets/js/                  <span class="vh-ok">{{ copy.jsZeroNote }}</span>
<span class="vh-muted">{{ copy.jsComment }}</span></pre>
    </div>
  </section>

  <section class="vh-band" :aria-label="copy.directoryAria">
    <div class="vh-band-head">
      <span class="vh-band-label">{{ copy.directoryHeading }}</span>
    </div>

    <div class="vh-products">
      <article v-for="card in productCards" :key="card.id" class="vh-card" :data-tone="card.id">
        <div class="vh-card-top">
          <div class="vh-card-meta">
            <span class="vh-card-badge" aria-hidden="true">
              <svg
                v-if="card.id === 'framework'"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
              >
                <path d="M2.5 4.5h5.2L12 12.6l4.3-8.1h5.2L12 21 2.5 4.5Z" fill="currentColor" />
                <path d="M8.6 4.5h6.8L12 10.9 8.6 4.5Z" fill="currentColor" opacity="0.42" />
              </svg>
              <svg
                v-else-if="card.id === 'lulu'"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.85"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <rect x="3" y="3" width="7" height="7" rx="1.5" />
                <rect x="14" y="3" width="7" height="7" rx="1.5" />
                <rect x="3" y="14" width="7" height="7" rx="1.5" />
                <rect x="14" y="14" width="7" height="7" rx="1.5" />
              </svg>
              <svg
                v-else
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.85"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
              </svg>
            </span>

            <span class="vh-metric">{{ card.metric }}</span>
          </div>

          <div class="vh-card-heading">
            <h2>
              <a :href="card.href" class="vh-card-title-link" :aria-label="card.goAria">
                <span>{{ card.title }}</span>
                <svg
                  class="vh-card-arrow"
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.75"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path d="M7 17 17 7" />
                  <path d="M7 7h10v10" />
                </svg>
              </a>
            </h2>
            <span class="vh-card-pkg">{{ card.pkg }}</span>
          </div>

          <p class="vh-card-desc">{{ card.description }}</p>
        </div>

        <div class="vh-sublinks">
          <a v-for="sub in card.subLinks" :key="sub.label" :href="sub.href" class="vh-chip">
            {{ sub.label }}
          </a>
        </div>
      </article>
    </div>
  </section>

  <section class="vh-band vh-band-eco" :aria-label="copy.ecosystemAria">
    <div class="vh-band-head">
      <span class="vh-band-label">{{ copy.ecosystemHeading }}</span>
    </div>

    <div class="vh-ecosystem">
      <a v-for="item in packageItems" :key="item.pkg" :href="item.href" class="vh-eco-item">
        <span class="vh-eco-scope">{{ item.scope }}</span>
        <div class="vh-eco-head">
          <span class="vh-eco-name">{{ item.name }}</span>
          <svg
            class="vh-eco-arrow"
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M7 17 17 7" />
            <path d="M7 7h10v10" />
          </svg>
        </div>
        <span class="vh-eco-desc">{{ item.description }}</span>
      </a>
    </div>
  </section>
</template>
