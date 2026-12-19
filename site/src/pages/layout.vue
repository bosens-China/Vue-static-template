<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'
import { initCodeBlockCopy } from 'site/code/copy'
import SiteSearch from '@/components/SiteSearch.vue'
import ThemeToggle from '@/components/ThemeToggle.vue'
import UiBadge from '@/components/ui/UiBadge.vue'

const { currentPath = '/', rootPrefix = './' } = defineProps<{
  currentPath?: string
  pageTitle?: string
  rootPrefix?: string
}>()

const homeHref = `${rootPrefix}index.html`
const docsHref = `${rootPrefix}docs/introduction.html`
const apiHref = `${rootPrefix}api/macros.html`
const playgroundHref = `${rootPrefix}playground/index.html`
const llmsHref = `${rootPrefix}llms.txt`
const githubHref = 'https://github.com/bosens-China/Vue-static-template'

const isHome = currentPath === '/'
const isDocs = currentPath.startsWith('/docs/')
const isApi = currentPath.startsWith('/api/')
const isPlayground = currentPath.startsWith('/playground')

const mobileMenuOpen = ref(false)
const menuAriaLabel = computed(() => (mobileMenuOpen.value ? '关闭导航菜单' : '打开导航菜单'))

function toggleMobileMenu() {
  mobileMenuOpen.value = !mobileMenuOpen.value
}

initCodeBlockCopy()
</script>

<template>
  <div class="site-shell min-h-screen flex flex-col">
    <header
      class="site-header sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur"
    >
      <div
        class="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4"
      >
        <a :href="homeHref" class="brand-link inline-flex items-center gap-2 no-underline shrink-0">
          <svg
            class="brand-logo w-8 h-8 shrink-0 rounded-lg shadow-sm"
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
          <span class="font-bold text-foreground tracking-tight text-sm sm:text-base">
            Vue Static Template
          </span>
          <span class="hidden sm:inline-flex">
            <UiBadge variant="soft">Vue 3</UiBadge>
          </span>
        </a>

        <div class="flex items-center gap-1.5 sm:gap-2">
          <nav class="hidden md:flex items-center gap-1 text-sm font-medium mr-1">
            <a
              :href="homeHref"
              data-prefetch="eager"
              class="nav-link px-3 py-1.5 rounded-lg no-underline"
              :class="{ 'nav-active': isHome }"
            >
              首页
            </a>
            <a
              :href="docsHref"
              data-prefetch="eager"
              class="nav-link px-3 py-1.5 rounded-lg no-underline"
              :class="{ 'nav-active': isDocs }"
            >
              文档
            </a>
            <a
              :href="apiHref"
              data-prefetch="eager"
              class="nav-link px-3 py-1.5 rounded-lg no-underline"
              :class="{ 'nav-active': isApi }"
            >
              API
            </a>
            <a
              :href="playgroundHref"
              data-no-prerender
              class="nav-link px-3 py-1.5 rounded-lg no-underline"
              :class="{ 'nav-active': isPlayground }"
            >
              游乐场
            </a>
          </nav>

          <SiteSearch :rootPrefix="rootPrefix" />

          <a
            :href="githubHref"
            target="_blank"
            rel="noopener noreferrer"
            title="GitHub 仓库"
            aria-label="访问 GitHub 仓库"
            class="icon-link inline-flex items-center justify-center w-9 h-9 rounded-lg border border-input bg-background text-muted-foreground no-underline shrink-0"
          >
            <svg class="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path
                d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.57.1.78-.25.78-.55 0-.27-.01-1.17-.02-2.12-3.2.7-3.88-1.36-3.88-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.19-3.08-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11.03 11.03 0 0 1 5.78 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.08 0 4.41-2.69 5.39-5.25 5.67.41.36.78 1.06.78 2.13 0 1.54-.01 2.78-.01 3.16 0 .31.21.66.79.55A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z"
              />
            </svg>
          </a>

          <ThemeToggle />

          <button
            type="button"
            :title="menuAriaLabel"
            :aria-label="menuAriaLabel"
            class="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-input bg-background text-muted-foreground cursor-pointer"
            @click="toggleMobileMenu"
          >
            <span
              v-show="!mobileMenuOpen"
              class="i-lucide-menu text-base"
              aria-hidden="true"
            ></span>
            <span v-show="mobileMenuOpen" class="i-lucide-x text-base" aria-hidden="true"></span>
          </button>
        </div>
      </div>

      <nav
        v-show="mobileMenuOpen"
        class="md:hidden border-t border-border bg-background px-4 py-3 flex flex-col gap-1 text-sm font-medium"
      >
        <a
          :href="homeHref"
          class="nav-link px-3 py-2 rounded-lg no-underline"
          :class="{ 'nav-active': isHome }"
        >
          首页
        </a>
        <a
          :href="docsHref"
          class="nav-link px-3 py-2 rounded-lg no-underline"
          :class="{ 'nav-active': isDocs }"
        >
          文档
        </a>
        <a
          :href="apiHref"
          class="nav-link px-3 py-2 rounded-lg no-underline"
          :class="{ 'nav-active': isApi }"
        >
          API
        </a>
        <a
          :href="playgroundHref"
          data-no-prerender
          class="nav-link px-3 py-2 rounded-lg no-underline"
          :class="{ 'nav-active': isPlayground }"
        >
          游乐场
        </a>
      </nav>
    </header>

    <div class="flex-1">
      <slot />
    </div>

    <footer class="border-t border-border/80 py-6 mt-12">
      <div
        class="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-muted-foreground"
      >
        <p class="m-0">MIT License · Vue Static Template</p>
        <div class="flex items-center gap-3">
          <a
            :href="githubHref"
            target="_blank"
            rel="noopener noreferrer"
            class="text-muted-foreground no-underline hover:text-primary"
          >
            GitHub
          </a>
          <span aria-hidden="true">·</span>
          <a
            :href="llmsHref"
            data-no-prerender
            class="text-muted-foreground no-underline hover:text-primary"
          >
            llms.txt
          </a>
        </div>
      </div>
    </footer>
  </div>
