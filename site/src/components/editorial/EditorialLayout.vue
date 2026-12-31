<script setup lang="ts">
import '@/styles/editorial/docs.css'
import { href, ref, usePage } from 'vite-plugin-vue-static'
import EditorialSearch from '@/components/editorial/EditorialSearch.vue'
import { getSiteUi } from '@/i18n'

const {
  siteBrand,
  siteName,
  siteHref,
  navLinks = [],
  sidebarGroups = [],
  sidebarAriaLabel = '',
  mobileTitle = '',
  mobileAriaLabel = '',
  hideSidebar = false,
  hideFooter = false,
} = defineProps<{
  siteBrand: string
  siteName: string
  siteHref: string
  navLinks?: readonly { label: string; href: string; active?: boolean }[]
  sidebarGroups?: readonly {
    title: string
    items: readonly { label: string; href: string; active: boolean }[]
  }[]
  sidebarAriaLabel?: string
  mobileTitle?: string
  mobileAriaLabel?: string
  hideSidebar?: boolean
  hideFooter?: boolean
}>()

defineSlots<{
  default?: () => unknown
}>()

const page = usePage()
const isEn = page.locale === 'en'
const ui = getSiteUi(page.locale)
const nextLocale = isEn ? 'zh' : 'en'
const showLocaleSwitch = (page.locales?.length ?? 0) > 1

const homeHref = href('/')
const localeSwitchHref = showLocaleSwitch
  ? (page.alternates?.[nextLocale] ?? href.locale(nextLocale, '/'))
  : ''
const llmsHref = `${page.rootPrefix}llms.txt`
const githubHref = 'https://github.com/bosens-China/Vue-static-template'
const showDrawer = !hideSidebar || navLinks.length > 0
const drawerTitle = mobileTitle || siteName
const drawerAria = mobileAriaLabel || ui.nav.ariaMobile

let activeLabel = siteName
for (const group of sidebarGroups) {
  for (const item of group.items) {
    if (item.active) activeLabel = item.label
  }
}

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
  <div class="ed-page" :data-site-brand="siteBrand">
    <header class="ed-header">
      <div class="ed-header-in">
        <div class="ed-brand-group">
          <a :href="homeHref" class="ed-brand" :aria-label="ui.hub.backToHub">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M2.4 4.5L12 20.5L21.6 4.5H17.8L12 14.3L6.2 4.5H2.4Z" fill="#059669" />
              <path d="M6.2 4.5L12 14.3L17.8 4.5H14.5L12 8.8L9.5 4.5H6.2Z" fill="#34d399" />
            </svg>
            <span>Vue Static</span>
          </a>
          <span class="ed-brand-sep" aria-hidden="true">/</span>
          <a :href="siteHref" class="ed-site-name">{{ siteName }}</a>
        </div>

        <div class="ed-header-right">
          <EditorialSearch />

          <nav v-if="navLinks.length > 0" class="ed-nav" :aria-label="ui.nav.ariaDesktop">
            <a
              v-for="item in navLinks"
              :key="item.href"
              :href="item.href"
              class="ed-nav-link"
              :class="item.active ? 'is-active' : undefined"
              data-prefetch="eager"
            >
              {{ item.label }}
            </a>
          </nav>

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

          <button
            v-if="hideSidebar && navLinks.length > 0"
            type="button"
            class="ed-icon-btn ed-header-menu"
            :aria-expanded="drawerOpen"
            aria-controls="ed-nav-drawer"
            :aria-label="ui.nav.openMenu"
            @click="openDrawer"
          >
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <path d="M4 7h16M4 12h16M4 17h12" />
            </svg>
          </button>
        </div>
      </div>
    </header>

    <div v-if="!hideSidebar" class="ed-mobile-bar">
      <button
        type="button"
        class="ed-mobile-btn"
        :aria-expanded="drawerOpen"
        aria-controls="ed-nav-drawer"
        @click="openDrawer"
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="1.6"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <path d="M4 7h16M4 12h16M4 17h12" />
        </svg>
        <span>{{ isEn ? 'Menu' : '目录' }}</span>
      </button>
      <span class="ed-mobile-crumb">{{ activeLabel }}</span>
    </div>

    <div v-if="!hideSidebar" class="ed-shell">
      <aside class="ed-sidebar" :aria-label="sidebarAriaLabel || ui.sectionLayout.siderAriaLabel">
        <div v-for="group in sidebarGroups" :key="group.title" class="ed-side-group">
          <div class="ed-side-title">{{ group.title }}</div>
          <ul class="ed-side-list">
            <li v-for="item in group.items" :key="item.href">
              <a
                :href="item.href"
                class="ed-side-link"
                :class="item.active ? 'is-active' : undefined"
                :aria-current="item.active ? 'page' : undefined"
              >
                {{ item.label }}
              </a>
            </li>
          </ul>
        </div>
      </aside>

      <div class="ed-main">
        <slot />
      </div>
    </div>
    <div v-else class="ed-main-full">
      <slot />
    </div>

    <footer v-if="!hideFooter" class="ed-footer">
      <div class="ed-footer-in">
        <span>{{ ui.footerCopy }}</span>
        <div class="ed-footer-links">
          <a :href="githubHref" target="_blank" rel="noopener noreferrer">GitHub</a>
          <span aria-hidden="true">·</span>
          <a :href="llmsHref" data-no-prerender>llms.txt</a>
        </div>
      </div>
    </footer>

    <div
      v-if="showDrawer"
      v-show="drawerOpen"
      id="ed-nav-drawer"
      class="ed-drawer-wrap"
      role="dialog"
      aria-modal="true"
      :aria-label="drawerAria"
      @keydown="handleDrawerKey"
    >
      <div class="ed-drawer-backdrop" @click="closeDrawer"></div>
      <div class="ed-drawer">
        <div class="ed-drawer-head">
          <span>{{ drawerTitle }}</span>
          <button
            type="button"
            class="ed-icon-btn"
            :aria-label="isEn ? 'Close menu' : '关闭菜单'"
            @click="closeDrawer"
          >
            <svg
              width="17"
              height="17"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div v-for="group in sidebarGroups" :key="group.title" class="ed-side-group">
          <div class="ed-side-title">{{ group.title }}</div>
          <ul class="ed-side-list">
            <li v-for="item in group.items" :key="item.href">
              <a
                :href="item.href"
                class="ed-side-link"
                :class="item.active ? 'is-active' : undefined"
                :aria-current="item.active ? 'page' : undefined"
                @click="closeDrawer"
              >
                {{ item.label }}
              </a>
            </li>
          </ul>
        </div>

        <div v-if="navLinks.length > 0" class="ed-side-group">
          <div class="ed-side-title">{{ isEn ? 'Navigation' : '频道导航' }}</div>
          <ul class="ed-side-list">
            <li v-for="item in navLinks" :key="item.href">
              <a
                :href="item.href"
                class="ed-side-link"
                :class="item.active ? 'is-active' : undefined"
                @click="closeDrawer"
              >
                {{ item.label }}
              </a>
            </li>
          </ul>
        </div>
      </div>
    </div>
  </div>
</template>
