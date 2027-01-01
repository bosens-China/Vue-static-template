<script setup lang="ts">
import '@/styles/tokens.css'
import '@/styles/layout.css'
import '@/styles/layout/sidebar.css'
import '@/styles/header/dropdown.css'
import '@/styles/article.css'
import '@/styles/article-blocks.css'
import '@/styles/demos.css'
import { usePage } from 'vite-plugin-vue-static'
import HooksSearch from '@/components/HooksSearch.vue'
import { getSidebarGroups } from '@/data/catalog'
import { toggleSiteTheme } from '@/utils/client'

const page = usePage()
const isEn = page.locale === 'en'
const localeKey = isEn ? 'en' : 'zh'
const rootPrefix = page.rootPrefix

const hooksBase = isEn ? `${rootPrefix}en/hooks/` : `${rootPrefix}hooks/`
const homeHref = isEn ? `${rootPrefix}en/` : rootPrefix
const frameworkHref = isEn ? `${rootPrefix}en/framework/` : `${rootPrefix}framework/`
const luluHref = isEn ? `${rootPrefix}en/lulu/` : `${rootPrefix}lulu/`
const llmsHref = `${rootPrefix}hooks/llms.txt`

const groups = getSidebarGroups(localeKey)

const normalizedPath = page.pathname.replace(/\/+$/, '')
const activeSlugMatch = normalizedPath.match(/\/hooks\/([^/.]+)(?:\.html)?$/)
const activeSlug = activeSlugMatch ? activeSlugMatch[1]! : 'index'
const isHome = activeSlug === 'index'
const cleanFile = isHome ? '' : `${activeSlug}.html`
const altLocaleHref = isEn
  ? `${rootPrefix}hooks/${cleanFile}`
  : `${rootPrefix}en/hooks/${cleanFile}`

const isGuideActive = ['overview', 'state-and-async', 'store', 'dom'].includes(activeSlug)
const isFnActive = !isGuideActive && !isHome

function handleToggleTheme() {
  toggleSiteTheme()
}

function handleToggleDrawer() {
  if (typeof document === 'undefined') return
  const drawer = document.getElementById('hk-mobile-drawer')
  const backdrop = document.getElementById('hk-mobile-backdrop')
  const btn = document.getElementById('hk-menu-trigger')
  if (!drawer || !backdrop) return
  const open = !drawer.classList.contains('is-open')
  drawer.classList.toggle('is-open', open)
  backdrop.classList.toggle('is-open', open)
  btn?.setAttribute('aria-expanded', open ? 'true' : 'false')
  if (open) {
    const active = drawer.querySelector<HTMLElement>('.is-active')
    active?.scrollIntoView({ block: 'center', behavior: 'instant' })
  }
}

function handleCloseDrawer() {
  if (typeof document === 'undefined') return
  const drawer = document.getElementById('hk-mobile-drawer')
  const backdrop = document.getElementById('hk-mobile-backdrop')
  const btn = document.getElementById('hk-menu-trigger')
  drawer?.classList.remove('is-open')
  backdrop?.classList.remove('is-open')
  btn?.setAttribute('aria-expanded', 'false')
}
</script>