</template>

<style>
:root {
  --background: 0 0% 100%;
  --foreground: 222 47% 11%;
  --card: 0 0% 100%;
  --card-foreground: 222 47% 11%;
  --popover: 0 0% 100%;
  --popover-foreground: 222 47% 11%;
  --primary: 161 84% 34%;
  --primary-foreground: 0 0% 100%;
  --primary-soft: 152 81% 96%;
  --secondary: 210 40% 96%;
  --secondary-foreground: 222 47% 11%;
  --muted: 210 40% 96%;
  --muted-foreground: 215 16% 45%;
  --accent: 210 40% 95%;
  --accent-foreground: 222 47% 11%;
  --destructive: 0 84% 58%;
  --destructive-foreground: 0 0% 100%;
  --border: 214 32% 91%;
  --input: 214 32% 89%;
  --ring: 160 84% 39%;
  --radius: 0.75rem;
}

html.dark {
  --background: 222 47% 6%;
  --foreground: 210 40% 98%;
  --card: 222 47% 8.5%;
  --card-foreground: 210 40% 98%;
  --popover: 222 47% 9%;
  --popover-foreground: 210 40% 98%;
  --primary: 158 64% 52%;
  --primary-foreground: 164 86% 10%;
  --primary-soft: 164 60% 15%;
  --secondary: 217 33% 16%;
  --secondary-foreground: 210 40% 98%;
  --muted: 217 33% 15%;
  --muted-foreground: 215 20% 65%;
  --accent: 217 33% 17%;
  --accent-foreground: 210 40% 98%;
  --destructive: 0 63% 48%;
  --destructive-foreground: 0 0% 100%;
  --border: 217 33% 18%;
  --input: 217 33% 21%;
  --ring: 158 64% 52%;
}

*,
*::before,
*::after {
  box-sizing: border-box;
  border-width: 0;
  border-style: solid;
  border-color: hsl(var(--border));
}

body {
  margin: 0;
}

.shiki,
.shiki span {
  color: var(--shiki-light);
}

.shiki {
  background-color: #f8fafc;
  margin: 0;
  padding: 1rem;
  overflow-x: auto;
  font-size: 0.8125rem;
  line-height: 1.65;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}

html.dark .shiki,
html.dark .shiki span {
  color: var(--shiki-dark);
}

html.dark .shiki {
  background-color: #0d1117;
}
</style>

<style scoped>
.site-shell {
  font-family:
    Inter,
    system-ui,
    -apple-system,
    BlinkMacSystemFont,
    'Segoe UI',
    sans-serif;
}

.site-header {
  view-transition-name: site-header;
}

.icon-link {
  transition:
    border-color 0.15s ease,
    color 0.15s ease;

  &:hover {
    border-color: hsl(var(--primary));
    color: hsl(var(--primary));
  }
}

.nav-link {
  color: hsl(var(--muted-foreground));
  transition:
    color 0.15s ease,
    background-color 0.15s ease;

  &:hover {
    color: hsl(var(--primary));
    background-color: hsl(var(--primary-soft));
  }

  &.nav-active {
    color: hsl(var(--primary));
    background-color: hsl(var(--primary-soft));
    font-weight: 600;
  }
}
</style>
