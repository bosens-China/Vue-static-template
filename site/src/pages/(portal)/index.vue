<script setup lang="ts">
import '@/styles/editorial/docs.css'
import '@/styles/portal.css'
import { definePageMeta, href, ref, usePage } from 'vite-plugin-vue-static'
import EditorialSearch from '@/components/editorial/EditorialSearch.vue'
import { getHomeContent, getSiteUi } from '@/i18n'

const page = usePage()
const copy = getHomeContent(page.locale)
const ui = getSiteUi(page.locale)
const nextLocale = page.locale === 'en' ? 'zh' : 'en'
const showLocaleSwitch = (page.locales?.length ?? 0) > 1

definePageMeta({
  title: copy.metaTitle,
  description: copy.metaDescription,
  meta: {
    'og:title': 'Vue Static Template',
    'og:description': copy.ogDescription,
    'og:type': 'website',
  },
})

const homeHref = href('/')
const localeSwitchHref = showLocaleSwitch
  ? (page.alternates?.[nextLocale] ?? href.locale(nextLocale, '/'))
  : ''
const llmsHref = `${page.rootPrefix}llms.txt`
const githubHref = 'https://github.com/bosens-China/Vue-static-template'

const docsHref = href('/docs/[slug]', { slug: 'introduction' })
const apiHref = href('/api/')
const playgroundHref = href('/playground/')

const luluHref = href('/lulu/')
const luluStartHref = href('/lulu/[slug]', { slug: 'getting-started' })
const luluThemeHref = href('/lulu/[slug]', { slug: 'theming' })

const hooksHref = href('/hooks/[slug]', { slug: 'overview' })
const hooksStoreHref = href('/hooks/[slug]', { slug: 'store' })
const hooksDomHref = href('/hooks/[slug]', { slug: 'dom' })

const packageHrefs: readonly string[] = [
  href('/api/[slug]', { slug: 'node' }),
  href('/api/[slug]', { slug: 'core' }),
  href('/api/[slug]', { slug: 'markdown' }),
  href('/docs/[slug]', { slug: 'quick-start' }),
]

const packageItems = copy.packages.map((item, idx) => ({
  pkg: item.pkg,
  description: item.description,
  href: packageHrefs[idx]!,
}))

const CLI_COMMAND = 'pnpm create vue-static'
const copied = ref(false)
let copyTimer: number | undefined

async function handleCopyCli() {
  if (typeof navigator === 'undefined' || !navigator.clipboard) return
  try {
    await navigator.clipboard.writeText(CLI_COMMAND)
  } catch {
    return
  }
  copied.value = true
  if (copyTimer !== undefined) window.clearTimeout(copyTimer)
  copyTimer = window.setTimeout(() => {
    copied.value = false
    copyTimer = undefined
  }, 1600)
}

function handleToggleTheme() {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  const next = root.classList.contains('dark') ? 'light' : 'dark'
  root.classList.toggle('dark', next === 'dark')
  root.dataset.theme = next
  root.dataset.luTheme = next
  root.dataset.themeMode = next
  try {
    window.localStorage.setItem('lu-theme', next)
    window.localStorage.setItem('lulu-theme-mode', next)
  } catch {
    // ignore storage restriction
  }
}
</script>