<template>
  <header class="hk-header">
    <div class="hk-header-inner">
      <div class="hk-brand-group">
        <button
          id="hk-menu-trigger"
          type="button"
          class="hk-icon-btn hk-menu-btn"
          :aria-label="isEn ? 'Toggle navigation' : '打开导航菜单'"
          aria-controls="hk-mobile-drawer"
          aria-expanded="false"
          @click="handleToggleDrawer"
        >
          <svg class="hk-svg" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <a :href="hooksBase" class="hk-brand">
          <span class="hk-brand-mark" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M2.5 4.5h5.2L12 12.6l4.3-8.1h5.2L12 21 2.5 4.5Z" fill="currentColor" />
              <path d="M8.6 4.5h6.8L12 10.9 8.6 4.5Z" fill="currentColor" opacity="0.42" />
            </svg>
          </span>
          <span>Vue Static</span>
          <span class="hk-brand-sep" aria-hidden="true">·</span>
          <span class="hk-brand-sub">Hooks</span>
        </a>
      </div>

      <div class="hk-header-right">
        <nav class="hk-topnav" :aria-label="isEn ? 'Primary navigation' : '主导航'">
          <a
            :href="hooksBase"
            class="hk-topnav-link"
            :class="isHome ? 'is-active' : undefined"
            :aria-current="isHome ? 'page' : undefined"
          >
            {{ isEn ? 'Home' : '首页' }}
          </a>
          <a
            :href="hooksBase + 'overview.html'"
            class="hk-topnav-link"
            :class="isGuideActive ? 'is-active' : undefined"
            :aria-current="isGuideActive ? 'page' : undefined"
          >
            {{ isEn ? 'Guide' : '指南' }}
          </a>
          <a
            :href="hooksBase + 'use-local-storage.html'"
            class="hk-topnav-link"
            :class="isFnActive ? 'is-active' : undefined"
            :aria-current="isFnActive ? 'page' : undefined"
          >
            {{ isEn ? 'Hooks' : '函数' }}
          </a>

          <div class="hk-eco">
            <button type="button" class="hk-eco-trigger">
              <span>{{ isEn ? 'Ecosystem' : '友情链接' }}</span>
              <svg
                class="hk-svg hk-eco-chevron"
                width="14"
                height="14"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>
            <div class="hk-eco-menu">
              <div class="hk-eco-card">
                <a :href="homeHref" class="hk-eco-item">
                  <span>{{ isEn ? 'Portal Home' : '总门户' }}</span>
                </a>
                <a :href="frameworkHref" class="hk-eco-item">
                  <span>{{ isEn ? 'Framework' : '核心框架' }}</span>
                </a>
                <a :href="luluHref" class="hk-eco-item">
                  <span>LuLu UI</span>
                </a>
                <a :href="hooksBase" class="hk-eco-item is-current">
                  <span>Hooks</span>
                  <span class="hk-eco-badge">{{ isEn ? 'Current' : '当前站点' }}</span>
                </a>
              </div>
            </div>
          </div>
        </nav>

        <HooksSearch />

        <a
          :href="altLocaleHref"
          class="hk-icon-btn"
          :aria-label="isEn ? '切换到中文' : 'Switch to English'"
        >
          {{ isEn ? '中文' : 'EN' }}
        </a>

        <button
          type="button"
          class="hk-icon-btn"
          :aria-label="isEn ? 'Toggle color theme' : '切换明暗主题'"
          @click="handleToggleTheme"
        >
          <svg
            class="hk-svg hk-icon-moon"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
          </svg>
          <svg
            class="hk-svg hk-icon-sun"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="4" />
            <path
              d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
            />
          </svg>
        </button>

        <a
          href="https://github.com/bosens-China/Vue-static-template"
          target="_blank"
          rel="noopener noreferrer"
          class="hk-icon-btn"
          aria-label="GitHub"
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

  <div
    id="hk-mobile-backdrop"
    class="hk-drawer-backdrop"
    aria-hidden="true"
    @click="handleCloseDrawer"
  ></div>

  <aside
    id="hk-mobile-drawer"
    class="hk-drawer"
    :aria-label="isEn ? 'Hooks navigation' : 'Hooks 导航'"
  >
    <div class="hk-drawer-head">
      <span>Vue Static · Hooks</span>
      <button
        type="button"
        class="hk-icon-btn"
        :aria-label="isEn ? 'Close navigation' : '关闭导航菜单'"
        @click="handleCloseDrawer"
      >
        <svg class="hk-svg" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
      </button>
    </div>
    <a
      :href="hooksBase"
      class="hk-side-link"
      :class="isHome ? 'is-active' : undefined"
      style="margin-bottom: 12px"
      @click="handleCloseDrawer"
    >
      <span class="hk-side-link-text">{{ isEn ? 'Home' : '首页' }}</span>
    </a>
    <details class="hk-side-group hk-side-ext-group">
      <summary class="hk-side-summary">
        <span>{{ isEn ? 'Ecosystem' : '友情链接' }}</span>
        <svg
          class="hk-svg hk-side-chevron"
          width="12"
          height="12"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path d="m9 18 6-6-6-6" />
        </svg>
      </summary>
      <ul class="hk-side-list">
        <li>
          <a :href="homeHref" class="hk-side-link" @click="handleCloseDrawer">
            <span class="hk-side-link-text">{{ isEn ? 'Portal Home' : '总门户' }}</span>
          </a>
        </li>
        <li>
          <a :href="frameworkHref" class="hk-side-link" @click="handleCloseDrawer">
            <span class="hk-side-link-text">{{ isEn ? 'Framework' : '核心框架' }}</span>
          </a>
        </li>
        <li>
          <a :href="luluHref" class="hk-side-link" @click="handleCloseDrawer">
            <span class="hk-side-link-text">LuLu UI</span>
          </a>
        </li>
      </ul>
    </details>
    <details v-for="group in groups" :key="group.id" class="hk-side-group" open>
      <summary class="hk-side-summary">
        <span>{{ group.label }}</span>
        <svg
          class="hk-svg hk-side-chevron"
          width="12"
          height="12"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path d="m9 18 6-6-6-6" />
        </svg>
      </summary>
      <ul class="hk-side-list">
        <li v-for="item in group.items" :key="item.slug">
          <a
            :href="hooksBase + item.slug + '.html'"
            class="hk-side-link"
            :class="[
              group.id !== 'guides' ? 'is-fn' : undefined,
              activeSlug === item.slug ? 'is-active' : undefined,
            ]"
            @click="handleCloseDrawer"
          >
            <span class="hk-side-link-text">{{ item.navLabel }}</span>
          </a>
        </li>
      </ul>
    </details>
  </aside>

  <div class="hk-shell" :class="isHome ? 'is-home' : undefined">
    <aside
      v-if="!isHome"
      class="hk-sidebar"
      data-sidebar-scroll="hooks"
      :aria-label="isEn ? 'Hooks sidebar' : 'Hooks 侧边导航'"
    >
      <details v-for="group in groups" :key="group.id" class="hk-side-group" open>
        <summary class="hk-side-summary">
          <span>{{ group.label }}</span>
          <svg
            class="hk-svg hk-side-chevron"
            width="12"
            height="12"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path d="m9 18 6-6-6-6" />
          </svg>
        </summary>
        <ul class="hk-side-list">
          <li v-for="item in group.items" :key="item.slug">
            <a
              :href="hooksBase + item.slug + '.html'"
              class="hk-side-link"
              :class="[
                group.id !== 'guides' ? 'is-fn' : undefined,
                activeSlug === item.slug ? 'is-active' : undefined,
              ]"
            >
              <span class="hk-side-link-text">{{ item.navLabel }}</span>
            </a>
          </li>
        </ul>
      </details>
    </aside>

    <main class="hk-main">
      <slot />
    </main>
  </div>

  <footer class="hk-footer">
    <div class="hk-footer-inner">
      <span>@vue-static-template/use · MIT License</span>
      <div class="hk-footer-links">
        <a :href="llmsHref" data-no-prerender>llms.txt</a>
        <a :href="frameworkHref">{{ isEn ? 'Framework' : '框架文档' }}</a>
        <a :href="luluHref">LuLu UI</a>
        <a
          href="https://github.com/bosens-China/Vue-static-template"
          target="_blank"
          rel="noopener noreferrer"
        >
          GitHub
        </a>
      </div>
    </div>
  </footer>
</template>
