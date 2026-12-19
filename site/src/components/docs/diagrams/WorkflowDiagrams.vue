<script setup lang="ts">
import type { DocDiagramId } from '@/data/doc-types'

const { id } = defineProps<{
  id: DocDiagramId
}>()

const cascadeLayers = [
  {
    order: '01',
    name: '全局样式',
    source: 'index.html <link rel="stylesheet">（cssCodeSplit: false 时隔离为 global）',
    output: '公共变量、重置与全局样式',
  },
  {
    order: '02',
    name: 'UnoCSS 原子样式',
    source: 'unocss/vite 自动扫描源码与展开 HTML',
    output: '并入 common-[hash].css / pages/<page>.css',
  },
  {
    order: '03',
    name: '页面过渡样式',
    source: '多页站点自动生成 120 ms @view-transition',
    output: '并入 common-[hash].css / style-[hash].css',
  },
  {
    order: '04',
    name: '外到内布局 CSS',
    source: '各层 layout.vue 的共享导入与组件样式（推荐根布局放公共 Token）',
    output: '稳定进入 common-[hash].css 跨页复用',
  },
  {
    order: '05',
    name: '当前页样式',
    source: '当前页共享导入、组件样式与页面自身 <style>',
    output: '按原层序合并至 assets/css/pages/<page>.css',
  },
]
</script>