<template>
  <div class="ed-page vc-page" data-site-brand="portal">
    <header class="ed-header">
      <div class="vc-container vc-header-inner">
        <a :href="homeHref" class="vc-brand">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M2.4 4.5L12 20.5L21.6 4.5H17.8L12 14.3L6.2 4.5H2.4Z" fill="#059669" />
            <path d="M6.2 4.5L12 14.3L17.8 4.5H14.5L12 8.8L9.5 4.5H6.2Z" fill="#34d399" />
          </svg>
          <span>Vue Static Template</span>
        </a>

        <div class="ed-header-right">
          <EditorialSearch />

          <span class="ed-divider" aria-hidden="true"></span>

          <a
            v-if="showLocaleSwitch"
            :href="localeSwitchHref"
            class="ed-util-btn"
            :aria-label="ui.nav.switchLocaleAria"
          >
            {{ ui.nav.switchLocaleLabel }}
          </a>

          <button
            type="button"
            class="ed-icon-btn"
            :aria-label="ui.theme.ariaLabel"
            @click="handleToggleTheme"
          >
            <span class="ed-sun" aria-hidden="true">
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.6"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <circle cx="12" cy="12" r="4" />
                <path
                  d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"
                />
              </svg>
            </span>
            <span class="ed-moon" aria-hidden="true">
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.6"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
              </svg>
            </span>
          </button>

          <a
            :href="githubHref"
            target="_blank"
            rel="noopener noreferrer"
            class="ed-icon-btn"
            :aria-label="ui.nav.githubAria"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path
                d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"
              />
            </svg>
          </a>
        </div>
      </div>
    </header>

    <main class="vc-container">
      <section class="vc-hero">
        <h1 class="vc-hero-title">
          {{ copy.heroLead }}<span class="vc-gradient">{{ copy.heroHighlight }}</span><br />{{
            copy.heroTail
          }}
        </h1>
        <p class="vc-hero-sub">{{ copy.subtitle }}</p>
        <div class="vc-flex vc-hero-actions">
          <a :href="docsHref" class="vc-btn vc-cta" data-prefetch="eager">
            <span>{{ copy.heroCta }}</span>
            <span class="vc-cta-arrow" aria-hidden="true">→</span>
          </a>
          <button
            type="button"
            class="vc-btn vc-cli"
            :aria-label="copy.cliCopyAria"
            @click="handleCopyCli"
          >
            <span class="vc-cli-prompt" aria-hidden="true">$</span>
            <span>{{ copy.cliCommand }}</span>
            <span v-show="copied" class="vc-cli-status">{{ copy.cliCopiedLabel }}</span>
          </button>
        </div>
      </section>

      <section class="vc-directory" :aria-label="copy.directoryAria">
        <article class="vc-row">
          <div class="vc-row-grid">
            <div class="vc-col">
              <a :href="docsHref" class="vc-row-title-link" data-prefetch="eager">
                {{ copy.framework.title }}
              </a>
              <span class="vc-mono">{{ copy.framework.pkg }}</span>
            </div>
            <div class="vc-col vc-row-body">
              <p class="vc-row-desc">{{ copy.framework.description }}</p>
              <div class="vc-flex vc-sublinks">
                <a :href="docsHref" class="vc-sublink" data-prefetch="eager">
                  {{ copy.framework.guideLabel }}
                </a>
                <a :href="apiHref" class="vc-sublink" data-prefetch="eager">
                  {{ copy.framework.apiLabel }}
                </a>
                <a :href="playgroundHref" class="vc-sublink">
                  {{ copy.framework.playgroundLabel }}
                </a>
              </div>
            </div>
            <a
              :href="docsHref"
              class="vc-btn vc-row-arrow"
              :aria-label="copy.framework.goAria"
              data-prefetch="eager"
            >
              →
            </a>
          </div>

          <div class="vc-compare" :aria-label="copy.compareAria">
            <div class="vc-compare-pane">
              <div class="vc-flex vc-mono vc-compare-label">
                <span>{{ copy.framework.sourceTitle }}</span>
                <span>{{ copy.framework.sourceKind }}</span>
              </div>
              <pre class="vc-mono vc-code">&lt;script setup lang="ts"&gt;
<span class="vc-kw">import</span> { ref } <span class="vc-kw">from</span> <span class="vc-str">'vite-plugin-vue-static'</span>
<span class="vc-kw">const</span> count = ref(0)
<span class="vc-kw">function</span> inc() { count.value++ }
&lt;/script&gt;

&lt;template&gt;
  &lt;button @click=<span class="vc-str">"inc"</span>&gt;&#123;&#123; count &#125;&#125;&lt;/button&gt;
