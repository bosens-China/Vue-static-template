<script setup lang="ts">
const { currentPath = '/docs/introduction', rootPrefix = '../' } = defineProps<{
  currentPath?: string
  rootPrefix?: string
}>()

const isIntro = currentPath === '/docs/introduction'
const isQuickStart = currentPath === '/docs/quick-start'
const isSyntax = currentPath === '/docs/syntax'
const isRouting = currentPath === '/docs/layouts-and-routing'
const isBestPractices = currentPath === '/docs/best-practices'
const isVite = currentPath === '/docs/vite-and-unocss'
const isComponents = currentPath === '/docs/components'
const apiHref = `${rootPrefix}api/core.html`
const playgroundHref = `${rootPrefix}playground/index.html`

const sidebarOpen = ref(false)
const menuLabel = computed(() => (sidebarOpen.value ? '收起文档目录' : '文档目录菜单'))

function toggleSidebar() {
  sidebarOpen.value = !sidebarOpen.value
}
</script>

<template>
  <div class="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
    <div class="lg:hidden mb-6">
      <button
        type="button"
        :title="menuLabel"
        :aria-label="menuLabel"
        class="w-full flex items-center justify-between px-4 py-2.5 rounded-xl border border-border bg-card text-sm font-semibold text-foreground cursor-pointer"
        @click="toggleSidebar"
      >
        <span class="inline-flex items-center gap-2">
          <span class="i-lucide-panel-left text-base text-primary" aria-hidden="true"></span>
          <span>{{ menuLabel }}</span>
        </span>
        <span class="i-lucide-chevron-down text-sm text-muted-foreground" aria-hidden="true"></span>
      </button>

      <div
        v-show="sidebarOpen"
        class="mt-2 rounded-xl border border-border bg-card p-4 space-y-5 shadow-sm"
      >
        <div class="space-y-1">
          <p class="px-3 text-xs font-bold uppercase tracking-wider text-muted-foreground m-0">
            开始使用
          </p>
          <nav class="flex flex-col gap-0.5 text-sm">
            <a
              href="./introduction.html"
              class="sidebar-link px-3 py-2 rounded-r-lg no-underline"
              :class="{ 'sidebar-active': isIntro }"
            >
              设计初衷与心智模型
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
          <p class="px-3 text-xs font-bold uppercase tracking-wider text-muted-foreground m-0">
            核心指南
          </p>
          <nav class="flex flex-col gap-0.5 text-sm">
            <a
              href="./syntax.html"
              class="sidebar-link px-3 py-2 rounded-r-lg no-underline"
              :class="{ 'sidebar-active': isSyntax }"
            >
              语法指南
            </a>
            <a
              href="./layouts-and-routing.html"
              class="sidebar-link px-3 py-2 rounded-r-lg no-underline"
              :class="{ 'sidebar-active': isRouting }"
            >
              多页路由与嵌套布局
            </a>
            <a
              href="./best-practices.html"
              class="sidebar-link px-3 py-2 rounded-r-lg no-underline"
              :class="{ 'sidebar-active': isBestPractices }"
            >
              最佳实践与 AI 接入
            </a>
          </nav>
        </div>

        <div class="space-y-1">
          <p class="px-3 text-xs font-bold uppercase tracking-wider text-muted-foreground m-0">
            生态与构建
          </p>
          <nav class="flex flex-col gap-0.5 text-sm">
            <a
              href="./vite-and-unocss.html"
              class="sidebar-link px-3 py-2 rounded-r-lg no-underline"
              :class="{ 'sidebar-active': isVite }"
            >
              Vite、UnoCSS 和拆包
            </a>
            <a
              href="./components.html"
              class="sidebar-link px-3 py-2 rounded-r-lg no-underline"
              :class="{ 'sidebar-active': isComponents }"
            >
              Vue 生态改造与组件库接入
            </a>
          </nav>
        </div>

        <div class="space-y-1 pt-2 border-t border-border">
          <nav class="flex flex-col gap-0.5 text-sm">
            <a :href="apiHref" class="sidebar-link px-3 py-2 rounded-r-lg no-underline">
              API 参考 →
            </a>
            <a :href="playgroundHref" class="sidebar-link px-3 py-2 rounded-r-lg no-underline">
              在线游乐场 →
            </a>
          </nav>
        </div>
      </div>
    </div>

    <div class="grid grid-cols-1 lg:grid-cols-[248px_minmax(0,1fr)] gap-10 xl:gap-12">
      <aside class="docs-sidebar hidden lg:block lg:sticky lg:top-24 lg:self-start">
        <div class="space-y-6 border-r border-border pr-5">
          <div class="space-y-1.5">
            <p class="px-3 text-xs font-bold uppercase tracking-wider text-muted-foreground m-0">
              开始使用
            </p>
            <nav class="flex flex-col gap-0.5 text-sm">
              <a
                href="./introduction.html"
                data-prefetch="eager"
                class="sidebar-link px-3 py-2 rounded-r-lg no-underline"
                :class="{ 'sidebar-active': isIntro }"
              >
                设计初衷与心智模型
              </a>
              <a
                href="./quick-start.html"
                data-prefetch="eager"
                class="sidebar-link px-3 py-2 rounded-r-lg no-underline"
                :class="{ 'sidebar-active': isQuickStart }"
              >
                快速上手
              </a>
            </nav>
          </div>

          <div class="space-y-1.5">
            <p class="px-3 text-xs font-bold uppercase tracking-wider text-muted-foreground m-0">
              核心指南
            </p>
            <nav class="flex flex-col gap-0.5 text-sm">
              <a
                href="./syntax.html"
                data-prefetch="eager"
                class="sidebar-link px-3 py-2 rounded-r-lg no-underline"
                :class="{ 'sidebar-active': isSyntax }"
              >
                语法指南
              </a>
              <a
                href="./layouts-and-routing.html"
                data-prefetch="eager"
                class="sidebar-link px-3 py-2 rounded-r-lg no-underline"
                :class="{ 'sidebar-active': isRouting }"
              >
                多页路由与嵌套布局
              </a>
              <a
                href="./best-practices.html"
                data-prefetch="eager"
                class="sidebar-link px-3 py-2 rounded-r-lg no-underline"
                :class="{ 'sidebar-active': isBestPractices }"
              >
                最佳实践与 AI 接入
              </a>
            </nav>
          </div>

          <div class="space-y-1.5">
            <p class="px-3 text-xs font-bold uppercase tracking-wider text-muted-foreground m-0">
              生态与构建
            </p>
            <nav class="flex flex-col gap-0.5 text-sm">
              <a
                href="./vite-and-unocss.html"
                data-prefetch="eager"
                class="sidebar-link px-3 py-2 rounded-r-lg no-underline"
                :class="{ 'sidebar-active': isVite }"
              >
                Vite、UnoCSS 和拆包
              </a>
              <a
                href="./components.html"
                data-prefetch="eager"
                class="sidebar-link px-3 py-2 rounded-r-lg no-underline"
                :class="{ 'sidebar-active': isComponents }"
              >
                Vue 生态改造与组件库接入
              </a>
            </nav>
          </div>

          <div class="space-y-1.5 pt-2 border-t border-border">
            <p class="px-3 text-xs font-bold uppercase tracking-wider text-muted-foreground m-0">
              更多
            </p>
            <nav class="flex flex-col gap-0.5 text-sm">
              <a
                :href="apiHref"
                data-prefetch="eager"
                class="sidebar-link px-3 py-2 rounded-r-lg no-underline"
              >
                API 参考 →
              </a>
              <a :href="playgroundHref" class="sidebar-link px-3 py-2 rounded-r-lg no-underline">
                在线游乐场 →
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
  color: hsl(var(--muted-foreground));
  border-left: 2px solid transparent;
  transition:
    color 0.15s ease,
    background-color 0.15s ease,
    border-color 0.15s ease;

  &:hover {
    color: hsl(var(--primary));
    background-color: hsl(var(--primary-soft));
  }

  &.sidebar-active {
    color: hsl(var(--primary));
    background-color: hsl(var(--primary-soft));
    border-left-color: hsl(var(--primary));
    font-weight: 600;
  }
}
</style>
