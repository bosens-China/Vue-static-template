<script setup lang="ts">
import '@/styles/tokens.css'
import '@/styles/shell.css'
import { href, ref, usePage } from 'vite-plugin-vue-static'
import EcosystemDropdown from './EcosystemDropdown.vue'
import FrameworkSearch from './FrameworkSearch.vue'
import { getFrameworkUi } from '@/i18n/ui'

const {
  activeTab = 'overview',
  sidebarAriaLabel = '',
  mobileTitle = '',
  activeLabel = '',
  hideSidebar = false,
  hideFooter = false,
} = defineProps<{
  activeTab?: 'overview' | 'guide' | 'api' | 'playground'
  sidebarAriaLabel?: string
  mobileTitle?: string
  activeLabel?: string
  hideSidebar?: boolean
  hideFooter?: boolean
}>()

defineSlots<{
  default?: () => unknown
  sidebar?: () => unknown
  'drawer-sidebar'?: () => unknown
}>()

const page = usePage()
const isEn = page.locale === 'en'
const ui = getFrameworkUi(page.locale)
const nextLocale = isEn ? 'zh' : 'en'
const showLocaleSwitch = (page.locales?.length ?? 0) > 1
const localePrefix = isEn ? `${page.rootPrefix}en/` : page.rootPrefix

const hubHref = localePrefix
const frameworkHomeHref = href('/framework/')
const guideHref = href('/framework/docs/[slug]', { slug: 'introduction' })
const apiHref = href('/framework/api/')
const playgroundHref = href('/framework/playground/')
const luluHref = `${localePrefix}lulu/`
const hooksHref = `${localePrefix}hooks/`
const localeSwitchHref = showLocaleSwitch
  ? (page.alternates?.[nextLocale] ?? href.locale(nextLocale, '/framework/'))
  : ''
const frameworkLlmsHref = `${page.rootPrefix}framework/llms.txt`
const rootLlmsHref = `${page.rootPrefix}llms.txt`
const githubHref = 'https://github.com/bosens-China/Vue-static-template'
const crumbLabel = activeLabel || mobileTitle || ui.brandShort

const primaryTabs = [
  { id: 'overview', label: ui.nav.home, href: frameworkHomeHref, active: activeTab === 'overview' },
  { id: 'guide', label: ui.nav.guide, href: guideHref, active: activeTab === 'guide' },
  { id: 'api', label: ui.nav.api, href: apiHref, active: activeTab === 'api' },
  {
    id: 'playground',
    label: ui.nav.playground,
    href: playgroundHref,
    active: activeTab === 'playground',
  },
] as const

const ecosystemSites = [
  {
    id: 'portal',
    label: ui.nav.ecosystemSites.portal.label,
    desc: ui.nav.ecosystemSites.portal.desc,
    href: hubHref,
    current: false,
  },
  {
    id: 'framework',
    label: ui.nav.ecosystemSites.framework.label,
    desc: ui.nav.ecosystemSites.framework.desc,
    href: frameworkHomeHref,
    current: true,
  },
  {
    id: 'lulu',
    label: ui.nav.ecosystemSites.lulu.label,
    desc: ui.nav.ecosystemSites.lulu.desc,
    href: luluHref,
    current: false,
  },
  {
    id: 'hooks',
    label: ui.nav.ecosystemSites.hooks.label,
    desc: ui.nav.ecosystemSites.hooks.desc,
    href: hooksHref,
    current: false,
  },
] as const

const drawerOpen = ref(false)

function openDrawer() {
  drawerOpen.value = true
}

function closeDrawer() {
  drawerOpen.value = false
}

function handleDrawerKey(event: KeyboardEvent) {
  if (event.key === 'Escape') closeDrawer()
}

function handleDrawerClick(event: Event) {
  const target = event.target
  if (target instanceof Element && target.closest('a')) {
    drawerOpen.value = false
  }
}

function handleToggleTheme() {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  const next = root.classList.contains('dark') ? 'light' : 'dark'
  root.classList.toggle('dark', next === 'dark')
  root.dataset.theme = next
  try {
    window.localStorage.setItem('lu-theme', next)
  } catch {
    // ignore storage restriction
  }
}
</script>