&lt;/template&gt;</pre>
            </div>
            <div class="vc-compare-pane">
              <div class="vc-flex vc-mono vc-compare-label">
                <span>{{ copy.framework.outputTitle }}</span>
                <span class="vc-compare-accent">{{ copy.framework.outputBadge }}</span>
              </div>
              <pre
                class="vc-mono vc-code"
              >index.html                  <span class="vc-muted">{{ copy.framework.htmlNote }}</span>
assets/css/common.css       <span class="vc-muted">{{ copy.framework.commonCssNote }}</span>
assets/css/pages/index.css  <span class="vc-muted">{{ copy.framework.pageCssNote }}</span>
assets/js/                  <span class="vc-compare-accent">{{ copy.framework.jsZeroNote }}</span>
<span class="vc-muted">{{ copy.framework.jsComment }}</span></pre>
            </div>
          </div>
        </article>

        <article class="vc-row">
          <div class="vc-row-grid">
            <div class="vc-col">
              <a :href="luluHref" class="vc-row-title-link" data-prefetch="eager">
                {{ copy.lulu.title }}
              </a>
              <span class="vc-mono">{{ copy.lulu.pkg }}</span>
            </div>
            <div class="vc-col vc-row-body">
              <p class="vc-row-desc">{{ copy.lulu.description }}</p>
              <div class="vc-flex vc-sublinks">
                <a :href="luluStartHref" class="vc-sublink" data-prefetch="eager">
                  {{ copy.lulu.secondaryLinks[0] }}
                </a>
                <a :href="luluThemeHref" class="vc-sublink" data-prefetch="eager">
                  {{ copy.lulu.secondaryLinks[1] }}
                </a>
              </div>
            </div>
            <a
              :href="luluHref"
              class="vc-btn vc-row-arrow"
              :aria-label="copy.lulu.goAria"
              data-prefetch="eager"
            >
              →
            </a>
          </div>
        </article>

        <article class="vc-row">
          <div class="vc-row-grid">
            <div class="vc-col">
              <a :href="hooksHref" class="vc-row-title-link" data-prefetch="eager">
                {{ copy.hooks.title }}
              </a>
              <span class="vc-mono">{{ copy.hooks.pkg }}</span>
            </div>
            <div class="vc-col vc-row-body">
              <p class="vc-row-desc">{{ copy.hooks.description }}</p>
              <div class="vc-flex vc-sublinks">
                <a :href="hooksStoreHref" class="vc-sublink" data-prefetch="eager">
                  {{ copy.hooks.secondaryLinks[0] }}
                </a>
                <a :href="hooksDomHref" class="vc-sublink" data-prefetch="eager">
                  {{ copy.hooks.secondaryLinks[1] }}
                </a>
              </div>
            </div>
            <a
              :href="hooksHref"
              class="vc-btn vc-row-arrow"
              :aria-label="copy.hooks.goAria"
              data-prefetch="eager"
            >
              →
            </a>
          </div>
        </article>
      </section>

      <section class="vc-ecosystem" :aria-label="copy.ecosystemAria">
        <a
          v-for="item in packageItems"
          :key="item.pkg"
          :href="item.href"
          class="vc-col vc-eco-link"
          data-prefetch="eager"
        >
          <span class="vc-mono vc-eco-name">{{ item.pkg }}</span>
          <span class="vc-eco-desc">{{ item.description }}</span>
        </a>
      </section>

      <footer class="vc-footer">
        <p class="vc-flex vc-footer-line">
          <span>MIT License</span>
          <span aria-hidden="true">·</span>
          <a :href="githubHref" target="_blank" rel="noopener noreferrer">GitHub</a>
          <span aria-hidden="true">·</span>
          <a :href="llmsHref" data-no-prerender>llms.txt</a>
        </p>
      </footer>
    </main>
  </div>
</template>
