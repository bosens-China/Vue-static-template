<script setup lang="ts">
import '@vue-static-template/lulu/tokens.css'
import '@vue-static-template/lulu/prose.css'
import '@/styles/base.css'
import '@/styles/layout.css'
import '@/styles/chrome/dropdown.css'
import '@/styles/search.css'
import { href, usePage } from 'vite-plugin-vue-static'
import LuContainer from '@vue-static-template/lulu/LuContainer.vue'
import LuMenu from '@vue-static-template/lulu/LuMenu.vue'
import type { LuMenuGroup } from '@vue-static-template/lulu/types'
import LuluSearch from '@/components/shell/LuluSearch.vue'
import ShellActions from '@/components/shell/ShellActions.vue'
import { groupComponentsByCategory, loadAllComponentMetas } from '@/data/components.js'
import { loadAllLuluGuideMetas } from '@/data/guides.js'
import { enLuluGuides } from '@/data/en/guides.js'
import { enLuluCategoryLabels, enLuluUi, zhLuluUi } from '@/data/en/ui.js'

const page = usePage()
const isEn = page.locale === 'en'
const ui = isEn ? enLuluUi : zhLuluUi
const nextLocale = isEn ? 'zh' : 'en'
const normalizedPath = page.pathname.replace(/\.html$/, '').replace(/\/+$/, '') || '/'
const luluBase = isEn ? '/en/lulu' : '/lulu'

const isHome = normalizedPath === luluBase || normalizedPath === `${luluBase}/index`

const homeHref = isEn ? `${page.rootPrefix}en/` : page.rootPrefix
const frameworkHref = isEn ? `${page.rootPrefix}en/framework/` : `${page.rootPrefix}framework/`
const hooksHref = isEn ? `${page.rootPrefix}en/hooks/` : `${page.rootPrefix}hooks/`
const llmsHref = `${page.rootPrefix}lulu/llms.txt`
const searchIndexUrl = `${page.rootPrefix}lulu/assets/search-index-${isEn ? 'en' : 'zh'}.json`
const githubHref = 'https://github.com/bosens-China/Vue-static-template'

const luluHomeHref = href('/lulu/')
const componentsHref = href('/lulu/components')
const gettingStartedHref = href('/lulu/[slug]', { slug: 'getting-started' })
const localeSwitchHref = page.alternates?.[nextLocale] ?? href.locale(nextLocale, '/lulu/')

const guides = loadAllLuluGuideMetas()
const allComponents = loadAllComponentMetas()
const componentGroups = groupComponentsByCategory(allComponents)

const guidePaths = new Set(guides.map((guide) => `${luluBase}/${guide.slug}`))
const isGuidePage = guidePaths.has(normalizedPath)
const isComponentsPage =
  normalizedPath === `${luluBase}/components` || normalizedPath.startsWith(`${luluBase}/lu-`)

const rawSidebarGroups = [
  {
    title: ui.sidebarGuidesGroup,
    count: guides.length + 1,
    items: [
      {
        label: ui.sidebarOverviewLabel,
        href: componentsHref,
        active: normalizedPath === `${luluBase}/components`,
      },
      ...guides.map((guide) => ({
        label: isEn ? (enLuluGuides[guide.slug]?.title ?? guide.title) : guide.title,
        href: href('/lulu/[slug]', { slug: guide.slug }),
        active: normalizedPath === `${luluBase}/${guide.slug}`,
      })),
    ],
  },
  ...componentGroups.map((group) => ({
    title: isEn ? (enLuluCategoryLabels[group.category] ?? group.category) : group.category,
    count: group.items.length,
    items: group.items.map((item) => ({
      label: item.name,
      href: href('/lulu/[slug]', { slug: item.slug }),
      active: normalizedPath === `${luluBase}/${item.slug}`,
    })),
  })),
]

const sidebarGroups: readonly LuMenuGroup[] = rawSidebarGroups.map((group, idx) => ({
  ...group,
  open: idx < 2 || group.items.some((item) => item.active),
}))

