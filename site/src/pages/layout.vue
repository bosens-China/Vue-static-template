<script setup lang="ts">
import '@vue-static-template/lulu/tokens.css'
import '@/styles/theme.css'
import { href, usePage } from 'vite-plugin-vue-static'
import LuBackTop from '@vue-static-template/lulu/LuBackTop.vue'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import LuContainer from '@vue-static-template/lulu/LuContainer.vue'
import LuDrawer from '@vue-static-template/lulu/LuDrawer.vue'
import LuLayout from '@vue-static-template/lulu/LuLayout.vue'
import LuMenu from '@vue-static-template/lulu/LuMenu.vue'
import LuTag from '@vue-static-template/lulu/LuTag.vue'
import type { LuMenuItem } from '@vue-static-template/lulu/types'
import SiteSearch from '@/components/SiteSearch.vue'
import ThemeToggle from '@/components/ThemeToggle.vue'

const page = usePage()

const homeHref = href('/')
const docsHref = href('/docs/[slug]', { slug: 'introduction' })
const componentsHref = href('/components/')
const useHref = href('/use/[slug]', { slug: 'overview' })
const apiHref = href('/api/[slug]', { slug: 'overview' })
const playgroundHref = href('/playground/')
const llmsHref = `${page.rootPrefix}llms.txt`
const githubHref = 'https://github.com/bosens-China/Vue-static-template'

const navItems: readonly LuMenuItem[] = [
  {
    label: '指南',
    href: docsHref,
    active: page.pathname.startsWith('/docs/'),
    prerender: 'eager',
  },
  {
    label: 'API',
    href: apiHref,
    active: page.pathname.startsWith('/api/'),
    prerender: 'eager',
  },
  {
    label: '组件',
    href: componentsHref,
    active: page.pathname.startsWith('/components'),
    prerender: 'eager',
  },
  {
    label: 'Hooks',
    href: useHref,
    active: page.pathname.startsWith('/use/'),
    prerender: 'eager',
  },
  {
    label: '游乐场',
    href: playgroundHref,
    active: page.pathname.startsWith('/playground'),
  },
]

const mobileNavItems: readonly LuMenuItem[] = navItems.map((item) => ({
  label: item.label,
  href: item.href,
  active: item.active,
}))
</script>

<template>
  <LuLayout
    :stickyHeader="true"
    :bordered="true"
    minHeight="100vh"
    headerTransitionName="site-header"
  >
    <template #header>
      <LuContainer size="xl" padding="md">
        <div class="site-header-inner">
          <a :href="homeHref" class="site-brand">
            <svg
              class="site-brand-logo"
              viewBox="0 0 64 64"
              width="32"
              height="32"
              fill="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient
                  id="vst-logo-bg"
                  x1="6"
                  y1="4"
                  x2="58"
                  y2="60"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop offset="0%" stop-color="#1e293b" />
                  <stop offset="100%" stop-color="#0f172a" />
                </linearGradient>
                <linearGradient
                  id="vst-logo-v-outer"
                  x1="16"
                  y1="17"
                  x2="48"
                  y2="48"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop offset="0%" stop-color="#10b981" />
                  <stop offset="100%" stop-color="#059669" />
                </linearGradient>
                <linearGradient
                  id="vst-logo-v-inner"
                  x1="22.5"
                  y1="17"
                  x2="41.5"
                  y2="35.5"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop offset="0%" stop-color="#6ee7b7" />
                  <stop offset="100%" stop-color="#34d399" />
                </linearGradient>
              </defs>
              <rect
                x="2"
                y="2"
                width="60"
                height="60"
                rx="14"
                fill="url(#vst-logo-bg)"
                stroke="#334155"
                stroke-width="1.5"
              />
              <path
                d="M14 27.5L8.5 34L14 40.5"
                stroke="#cbd5e1"
                stroke-width="3.5"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
              <path
                d="M50 27.5L55.5 34L50 40.5"
                stroke="#cbd5e1"
                stroke-width="3.5"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
              <path d="M16 17L32 48L48 17H41.5L32 35.5L22.5 17Z" fill="url(#vst-logo-v-outer)" />
              <path d="M22.5 17L32 35.5L41.5 17H36L32 24.8L28 17Z" fill="url(#vst-logo-v-inner)" />
            </svg>
            <span class="site-brand-name">Vue Static Template</span>
            <span class="site-brand-badge">
              <LuTag variant="primary" size="sm">Vue 3</LuTag>
            </span>
          </a>

          <div class="site-header-right">
            <div class="site-nav-desktop">
              <LuMenu mode="horizontal" :items="navItems" ariaLabel="主导航" />
            </div>

            <SiteSearch />

            <LuButton
              size="sm"
              icon="github"
              iconOnly
              variant="default"
              :href="githubHref"
              target="_blank"
              ariaLabel="访问 GitHub 仓库"
            />

            <ThemeToggle />

            <div class="site-nav-mobile">
              <LuDrawer
                title="站点导航"
                placement="right"
                size="sm"
                triggerVariant="default"
                triggerSize="sm"
                triggerIcon="menu"
                triggerIconOnly
                triggerAriaLabel="打开导航菜单"
              >
                <LuMenu mode="vertical" :items="mobileNavItems" ariaLabel="移动端导航" />
              </LuDrawer>
            </div>
          </div>
        </div>
      </LuContainer>
    </template>

    <slot />

    <template #footer>
      <LuContainer size="xl" padding="md">
        <div class="site-footer-inner">
          <p class="site-footer-copy">MIT License · Vue Static Template</p>
          <div class="site-footer-links">
            <a :href="githubHref" target="_blank" rel="noopener noreferrer">GitHub</a>
            <span aria-hidden="true">·</span>
            <a :href="llmsHref" data-no-prerender>llms.txt</a>
          </div>
        </div>
      </LuContainer>
    </template>
  </LuLayout>

  <LuBackTop :bottom="76" />
</template>

<style scoped>
.site-header-inner {
  height: var(--site-header-height, 64px);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.site-brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  text-decoration: none;
  flex-shrink: 0;
  min-width: 0;
}

.site-brand-logo {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  flex-shrink: 0;
  box-shadow: var(--ui-shadow-sm);
}

.site-brand-name {
  font-size: 15px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--ui-heading, #1e2433);
  white-space: nowrap;
}

.site-brand-badge {
  display: inline-flex;
}

.site-header-right {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.site-nav-desktop {
  display: flex;
  align-items: center;
  margin-right: 4px;
}

.site-nav-mobile {
  display: none;
  align-items: center;
}

.site-footer-inner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 20px 0;
  font-size: 13px;
  color: var(--ui-gray, #767f90);
}

.site-footer-copy {
  margin: 0;
}

.site-footer-links {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}

.site-footer-links a {
  color: var(--ui-gray, #767f90);
  text-decoration: none;
  transition: color 0.15s ease;

  &:hover {
    color: var(--ui-blue);
  }
}

@media (max-width: 960px) {
  .site-nav-desktop {
    display: none;
  }

  .site-nav-mobile {
    display: inline-flex;
  }
}

@media (max-width: 640px) {
  .site-brand-badge {
    display: none;
  }

  .site-brand-name {
    font-size: 14px;
  }
}
</style>
