<script setup lang="ts">
import '@/styles/shell.css'
import '@/styles/dropdown.css'
import '@/styles/home.css'
import '@/styles/bento.css'
import { usePage } from 'vite-plugin-vue-static'
import { createPortalLinks, normalizeLocale } from '@/data/links.js'
import { getShellCopy } from '@/data/shell.js'

const page = usePage()
const locale = normalizeLocale(page.locale)
const nextLocale = locale === 'en' ? 'zh' : 'en'
const showLocaleSwitch = (page.locales?.length ?? 0) > 1
const shell = getShellCopy(locale)
const links = createPortalLinks(page.rootPrefix, locale, page.alternates?.[nextLocale])
const normalizedPath = page.pathname.startsWith(page.base)
  ? page.pathname.slice(page.base.length)
  : page.pathname.replace(/^\/+/, '')
const cleanPath = normalizedPath.replace(/^\/+|\/+$/g, '')
const isHomeActive =
  cleanPath === '' ||
  cleanPath === 'index.html' ||
  cleanPath === 'en' ||
  cleanPath === 'en/index.html'
const ecosystemSites = shell.ecosystemSites.map((site) => ({
  id: site.id,
  title: site.title,
  subtitle: site.subtitle,
  href: links[site.hrefKey],
  current: site.current ?? false,
}))

let ecoTimer = 0
let ecoCleanup: (() => void) | null = null

function handleToggleEco() {
  if (typeof document === 'undefined') return
  const menu = document.getElementById('vh-eco-menu')
  const trigger = document.getElementById('vh-eco-trigger')
  if (!menu) return
  if (ecoTimer) {
    window.clearTimeout(ecoTimer)
    ecoTimer = 0
  }
  if (ecoCleanup) {
    ecoCleanup()
    ecoCleanup = null
  }
  const next = !menu.classList.contains('is-open')
  menu.classList.toggle('is-open', next)
  trigger?.setAttribute('aria-expanded', next ? 'true' : 'false')
  if (next) {
    const close = (ev: Event) => {
      if (ev.type === 'keydown' && (ev as KeyboardEvent).key !== 'Escape') return
      if (ev.type === 'click' && menu.contains(ev.target as Node)) return
      menu.classList.remove('is-open')
      trigger?.setAttribute('aria-expanded', 'false')
      ecoCleanup?.()
      ecoCleanup = null
    }
    ecoCleanup = () => {
      if (ecoTimer) {
        window.clearTimeout(ecoTimer)
        ecoTimer = 0
      }
      document.removeEventListener('click', close)
      document.removeEventListener('keydown', close)
    }
    ecoTimer = window.setTimeout(() => {
      ecoTimer = 0
      if (!menu.classList.contains('is-open')) return
      document.addEventListener('click', close)
      document.addEventListener('keydown', close)
    }, 0)
  }
}

function handleToggleTheme() {
  const root = document.documentElement
  const next = root.classList.toggle('dark') ? 'dark' : 'light'
  root.dataset.theme = next
  try {
    localStorage.setItem('lu-theme', next)
  } catch {
    // ignore storage restriction
  }
}
</script>

<template>
  <div class="vh-page">
    <header class="vh-header">
      <div class="vh-container vh-header-in">
        <div class="vh-header-left">
          <a :href="links.home" class="vh-brand">
            <span class="vh-brand-mark" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M2.5 4.5h5.2L12 12.6l4.3-8.1h5.2L12 21 2.5 4.5Z" fill="currentColor" />
                <path d="M8.6 4.5h6.8L12 10.9 8.6 4.5Z" fill="currentColor" opacity="0.42" />
              </svg>
            </span>
            <span class="vh-brand-label"
              >{{ shell.brandShort }}<span class="vh-brand-tail">{{ shell.brandTail }}</span></span
            >
          </a>

          <nav class="vh-nav" :aria-label="shell.navAria">
            <a
              :href="links.home"
              class="vh-nav-link"
              :class="isHomeActive ? 'is-active' : undefined"
              :aria-current="isHomeActive ? 'page' : undefined"
            >
              {{ shell.navHome }}
            </a>
            <div id="vh-eco-menu" class="vh-eco-menu">
              <button
                id="vh-eco-trigger"
                type="button"
                class="vh-eco-trigger"
                :aria-label="shell.ecosystemAria"
                aria-expanded="false"
                @click="handleToggleEco"
              >
                <span>{{ shell.ecosystemLabel }}</span>
                <svg
                  class="vh-eco-chevron"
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
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </button>

              <div class="vh-eco-panel">
                <div class="vh-eco-card">
                  <a
                    v-for="site in ecosystemSites"
                    :key="site.id"
                    :href="site.href"
                    class="vh-eco-link"
                    :data-current="site.current ? '' : undefined"
                    :aria-current="site.current ? 'page' : undefined"
                  >
                    <span class="vh-eco-link-head">
                      <span class="vh-eco-link-title">{{ site.title }}</span>
                      <span v-if="site.current" class="vh-eco-badge">{{
                        shell.currentSiteBadge
                      }}</span>
                      <svg
                        v-else
                        class="vh-eco-link-arrow"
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
                        <path d="M7 17 17 7" />
                        <path d="M7 7h10v10" />
                      </svg>
                    </span>
                    <span class="vh-eco-link-sub">{{ site.subtitle }}</span>
                  </a>
                </div>
              </div>
            </div>
          </nav>
        </div>

        <div class="vh-header-right">
          <a
            v-if="showLocaleSwitch"
            :href="links.localeSwitch"
            class="vh-util-btn"
            :aria-label="shell.switchLocaleAria"
          >
            {{ shell.switchLocaleLabel }}
          </a>

          <button
            type="button"
            class="vh-icon-btn"
            :aria-label="shell.themeAria"
            @click="handleToggleTheme"
          >
            <span class="vh-sun" aria-hidden="true">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <circle cx="12" cy="12" r="4" />
                <path
                  d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"
                />
              </svg>
            </span>
            <span class="vh-moon" aria-hidden="true">
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.75"
                stroke-linecap="round"
                stroke-linejoin="round"
              >
                <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
              </svg>
            </span>
          </button>

          <a
            :href="links.github"
            target="_blank"
            rel="noopener noreferrer"
            class="vh-icon-btn"
            :aria-label="shell.githubAria"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path
                d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.89 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.02A9.56 9.56 0 0 1 12 6.8c.85 0 1.7.11 2.5.33 1.91-1.29 2.75-1.02 2.75-1.02.55 1.38.2 2.4.1 2.65.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.85v2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2z"
              />
            </svg>
          </a>
        </div>
      </div>
    </header>

    <main class="vh-main">
      <slot />
    </main>

    <footer class="vh-footer">
      <div class="vh-container vh-footer-in">
        <nav class="vh-footer-group" :aria-label="shell.footerAria">
          <a :href="links.framework" class="vh-footer-link">{{ shell.navFramework }}</a>
          <a :href="links.lulu" class="vh-footer-link">{{ shell.navLulu }}</a>
          <a :href="links.hooks" class="vh-footer-link">{{ shell.navHooks }}</a>
        </nav>

        <div class="vh-footer-group">
          <a :href="links.llms" class="vh-footer-link" data-no-prerender>llms.txt</a>
          <a :href="links.github" target="_blank" rel="noopener noreferrer" class="vh-footer-link">
            GitHub
          </a>
          <span>{{ shell.licenseLabel }}</span>
        </div>
      </div>
    </footer>
  </div>
</template>