const drawerEcoGroups: readonly LuMenuGroup[] = [
  {
    title: ui.navEcosystem,
    items: [
      { label: ui.ecoPortal, href: homeHref },
      { label: ui.ecoFramework, href: frameworkHref },
      { label: ui.navHooks, href: hooksHref },
    ],
  },
]

const drawerHomeGroups: readonly LuMenuGroup[] = [
  {
    title: ui.sidebarTitle,
    items: [
      { label: ui.navLuluHome, href: luluHomeHref, active: isHome },
      { label: ui.navGuide, href: gettingStartedHref },
      { label: ui.navComponents, href: componentsHref },
    ],
  },
]

const activeCrumb =
  sidebarGroups.flatMap((group) => group.items).find((item) => item.active)?.label ??
  ui.sidebarOverviewLabel
</script>

<template>
  <div class="lulu-site">
    <header class="lulu-header">
      <LuContainer size="xl" padding="md" class="lulu-header-inner">
        <div class="lulu-header-left">
          <a :href="luluHomeHref" class="lulu-brand">
            <span class="lulu-brand-mark" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M2.5 4.5h5.2L12 12.6l4.3-8.1h5.2L12 21 2.5 4.5Z" fill="currentColor" />
                <path d="M8.6 4.5h6.8L12 10.9 8.6 4.5Z" fill="currentColor" opacity="0.42" />
              </svg>
            </span>
            <span>Vue Static</span>
            <span class="lulu-brand-sep" aria-hidden="true">·</span>
            <span class="lulu-brand-mod">LuLu UI</span>
          </a>

          <nav class="lulu-nav" :aria-label="ui.sidebarTitle">
            <a
              :href="luluHomeHref"
              class="lulu-nav-link"
              :class="isHome ? 'is-active' : undefined"
              :aria-current="isHome ? 'page' : undefined"
              data-prefetch="eager"
            >
              {{ ui.navLuluHome }}
            </a>
            <a
              :href="gettingStartedHref"
              class="lulu-nav-link"
              :class="isGuidePage ? 'is-active' : undefined"
              :aria-current="isGuidePage ? 'page' : undefined"
              data-prefetch="eager"
            >
              {{ ui.navGuide }}
            </a>
            <a
              :href="componentsHref"
              class="lulu-nav-link"
              :class="isComponentsPage ? 'is-active' : undefined"
              :aria-current="isComponentsPage ? 'page' : undefined"
              data-prefetch="eager"
            >
              {{ ui.navComponents }}
            </a>

            <div class="lulu-eco">
              <button type="button" class="lulu-nav-link">
                <span>{{ ui.navEcosystem }}</span>
                <svg
                  class="lulu-eco-chevron"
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
              <div class="lulu-eco-bridge">
                <div class="lulu-eco-menu">
                  <a :href="homeHref" class="lulu-eco-item">
                    <span class="lulu-eco-name">{{ ui.ecoPortal }}</span>
                    <span class="lulu-eco-desc">{{ ui.ecoPortalDesc }}</span>
                  </a>
                  <a :href="frameworkHref" class="lulu-eco-item">
                    <span class="lulu-eco-name">{{ ui.ecoFramework }}</span>
                    <span class="lulu-eco-desc">{{ ui.ecoFrameworkDesc }}</span>
                  </a>
                  <a :href="luluHomeHref" class="lulu-eco-item is-current" aria-current="true">
                    <span class="lulu-eco-row">
                      <span class="lulu-eco-name">LuLu UI</span>
                      <span class="lulu-eco-badge">{{ ui.ecoCurrent }}</span>
                    </span>
                    <span class="lulu-eco-desc">{{ ui.ecoLuluDesc }}</span>
                  </a>
                  <a :href="hooksHref" class="lulu-eco-item">
                    <span class="lulu-eco-name">Hooks</span>
                    <span class="lulu-eco-desc">{{ ui.ecoHooksDesc }}</span>
                  </a>
                </div>
              </div>
            </div>
          </nav>
        </div>

        <div class="lulu-header-right">
          <LuluSearch :index-url="searchIndexUrl" :href-prefix="page.rootPrefix" />
          <span class="lulu-header-divider" aria-hidden="true"></span>
          <ShellActions
            :locale-switch-href="localeSwitchHref"
            :switch-locale-label="ui.switchLocaleLabel"
            :switch-locale-aria="ui.switchLocaleAria"
            :toggle-theme-aria="ui.toggleThemeAria"
            :github-href="githubHref"
          />
          <button
            v-if="isHome"
            type="button"
            class="lulu-tool-btn lulu-home-menu-btn"
            data-lulu-drawer-open="true"
            :aria-label="ui.openMenuAria"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <line x1="4" x2="20" y1="6" y2="6" />
              <line x1="4" x2="20" y1="12" y2="12" />
              <line x1="4" x2="20" y1="18" y2="18" />
            </svg>
          </button>
        </div>
      </LuContainer>
    </header>

    <div v-if="!isHome" class="lulu-mobile-bar">
      <LuContainer size="xl" padding="md" class="lulu-mobile-bar-inner">
        <button
          type="button"
          class="lulu-mobile-trigger"
          data-lulu-drawer-open="true"
          :aria-label="ui.openMenuAria"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <line x1="4" x2="20" y1="6" y2="6" />
            <line x1="4" x2="20" y1="12" y2="12" />
            <line x1="4" x2="20" y1="18" y2="18" />
          </svg>
          <span>{{ isEn ? 'Menu' : '目录' }}</span>
        </button>
        <span class="lulu-mobile-crumb">{{ activeCrumb }}</span>
      </LuContainer>
    </div>

    <main v-if="isHome" class="lulu-home-main">
      <slot />
    </main>

    <div v-else class="lulu-body-shell">
      <LuContainer size="xl" padding="md" class="lulu-shell-grid">
        <aside class="lulu-sidebar" data-sidebar-scroll="lulu" :aria-label="ui.sidebarTitle">
          <LuMenu
            mode="vertical"
            variant="tree"
            collapsible
            show-count
            :groups="sidebarGroups"
            :aria-label="ui.sidebarTitle"
          />
        </aside>

        <main class="lulu-main-area">
          <slot />
        </main>
      </LuContainer>
    </div>

    <footer class="lulu-footer">
      <LuContainer size="xl" padding="md" class="lulu-footer-inner">
        <span>{{ ui.footerCopy }}</span>
        <div class="lulu-footer-links">
          <a :href="homeHref">{{ ui.navHome }}</a>
          <a :href="frameworkHref">{{ ui.navFramework }}</a>
          <a :href="hooksHref">{{ ui.navHooks }}</a>
          <a :href="llmsHref" data-no-prerender>llms.txt</a>
          <a :href="githubHref" target="_blank" rel="noopener noreferrer">GitHub</a>
        </div>
      </LuContainer>
    </footer>

    <dialog id="lulu-mobile-drawer" class="lulu-drawer-dialog" :aria-label="ui.sidebarTitle">
      <div class="lulu-drawer-panel">
        <div class="lulu-drawer-head">
          <span>{{ ui.sidebarTitle }}</span>
          <button
            type="button"
            class="lulu-tool-btn"
            data-lulu-drawer-close="true"
            :aria-label="ui.closeMenuAria"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18" />
              <path d="m6 6 12 12" />
            </svg>
          </button>
        </div>

        <div class="lulu-drawer-body">
          <LuMenu
            mode="vertical"
            variant="tree"
            :groups="drawerEcoGroups"
            :aria-label="ui.navEcosystem"
          />

          <LuMenu
            v-if="isHome"
            mode="vertical"
            variant="tree"
            :groups="drawerHomeGroups"
            :aria-label="ui.sidebarTitle"
          />
          <div v-else class="lulu-drawer-nav" data-lulu-drawer-nav></div>
        </div>
      </div>
    </dialog>
  </div>
</template>