<template>
  <div v-if="id === 'reactivity-modes'" class="diagram-canvas p-5 sm:p-6 space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <span class="text-xs font-bold uppercase tracking-wider text-muted-foreground">
        编译期按需双模式切换
      </span>
      <span class="text-[11px] font-mono text-primary">按组件粒度自动判断 · 全程无 VDOM</span>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div
        class="rounded-xl border border-emerald-300/80 dark:border-emerald-800/80 bg-background p-4 space-y-3"
      >
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span
              class="i-lucide-zap text-base text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            ></span>
            <span class="text-sm font-bold text-foreground">模式 A：0 B 擦除模式</span>
          </div>
          <span
            class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200"
          >
            0 B 运行时
          </span>
        </div>
        <div class="space-y-1.5 text-xs text-muted-foreground">
          <div class="rounded-lg bg-muted/45 px-3 py-2">
            <strong class="text-foreground">触发条件：</strong>仅使用本地
            <code class="doc-inline-code">ref()</code> 与
            <code class="doc-inline-code">computed()</code>
          </div>
          <div class="rounded-lg bg-muted/45 px-3 py-2">
            <strong class="text-foreground">编译结果：</strong>剥壳为普通
            <code class="doc-inline-code">let</code> + getter + 精准 DOM 更新函数
          </div>
          <div class="rounded-lg bg-muted/45 px-3 py-2">
            <strong class="text-foreground">依赖产物：</strong>不引入任何响应式库，不生成 vendor
            内核
          </div>
        </div>
      </div>

      <div
        class="rounded-xl border border-sky-300/80 dark:border-sky-800/80 bg-background p-4 space-y-3"
      >
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span
              class="i-lucide-activity text-base text-sky-600 dark:text-sky-400"
              aria-hidden="true"
            ></span>
            <span class="text-sm font-bold text-foreground">模式 B：轻信号内核模式</span>
          </div>
          <span
            class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-100 dark:bg-sky-900/60 text-sky-800 dark:text-sky-200"
          >
            ~1.5 KB 共享
          </span>
        </div>
        <div class="space-y-1.5 text-xs text-muted-foreground">
          <div class="rounded-lg bg-muted/45 px-3 py-2">
            <strong class="text-foreground">触发条件：</strong>调用外部
            <code class="doc-inline-code">use*</code>、<code class="doc-inline-code">watch()</code>
            或 <code class="doc-inline-code">watchEffect()</code>
          </div>
          <div class="rounded-lg bg-muted/45 px-3 py-2">
            <strong class="text-foreground">编译结果：</strong>模板绑定编译为精准 DOM
            <code class="doc-inline-code">effect()</code>，保留
            <code class="doc-inline-code">.value</code>
          </div>
          <div class="rounded-lg bg-muted/45 px-3 py-2">
            <strong class="text-foreground">依赖产物：</strong>跨页共用单份
            <code class="doc-inline-code">reactivity-[hash].js</code> 与
            <code class="doc-inline-code">composables/</code>
          </div>
        </div>
      </div>
    </div>
  </div>

  <div v-else-if="id === 'css-cascade'" class="diagram-canvas p-5 sm:p-6 space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-2 pb-1">
      <span class="text-xs font-bold uppercase tracking-wider text-muted-foreground">
        CSS 层叠加载顺序（自上而下，后者优先级更高）
      </span>
      <span class="text-[11px] font-mono text-primary"
        >每页最多 1～2 个 link · Lightning CSS 压缩</span
      >
    </div>

    <div class="space-y-2">
      <div
        v-for="layer in cascadeLayers"
        class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-border bg-background px-4 py-2.5"
      >
        <div class="flex items-center gap-3 min-w-0">
          <span
            class="inline-flex items-center justify-center w-6 h-6 rounded-md bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800 text-[11px] font-mono font-bold text-primary shrink-0"
          >
            {{ layer.order }}
          </span>
          <div class="min-w-0">
            <span class="text-sm font-semibold text-foreground">{{ layer.name }}</span>
            <span class="hidden sm:inline text-muted-foreground mx-1.5">·</span>
            <span class="block sm:inline text-xs text-muted-foreground">{{ layer.source }}</span>
          </div>
        </div>
        <code
          class="text-[11px] font-mono text-foreground/80 bg-muted/55 px-2 py-0.5 rounded-md shrink-0 self-start sm:self-auto"
        >
          {{ layer.output }}
        </code>
      </div>
    </div>
  </div>

  <div v-else-if="id === 'nested-layouts'" class="diagram-canvas p-5 sm:p-6 space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <span class="text-xs font-bold uppercase tracking-wider text-muted-foreground">
        嵌套 layout.vue 包裹关系与静态 Props 注入
      </span>
      <span class="text-[11px] font-mono text-primary">由外到内静态展开 · 0 B 路由脚本</span>
    </div>

    <div
      class="rounded-xl border-2 border-dashed border-border bg-background/80 p-3.5 sm:p-4 space-y-3"
    >
      <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span class="font-mono font-bold text-foreground">src/pages/layout.vue</span>
        <span class="text-muted-foreground">全站顶栏、搜索与页脚</span>
      </div>

      <div
        class="rounded-xl border border-sky-300/80 dark:border-sky-800/80 bg-sky-50/40 dark:bg-sky-950/25 p-3.5 sm:p-4 space-y-3"
      >
        <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span class="font-mono font-bold text-sky-700 dark:text-sky-300"
            >src/pages/docs/layout.vue</span
          >
          <span class="text-muted-foreground">文档侧边栏与移动端目录</span>
        </div>

        <div
          class="rounded-xl border border-emerald-300/80 dark:border-emerald-800/80 bg-emerald-50/60 dark:bg-emerald-950/35 p-3.5 flex flex-wrap items-center justify-between gap-2"
        >
          <div class="flex items-center gap-2">
            <span class="i-lucide-file-text text-base text-primary" aria-hidden="true"></span>
            <span class="font-mono text-xs font-bold text-foreground"
              >src/pages/docs/[slug].vue</span
            >
          </div>
          <span class="text-xs text-muted-foreground">经 .paths.ts 批量展开的具体文档页</span>
        </div>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <span class="font-semibold text-foreground">每层自动注入静态 props：</span>
      <code class="doc-inline-code">currentPath</code>
      <code class="doc-inline-code">pageTitle</code>
      <code class="doc-inline-code">rootPrefix</code>
    </div>
  </div>

  <div v-else-if="id === 'islands-architecture'" class="diagram-canvas p-5 sm:p-6 space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <span class="text-xs font-bold uppercase tracking-wider text-muted-foreground">
        静态外壳 + 轻量交互孤岛（页面拆分示意）
      </span>
      <span class="text-[11px] font-mono text-primary">状态只留在叶子组件</span>
    </div>

    <div class="rounded-xl border border-border bg-background p-4 space-y-3">
      <div
        class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/80 bg-muted/35 px-3.5 py-2.5"
      >
        <span class="text-xs font-medium text-muted-foreground"
          >Header 导航骨架（纯静态 · 0 B JS）</span
        >
        <span
          class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-primary/50 bg-emerald-50 dark:bg-emerald-950/60 text-xs font-mono font-semibold text-primary"
        >
          <span class="i-lucide-zap text-xs" aria-hidden="true"></span>
          ThemeToggle（轻量 ESM）
        </span>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div class="sm:col-span-2 rounded-lg border border-border/80 bg-muted/25 p-3.5 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-semibold text-foreground">文章正文 / 产品方案卡片</span>
            <span class="text-[11px] font-mono text-muted-foreground">0 B JS</span>
          </div>
          <p class="text-xs text-muted-foreground m-0">
            标题、说明文本、特性列表与弹窗触发（原生 <code class="doc-inline-code">popover</code> /
            <code class="doc-inline-code">&lt;details&gt;</code>）均在构建期展开。
          </p>
        </div>
        <div
          class="rounded-lg border border-primary/50 bg-emerald-50/60 dark:bg-emerald-950/35 p-3.5 space-y-1.5"
        >
          <div class="flex items-center gap-1.5 text-xs font-bold text-primary">
            <span class="i-lucide-toggle-right text-sm" aria-hidden="true"></span>
            <span>BillingToggle</span>
          </div>
          <p class="text-xs text-muted-foreground m-0">
            局部交互孤岛：仅此处产出独立 ESM，页面其余区域零运行时。
          </p>
        </div>
      </div>

      <div
        class="rounded-lg border border-border/80 bg-muted/35 px-3.5 py-2 text-xs text-muted-foreground"
      >
        Footer 版权与外链（纯静态 · 0 B JS）
      </div>
    </div>
  </div>
</template>

<style scoped>
.diagram-canvas {
  background-image: radial-gradient(hsl(var(--border) / 0.7) 1px, transparent 1px);
  background-size: 16px 16px;
}
</style>
