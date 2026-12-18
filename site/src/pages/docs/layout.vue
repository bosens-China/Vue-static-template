<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'

const { currentPath = '/docs/introduction', rootPrefix = '../' } = defineProps<{
  currentPath?: string
  rootPrefix?: string
}>()

const navGroups = [
  {
    title: '开始使用',
    items: [
      { slug: 'introduction', label: '设计初衷和选包指南' },
      { slug: 'quick-start', label: '快速上手' },
    ],
  },
  {
    title: 'Vite 站点开发',
    items: [
      { slug: 'syntax', label: '模板和基础语法' },
      { slug: 'reactivity', label: '轻响应式和局部交互' },
      { slug: 'layouts-and-routing', label: '多页路由和嵌套布局' },
      { slug: 'css-and-unocss', label: 'CSS 和 UnoCSS' },
      { slug: 'vite-build', label: 'Vite 8 构建和静态辅助' },
      { slug: 'best-practices', label: '动静拆分和多页性能' },
      { slug: 'components', label: 'Vue 组件改造和生态接入' },
    ],
  },
  {
    title: '工程化和工具链',
    items: [
      { slug: 'typescript', label: 'TypeScript 和 Volar' },
      { slug: 'eslint', label: 'ESLint 校验' },
      { slug: 'formatting', label: '代码格式化' },
      { slug: 'ai', label: '接入 AI' },
    ],
  },
  {
    title: '脱离 Vite 和内核',
    items: [
      { slug: 'node-compiler', label: 'Node.js 编程式编译' },
      { slug: 'core-and-browser', label: '编译内核和浏览器编译' },
    ],
  },
]

const apiHref = `${rootPrefix}api/vite-plugin.html`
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
        <div v-for="group in navGroups" class="space-y-1">
          <p class="px-3 text-xs font-bold uppercase tracking-wider text-muted-foreground m-0">
            {{ group.title }}
          </p>
          <nav class="flex flex-col gap-0.5 text-sm">
            <a
              v-for="item in group.items"
              :href="'./' + item.slug + '.html'"
              class="sidebar-link px-3 py-2 rounded-r-lg no-underline"
              :class="{ 'sidebar-active': currentPath === '/docs/' + item.slug }"
            >
              {{ item.label }}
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
      <aside
        class="docs-sidebar hidden lg:block lg:sticky lg:top-24 lg:self-start lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto"
      >
        <div class="space-y-6 border-r border-border pr-5">
          <div v-for="group in navGroups" class="space-y-1.5">
            <p class="px-3 text-xs font-bold uppercase tracking-wider text-muted-foreground m-0">
              {{ group.title }}
            </p>
            <nav class="flex flex-col gap-0.5 text-sm">
              <a
                v-for="item in group.items"
                :href="'./' + item.slug + '.html'"
                data-prefetch="eager"
                class="sidebar-link px-3 py-2 rounded-r-lg no-underline"
                :class="{ 'sidebar-active': currentPath === '/docs/' + item.slug }"
              >
                {{ item.label }}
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
