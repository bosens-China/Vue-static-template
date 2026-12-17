<script>
import ThemeToggle from '../components/ThemeToggle.vue'

const { currentPath = '/', rootPrefix = './' } = defineProps<{
  currentPath?: string
  pageTitle?: string
  rootPrefix?: string
}>()

const homeHref = `${rootPrefix}index.html`
const docsHref = `${rootPrefix}docs/introduction.html`
const apiHref = `${rootPrefix}api/core.html`
const playgroundHref = `${rootPrefix}playground/index.html`

const isHome = currentPath === '/'
const isDocs = currentPath.startsWith('/docs/')
const isApi = currentPath.startsWith('/api/')
const isPlayground = currentPath.startsWith('/playground')

const mobileMenuOpen = ref(false)

function toggleMobileMenu() {
  mobileMenuOpen.value = !mobileMenuOpen.value
}
</script>

<template>
  <div class="site-shell min-h-screen flex flex-col">
    <header
      class="site-header sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-950/90 backdrop-blur"
    >
      <div class="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <a
          :href="homeHref"
          class="brand-link inline-flex items-center gap-2.5 no-underline shrink-0"
        >
          <span
            class="brand-badge inline-flex items-center justify-center w-8 h-8 rounded-lg bg-emerald-500 text-white font-extrabold text-sm shadow-sm"
          >
            V
          </span>
          <span class="font-bold text-slate-900 dark:text-slate-50 tracking-tight">
            Vue Static Template
          </span>
          <span
            class="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 text-xs font-semibold"
          >
            v3
          </span>
        </a>

        <div class="flex items-center gap-2">
          <nav class="hidden md:flex items-center gap-1 text-sm font-medium">
            <a
              :href="homeHref"
              class="nav-link px-3 py-1.5 rounded-lg no-underline"
              :class="{ 'nav-active': isHome }"
            >
              首页
            </a>
            <a
              :href="docsHref"
              class="nav-link px-3 py-1.5 rounded-lg no-underline"
              :class="{ 'nav-active': isDocs }"
            >
              文档
            </a>
            <a
              :href="apiHref"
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

          <ThemeToggle />

          <button
            type="button"
            aria-label="打开导航菜单"
            class="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 cursor-pointer"
            @click="toggleMobileMenu"
          >
            <svg
              class="w-4 h-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <line x1="4" x2="20" y1="6" y2="6" />
              <line x1="4" x2="20" y1="12" y2="12" />
              <line x1="4" x2="20" y1="18" y2="18" />
            </svg>
          </button>
        </div>
      </div>

      <nav
        v-show="mobileMenuOpen"
        class="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 py-3 flex flex-col gap-1 text-sm font-medium"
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

    <footer
      class="border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 py-8 mt-16"
    >
      <div
        class="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs sm:text-sm text-slate-500 dark:text-slate-400 text-center sm:text-left"
      >
        <p>由 vite-plugin-vue-static + UnoCSS 编译生成 · 零 VDOM 静态出包</p>
        <p>MIT License · ES2023 · 原生 CSS · Light / Dark</p>
      </div>
    </footer>
  </div>
</template>

<style>
*,
*::before,
*::after {
  box-sizing: border-box;
  border-width: 0;
  border-style: solid;
  border-color: #e2e8f0;
}

html.dark *,
html.dark *::before,
html.dark *::after {
  border-color: #1e293b;
}

body {
  margin: 0;
}

html.dark .nav-link {
  color: #cbd5e1;
}

html.dark .nav-link:hover {
  color: #34d399;
  background-color: rgba(16, 185, 129, 0.12);
}

html.dark .nav-link.nav-active {
  color: #34d399;
  background-color: rgba(16, 185, 129, 0.16);
}

html.dark .sidebar-link {
  color: #94a3b8;
}

html.dark .sidebar-link:hover {
  color: #34d399;
  background-color: rgba(16, 185, 129, 0.1);
}

html.dark .sidebar-link.sidebar-active {
  color: #34d399;
  background-color: rgba(16, 185, 129, 0.14);
  border-left-color: #34d399;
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
  color: #475569;
  transition:
    color 0.15s ease,
    background-color 0.15s ease;

  &:hover {
    color: #059669;
    background-color: #f0fdf4;
  }

  &.nav-active {
    color: #047857;
    background-color: #d1fae5;
    font-weight: 600;
  }
}
</style>
