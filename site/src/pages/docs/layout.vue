<script>
const { currentPath = '/docs/introduction', rootPrefix = '../' } = defineProps<{
  currentPath?: string
  rootPrefix?: string
}>()

const isIntro = currentPath === '/docs/introduction'
const isQuickStart = currentPath === '/docs/quick-start'
const isSyntax = currentPath === '/docs/syntax'
const isRouting = currentPath === '/docs/layouts-and-routing'
const isVite = currentPath === '/docs/vite-and-unocss'
const apiHref = `${rootPrefix}api/core.html`
const playgroundHref = `${rootPrefix}playground/index.html`

const sidebarOpen = ref(false)
const menuLabel = computed(() => (sidebarOpen.value ? '收起文档目录' : '文档目录菜单'))

function toggleSidebar() {
  sidebarOpen.value = !sidebarOpen.value
}
</script>

<template>
  <div class="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
    <div class="lg:hidden mb-6">
      <button
        type="button"
        class="w-full flex items-center justify-between px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-sm font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
        @click="toggleSidebar"
      >
        <span>{{ menuLabel }}</span>
        <span class="text-xs text-emerald-600 dark:text-emerald-400">☰</span>
      </button>

      <div
        v-show="sidebarOpen"
        class="mt-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-5 shadow-sm"
      >
        <div class="space-y-1">
          <p class="px-3 text-xs font-bold uppercase tracking-wider text-slate-400">开始使用</p>
          <nav class="flex flex-col gap-0.5 text-sm">
            <a
              href="./introduction.html"
              class="sidebar-link px-3 py-2 rounded-r-lg no-underline"
              :class="{ 'sidebar-active': isIntro }"
            >
              简介与设计理念
            </a>
            <a
              href="./quick-start.html"
              class="sidebar-link px-3 py-2 rounded-r-lg no-underline"
              :class="{ 'sidebar-active': isQuickStart }"
            >
              快速上手
            </a>
          </nav>
        </div>

        <div class="space-y-1">
          <p class="px-3 text-xs font-bold uppercase tracking-wider text-slate-400">核心规范</p>
          <nav class="flex flex-col gap-0.5 text-sm">
            <a
              href="./syntax.html"
              class="sidebar-link px-3 py-2 rounded-r-lg no-underline"
              :class="{ 'sidebar-active': isSyntax }"
            >
              唯一规范语法清单
            </a>
            <a
              href="./layouts-and-routing.html"
              class="sidebar-link px-3 py-2 rounded-r-lg no-underline"
              :class="{ 'sidebar-active': isRouting }"
            >
              多页路由与批量渲染
            </a>
            <a
              href="./vite-and-unocss.html"
              class="sidebar-link px-3 py-2 rounded-r-lg no-underline"
              :class="{ 'sidebar-active': isVite }"
            >
              Vite、UnoCSS 与拆包
            </a>
          </nav>
        </div>

        <div class="space-y-1 pt-2 border-t border-slate-100 dark:border-slate-800">
          <nav class="flex flex-col gap-0.5 text-sm">
            <a :href="apiHref" class="sidebar-link px-3 py-2 rounded-r-lg no-underline">
              API 参考 →
            </a>
            <a :href="playgroundHref" class="sidebar-link px-3 py-2 rounded-r-lg no-underline">
              交互游乐场 →
            </a>
          </nav>
        </div>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-[248px_minmax(0,1fr)] gap-10">
      <aside class="docs-sidebar hidden lg:block lg:sticky lg:top-24 lg:self-start">
        <div class="space-y-6 border-r border-slate-200/80 dark:border-slate-800 pr-5">
          <div class="space-y-1.5">
            <p class="px-3 text-xs font-bold uppercase tracking-wider text-slate-400">开始使用</p>
            <nav class="flex flex-col gap-0.5 text-sm">
              <a
                href="./introduction.html"
                class="sidebar-link px-3 py-2 rounded-r-lg no-underline"
                :class="{ 'sidebar-active': isIntro }"
              >
                简介与设计理念
              </a>
              <a
                href="./quick-start.html"
                class="sidebar-link px-3 py-2 rounded-r-lg no-underline"
                :class="{ 'sidebar-active': isQuickStart }"
              >
                快速上手
              </a>
            </nav>
          </div>

          <div class="space-y-1.5">
            <p class="px-3 text-xs font-bold uppercase tracking-wider text-slate-400">核心规范</p>
            <nav class="flex flex-col gap-0.5 text-sm">
              <a
                href="./syntax.html"
                class="sidebar-link px-3 py-2 rounded-r-lg no-underline"
                :class="{ 'sidebar-active': isSyntax }"
              >
                唯一规范语法清单
              </a>
              <a
                href="./layouts-and-routing.html"
                class="sidebar-link px-3 py-2 rounded-r-lg no-underline"
                :class="{ 'sidebar-active': isRouting }"
              >
                多页路由与批量渲染
              </a>
              <a
                href="./vite-and-unocss.html"
                class="sidebar-link px-3 py-2 rounded-r-lg no-underline"
                :class="{ 'sidebar-active': isVite }"
              >
                Vite、UnoCSS 与拆包
              </a>
            </nav>
          </div>

          <div class="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <p class="px-3 text-xs font-bold uppercase tracking-wider text-slate-400">更多</p>
            <nav class="flex flex-col gap-0.5 text-sm">
              <a :href="apiHref" class="sidebar-link px-3 py-2 rounded-r-lg no-underline">
                API 参考 →
              </a>
              <a :href="playgroundHref" class="sidebar-link px-3 py-2 rounded-r-lg no-underline">
                交互游乐场 →
              </a>
            </nav>
          </div>
        </div>
      </aside>

      <div class="min-w-0">
        <slot />
      </div>
    </div>
  </div>
</template>

<style scoped>
.docs-sidebar {
  view-transition-name: site-sidebar;
}

.sidebar-link {
  color: #475569;
  border-left: 2px solid transparent;
  transition:
    color 0.15s ease,
    background-color 0.15s ease,
    border-color 0.15s ease;

  &:hover {
    color: #059669;
    background-color: #f0fdf4;
  }

  &.sidebar-active {
    color: #047857;
    background-color: #ecfdf5;
    border-left-color: #10b981;
    font-weight: 600;
  }
}
</style>
