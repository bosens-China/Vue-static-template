<script setup lang="ts">
const { currentPath = '/api/core', rootPrefix = '../' } = defineProps<{
  currentPath?: string
  rootPrefix?: string
}>()

const isCore = currentPath === '/api/core'
const isVitePlugin = currentPath === '/api/vite-plugin'
const isMacros = currentPath === '/api/macros'
const docsHref = `${rootPrefix}docs/introduction.html`
const playgroundHref = `${rootPrefix}playground/index.html`

const sidebarOpen = ref(false)
const menuLabel = computed(() => (sidebarOpen.value ? '收起 API 目录' : 'API 目录菜单'))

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
        class="mt-2 rounded-xl border border-border bg-card p-4 space-y-4 shadow-sm"
      >
        <div class="space-y-1">
          <p class="px-3 text-xs font-bold uppercase tracking-wider text-muted-foreground m-0">
            API 参考
          </p>
          <nav class="flex flex-col gap-0.5 text-sm">
            <a
              href="./core.html"
              class="sidebar-link px-3 py-2 rounded-r-lg no-underline"
              :class="{ 'sidebar-active': isCore }"
            >
              @vue-static-template/core
            </a>
            <a
              href="./vite-plugin.html"
              class="sidebar-link px-3 py-2 rounded-r-lg no-underline"
              :class="{ 'sidebar-active': isVitePlugin }"
            >
              vite-plugin-vue-static
            </a>
            <a
              href="./macros.html"
              class="sidebar-link px-3 py-2 rounded-r-lg no-underline"
              :class="{ 'sidebar-active': isMacros }"
            >
              编译宏、原语和内置 Props
            </a>
          </nav>
        </div>

        <div class="space-y-1 pt-2 border-t border-border">
          <nav class="flex flex-col gap-0.5 text-sm">
            <a :href="docsHref" class="sidebar-link px-3 py-2 rounded-r-lg no-underline">
              阅读指南文档 →
            </a>
            <a :href="playgroundHref" class="sidebar-link px-3 py-2 rounded-r-lg no-underline">
              进入在线游乐场 →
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
              API 参考
            </p>
            <nav class="flex flex-col gap-0.5 text-sm">
              <a
                href="./core.html"
                data-prefetch="eager"
                class="sidebar-link px-3 py-2 rounded-r-lg no-underline"
                :class="{ 'sidebar-active': isCore }"
              >
                @vue-static-template/core
              </a>
              <a
                href="./vite-plugin.html"
                data-prefetch="eager"
                class="sidebar-link px-3 py-2 rounded-r-lg no-underline"
                :class="{ 'sidebar-active': isVitePlugin }"
              >
                vite-plugin-vue-static
              </a>
              <a
                href="./macros.html"
                data-prefetch="eager"
                class="sidebar-link px-3 py-2 rounded-r-lg no-underline"
                :class="{ 'sidebar-active': isMacros }"
              >
                编译宏、原语和内置 Props
              </a>
            </nav>
          </div>

          <div class="space-y-1.5 pt-2 border-t border-border">
            <p class="px-3 text-xs font-bold uppercase tracking-wider text-muted-foreground m-0">
              相关入口
            </p>
            <nav class="flex flex-col gap-0.5 text-sm">
              <a
                :href="docsHref"
                data-prefetch="eager"
                class="sidebar-link px-3 py-2 rounded-r-lg no-underline"
              >
                指南文档 →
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