<template>
  <div class="fw-page">
    <header class="fw-header">
      <div class="fw-header-in">
        <div class="fw-header-left">
          <a :href="frameworkHomeHref" class="fw-brand">
            <span class="fw-brand-mark" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M2.5 4.5h5.2L12 12.6l4.3-8.1h5.2L12 21 2.5 4.5Z" fill="currentColor" />
                <path d="M8.6 4.5h6.8L12 10.9 8.6 4.5Z" fill="currentColor" opacity="0.42" />
              </svg>
            </span>
            <span>
              Vue Static<span class="fw-brand-sub">
                · <span class="fw-brand-accent">Framework</span></span
              >
            </span>
          </a>
        </div>

        <div class="fw-header-right">
          <nav class="fw-nav" :aria-label="ui.nav.ariaDesktop">
            <a
              v-for="tab in primaryTabs"
              :key="tab.id"
              :href="tab.href"
              class="fw-nav-link"
              :class="tab.active ? 'is-active' : undefined"
              :aria-current="tab.active ? 'page' : undefined"
              data-prefetch="eager"
            >
              {{ tab.label }}
            </a>
            <EcosystemDropdown
              :label="ui.nav.ecosystem"
              :currentLabel="ui.nav.currentSite"
              :sites="ecosystemSites"
            />
          </nav>

          <FrameworkSearch />

          <a
            v-if="showLocaleSwitch"
            :href="localeSwitchHref"
            class="fw-util-btn"
            :aria-label="ui.nav.switchLocaleAria"
          >
            {{ ui.nav.switchLocaleLabel }}
          </a>

          <button
            type="button"
            class="fw-icon-btn"
            :aria-label="ui.nav.themeAria"
            @click="handleToggleTheme"
          >
            <span class="fw-icon-sun" aria-hidden="true">
              <svg class="fw-svg" width="18" height="18" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="4" />
                <path
                  d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"
                />
              </svg>
            </span>
            <span class="fw-icon-moon" aria-hidden="true">
              <svg class="fw-svg" width="18" height="18" viewBox="0 0 24 24">
                <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
              </svg>
            </span>
          </button>

          <a
            :href="githubHref"
            target="_blank"
            rel="noopener noreferrer"
            class="fw-icon-btn"
            :aria-label="ui.nav.githubAria"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path
                d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.89 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.02A9.56 9.56 0 0 1 12 6.8c.85 0 1.7.11 2.5.33 1.91-1.29 2.75-1.02 2.75-1.02.55 1.38.2 2.4.1 2.65.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.85v2.75c0 .27.18.58.69.48A10 10 0 0 0 12 2z"
              />
            </svg>
          </a>

          <button
            v-if="hideSidebar"
            type="button"
            class="fw-icon-btn fw-header-menu"
            :aria-expanded="drawerOpen"
            aria-controls="fw-nav-drawer"
            :aria-label="ui.nav.openMenu"
            @click="openDrawer"
          >
            <svg class="fw-svg" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
        </div>
      </div>
    </header>

    <div v-if="!hideSidebar" class="fw-mobile-bar">
      <button
        type="button"
        class="fw-mobile-btn"
        :aria-expanded="drawerOpen"
        aria-controls="fw-nav-drawer"
        @click="openDrawer"
      >
        <svg class="fw-svg" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
        <span>{{ ui.nav.mobileMenu }}</span>
      </button>
      <span class="fw-mobile-crumb">{{ crumbLabel }}</span>
    </div>

    <div v-if="!hideSidebar" class="fw-shell">
      <aside
        class="fw-sidebar"
        data-sidebar-scroll="framework"
        :aria-label="sidebarAriaLabel || ui.docs.siderAria"
      >
        <slot name="sidebar" />
      </aside>

      <main class="fw-main">
        <slot />
      </main>
    </div>
    <div v-else class="fw-main-full">
      <slot />
    </div>

    <footer v-if="!hideFooter" class="fw-footer">
      <div class="fw-footer-in">
        <span>{{ ui.footer.copy }}</span>
        <div class="fw-footer-links">
          <a :href="frameworkLlmsHref" data-no-prerender>{{ ui.footer.frameworkLlms }}</a>
          <span aria-hidden="true">·</span>
          <a :href="rootLlmsHref" data-no-prerender>{{ ui.footer.rootLlms }}</a>
          <span aria-hidden="true">·</span>
          <a :href="githubHref" target="_blank" rel="noopener noreferrer">{{ ui.footer.github }}</a>
        </div>
      </div>
    </footer>

    <div
      v-show="drawerOpen"
      id="fw-nav-drawer"
      class="fw-drawer-wrap"
      role="dialog"
      aria-modal="true"
      :aria-label="ui.nav.ariaMobile"
      @keydown="handleDrawerKey"
    >
      <div class="fw-drawer-backdrop" @click="closeDrawer"></div>
      <div class="fw-drawer" @click="handleDrawerClick">
        <div class="fw-drawer-head">
          <span>{{ mobileTitle || ui.brandTitle }}</span>
          <button
            type="button"
            class="fw-icon-btn"
            :aria-label="ui.nav.closeMenu"
            @click="closeDrawer"
          >
            <svg class="fw-svg" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div class="fw-side-group">
          <div class="fw-side-title">{{ ui.brandShort }}</div>
          <ul class="fw-side-list">
            <li v-for="tab in primaryTabs" :key="tab.id">
              <a
                :href="tab.href"
                class="fw-side-link"
                :class="tab.active ? 'is-active' : undefined"
                :aria-current="tab.active ? 'page' : undefined"
              >
                {{ tab.label }}
              </a>
            </li>
          </ul>
        </div>

        <slot name="drawer-sidebar" />

        <div class="fw-side-group">
          <div class="fw-side-title">{{ ui.nav.drawerExternalGroup }}</div>
          <ul class="fw-side-list">
            <li v-for="site in ecosystemSites" :key="site.id">
              <a
                :href="site.href"
                class="fw-side-link"
                :class="site.current ? 'is-active' : undefined"
                :aria-current="site.current ? 'page' : undefined"
              >
                <span>{{ site.label }}</span>
                <span v-if="site.current" class="fw-dropdown-badge">{{ ui.nav.currentSite }}</span>
                <svg
                  v-else
                  class="fw-svg"
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path d="M7 17 17 7M7 7h10v10" />
                </svg>
              </a>
            </li>
          </ul>
        </div>
      </div>
    </div>
  </div>
</template>
