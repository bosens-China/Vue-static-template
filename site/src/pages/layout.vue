<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'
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
const apiHref = `${rootPrefix}api/vite-plugin.html`
const playgroundHref = `${rootPrefix}playground/index.html`
const llmsHref = `${rootPrefix}llms.txt`
const llmsFullHref = `${rootPrefix}llms-full.txt`

const isHome = currentPath === '/'
const isDocs = currentPath.startsWith('/docs/')
const isApi = currentPath.startsWith('/api/')
const isPlayground = currentPath.startsWith('/playground')

const mobileMenuOpen = ref(false)
const menuAriaLabel = computed(() => (mobileMenuOpen.value ? '关闭导航菜单' : '打开导航菜单'))

function toggleMobileMenu() {
  mobileMenuOpen.value = !mobileMenuOpen.value
}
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
              class="nav-link px-3 py-1.5 rounded-lg no-underline"
              :class="{ 'nav-active': isPlayground }"
            >
              游乐场
            </a>
          </nav>

          <SiteSearch :rootPrefix="rootPrefix" />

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

    <footer class="border-t border-border bg-muted/40 py-8 mt-16">
      <div
        class="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs sm:text-sm text-muted-foreground text-center sm:text-left"
      >
        <p class="m-0">由 vite-plugin-vue-static 和 UnoCSS 编译生成 · 零 VDOM 静态出包</p>
        <p class="m-0">
          MIT License · Vite 8 ·
          <a :href="llmsHref" class="text-primary no-underline hover:underline">llms.txt</a>
          ·
          <a :href="llmsFullHref" class="text-primary no-underline hover:underline"
            >llms-full.txt</a
          >
        </p>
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
