<script setup lang="ts">
import type { DocDiagramId } from '@/data/doc-types'

const { id } = defineProps<{
  id: DocDiagramId
}>()

const layoutTreeRows = [
  {
    depth: 0,
    icon: 'i-lucide-file-code-2 text-emerald-600 dark:text-emerald-400',
    path: 'index.html / docs/*.html',
    tag: '可读 HTML',
    desc: '语义化展开，无水合注释',
  },
  {
    depth: 1,
    icon: 'i-lucide-layers text-violet-600 dark:text-violet-400',
    path: 'assets/css/common-[hash].css',
    tag: '多页共同前缀',
    desc: 'UnoCSS、transitions 与根布局底座，强缓存',
  },
  {
    depth: 1,
    icon: 'i-lucide-palette text-sky-600 dark:text-sky-400',
    path: 'assets/css/pages/<page>.css',
    tag: '每页 1～2 link',
    desc: '单页全量或各页剩余样式（跨页自动去重）',
  },
  {
    depth: 1,
    icon: 'i-lucide-sparkles text-violet-600 dark:text-violet-400',
    path: 'assets/css/style-[hash].css',
    tag: 'cssCodeSplit: false',
    desc: '可选全站单文件合并（全局 CSS 自动隔离）',
  },
  {
    depth: 1,
    icon: 'i-lucide-braces text-amber-600 dark:text-amber-400',
    path: 'assets/js/{pages,components,composables,utils}/*',
    tag: '可读 ESM',
    desc: '纯静态页 0 B；交互区保留缩进',
  },
  {
    depth: 1,
    icon: 'i-lucide-package text-rose-600 dark:text-rose-400',
    path: 'assets/js/vendor/<pkg>-[hash].js',
    tag: '压缩 + 哈希',
    desc: 'Rolldown 拆包与按需轻信号内核',
  },
]
</script>

<template>
  <div v-if="id === 'package-layers'" class="diagram-canvas p-5 sm:p-6 space-y-3">
    <div class="flex items-center justify-between gap-2 pb-1">
      <span class="text-xs font-bold uppercase tracking-wider text-muted-foreground">
        三层包架构与依赖方向
      </span>
      <span class="text-[11px] font-mono text-muted-foreground">上层封装下层 · 职责解耦</span>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
      <div
        class="rounded-xl border border-emerald-300/80 dark:border-emerald-800/80 bg-emerald-50/60 dark:bg-emerald-950/35 p-4 space-y-2.5"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            <span
              class="i-lucide-globe text-base text-emerald-600 dark:text-emerald-400 shrink-0"
              aria-hidden="true"
            ></span>
            <span class="font-mono text-sm font-bold text-foreground break-all"
              >vite-plugin-vue-static</span
            >
          </div>
          <span
            class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 dark:bg-emerald-900/70 text-emerald-800 dark:text-emerald-200 shrink-0"
          >
            站点构建首选
          </span>
        </div>
        <p class="text-xs leading-5 text-muted-foreground m-0">
          接入 Vite 8（Rolldown + Lightning CSS），提供目录路由、嵌套布局、UnoCSS、热更新与 vendor
          拆包。
        </p>
        <div class="flex flex-wrap gap-1.5 text-[11px] font-mono text-foreground/80">
          <span class="diagram-chip">src/pages/</span>
          <span class="diagram-chip">layout.vue</span>
          <span class="diagram-chip">UnoCSS</span>
          <span class="diagram-chip">HMR</span>
        </div>
      </div>

      <div
        class="rounded-xl border border-sky-300/80 dark:border-sky-800/80 bg-sky-50/60 dark:bg-sky-950/35 p-4 space-y-2.5"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            <span
              class="i-lucide-terminal text-base text-sky-600 dark:text-sky-400 shrink-0"
              aria-hidden="true"
            ></span>
            <span class="font-mono text-sm font-bold text-foreground break-all"
              >@vue-static-template/node</span
            >
          </div>
          <span
            class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-100 dark:bg-sky-900/70 text-sky-800 dark:text-sky-200 shrink-0"
          >
            零 Vite 依赖
          </span>
        </div>
        <p class="text-xs leading-5 text-muted-foreground m-0">
          纯内存编译 <code class="doc-inline-code">.vue</code> 文件或源码，适配邮件 HTML、PDF
          报表与自定义 Node.js 流水线。
        </p>
        <div class="flex flex-wrap gap-1.5 text-[11px] font-mono text-foreground/80">
          <span class="diagram-chip">compileFile()</span>
          <span class="diagram-chip">inlineCss</span>
          <span class="diagram-chip">template 壳</span>
        </div>
      </div>
    </div>

    <div class="flex items-center justify-center gap-3 text-xs text-muted-foreground py-0.5">
      <span class="i-lucide-arrow-down text-sm text-primary" aria-hidden="true"></span>
      <span>共同调用纯编译内核</span>
      <span class="i-lucide-arrow-down text-sm text-primary" aria-hidden="true"></span>
    </div>

    <div class="rounded-xl border border-border bg-background/90 p-4 space-y-2.5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          <span class="i-lucide-cpu text-base text-primary shrink-0" aria-hidden="true"></span>
          <span class="font-mono text-sm font-bold text-foreground">@vue-static-template/core</span>
        </div>
        <span
          class="px-2 py-0.5 rounded-full text-[11px] font-medium bg-muted text-muted-foreground"
        >
          零 fs / 零 HTML 壳 · 含 ./browser 入口
        </span>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs text-muted-foreground">
        <div class="rounded-lg border border-border/80 bg-muted/30 px-3 py-2">
          <strong class="block text-foreground font-semibold">SFC 静态编译</strong>
          <span>compileSfc() / compilePage()</span>
        </div>
        <div class="rounded-lg border border-border/80 bg-muted/30 px-3 py-2">
          <strong class="block text-foreground font-semibold">双端 Runtime 适配</strong>
          <span>nodeRuntime / browserRuntime</span>
        </div>
        <div class="rounded-lg border border-border/80 bg-muted/30 px-3 py-2">
          <strong class="block text-foreground font-semibold">按需轻信号内核</strong>
          <span>./reactivity（~1.5 KB）</span>
        </div>
      </div>
    </div>
  </div>

  <div v-else-if="id === 'compile-pipeline'" class="diagram-canvas p-5 sm:p-6 space-y-4">
    <div class="flex items-center justify-between gap-2">
      <span class="text-xs font-bold uppercase tracking-wider text-muted-foreground">
        构建期静态编译管线
      </span>
      <span class="text-[11px] font-mono text-primary">零 VDOM · 零水合注释</span>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr_auto_1fr] gap-3 items-center">
      <div class="rounded-xl border border-border bg-background p-4 space-y-2">
        <div class="flex items-center gap-2">
          <span
            class="i-lucide-file-code text-base text-emerald-600 dark:text-emerald-400"
            aria-hidden="true"
          ></span>
          <span class="text-sm font-bold text-foreground">Vue 3 SFC 源码</span>
        </div>
        <div class="space-y-1 text-xs font-mono text-muted-foreground">
          <div class="diagram-chip w-full">&lt;script setup lang="ts"&gt;</div>
          <div class="diagram-chip w-full">&lt;template&gt; 指令与插槽</div>
          <div class="diagram-chip w-full">&lt;style scoped&gt; 原生 CSS</div>
        </div>
      </div>

      <div class="flex justify-center text-primary">
        <span class="i-lucide-arrow-right hidden md:inline-block text-lg" aria-hidden="true"></span>
        <span class="i-lucide-arrow-down md:hidden text-lg" aria-hidden="true"></span>
      </div>

      <div
        class="rounded-xl border border-primary/40 bg-emerald-50/50 dark:bg-emerald-950/30 p-4 space-y-2"
      >
        <div class="flex items-center gap-2">
          <span class="i-lucide-sparkles text-base text-primary" aria-hidden="true"></span>
          <span class="text-sm font-bold text-foreground">构建期静态分析</span>
        </div>
        <ul class="list-none p-0 m-0 space-y-1 text-xs text-muted-foreground">
          <li>1. 静态求值与分支剪枝</li>
          <li>2. 追踪 ref 依赖生成精准更新</li>
          <li>3. 仅在构建期解析，不执行浏览器脚本</li>
        </ul>
      </div>

      <div class="flex justify-center text-primary">
        <span class="i-lucide-arrow-right hidden md:inline-block text-lg" aria-hidden="true"></span>
        <span class="i-lucide-arrow-down md:hidden text-lg" aria-hidden="true"></span>
      </div>

      <div class="rounded-xl border border-border bg-background p-4 space-y-2">
        <div class="flex items-center gap-2">
          <span
            class="i-lucide-folder-output text-base text-sky-600 dark:text-sky-400"
            aria-hidden="true"
          ></span>
          <span class="text-sm font-bold text-foreground">原生静态产物</span>
        </div>
        <div class="space-y-1.5 text-xs">
          <div class="flex items-center justify-between gap-2 rounded-md bg-muted/45 px-2.5 py-1">
            <span class="font-mono font-semibold text-foreground">HTML</span>
            <span class="text-muted-foreground">语义化、缩进可读</span>
          </div>
          <div class="flex items-center justify-between gap-2 rounded-md bg-muted/45 px-2.5 py-1">
            <span class="font-mono font-semibold text-foreground">CSS</span>
            <span class="text-muted-foreground">Lightning CSS 压缩</span>
          </div>
          <div
            class="flex items-center justify-between gap-2 rounded-md bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1"
          >
            <span class="font-mono font-semibold text-primary">JS</span>
            <span class="text-primary font-medium">纯展示 0 B / 局部 ESM</span>
          </div>
        </div>
      </div>
    </div>
  </div>

  <div v-else-if="id === 'layout-a-tree'" class="diagram-canvas p-5 sm:p-6 space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex items-center gap-2">
        <span class="i-lucide-folder-tree text-base text-primary" aria-hidden="true"></span>
        <span class="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          dist/ · Layout A 产物分层视图
        </span>
      </div>
      <span class="text-[11px] font-mono text-muted-foreground"
        >根目录仅放 HTML · 资源全入 assets/</span
      >
    </div>

    <div
      class="rounded-xl border border-border bg-background divide-y divide-border/70 overflow-hidden"
    >
      <div
        v-for="row in layoutTreeRows"
        class="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-4 px-4 py-2.5"
      >
        <div class="flex items-center gap-2 min-w-0" :class="row.depth === 1 ? 'sm:pl-4' : ''">
          <span :class="row.icon" class="text-sm shrink-0" aria-hidden="true"></span>
          <code class="font-mono text-xs sm:text-[13px] font-semibold text-foreground truncate">
            {{ row.path }}
          </code>
        </div>
        <div class="flex items-center gap-2.5 shrink-0 pl-6 sm:pl-0">
          <span class="text-xs text-muted-foreground">{{ row.desc }}</span>
          <span
            class="px-2 py-0.5 rounded-full border border-border bg-muted/50 text-[10px] font-semibold text-foreground/80"
          >
            {{ row.tag }}
          </span>
        </div>
      </div>
    </div>
  </div>

  <div v-else-if="id === 'runtime-adapters'" class="diagram-canvas p-5 sm:p-6 space-y-4">
    <div class="flex items-center justify-between gap-2">
      <span class="text-xs font-bold uppercase tracking-wider text-muted-foreground">
        CompilerRuntime 双端适配层
      </span>
      <span class="text-[11px] font-mono text-muted-foreground">AST · TS 擦除 · 统一排版</span>
    </div>

    <div
      class="rounded-xl border border-primary/40 bg-emerald-50/50 dark:bg-emerald-950/30 p-3.5 text-center space-y-1"
    >
      <div class="font-mono text-sm font-bold text-foreground">@vue-static-template/core</div>
      <div class="text-xs text-muted-foreground">
        统一调用 <code class="doc-inline-code">CompilerRuntime</code> 抽象接口（不直接绑定 node:*
        或原生二进制）
      </div>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
      <div class="rounded-xl border border-border bg-background p-4 space-y-2">
        <div class="flex items-center gap-2">
          <span
            class="i-lucide-server text-base text-emerald-600 dark:text-emerald-400"
            aria-hidden="true"
          ></span>
          <span class="font-mono text-xs font-bold text-foreground">nodeRuntime（默认）</span>
        </div>
        <p class="text-xs leading-5 text-muted-foreground m-0">
          基于原生 <code class="doc-inline-code">oxc-parser</code> 与
          <code class="doc-inline-code">oxc-transform</code>，面向构建机与 CLI 极致速度。
        </p>
      </div>

      <div class="rounded-xl border border-border bg-background p-4 space-y-2">
        <div class="flex items-center gap-2">
          <span
            class="i-lucide-globe text-base text-sky-600 dark:text-sky-400"
            aria-hidden="true"
          ></span>
          <span class="font-mono text-xs font-bold text-foreground"
            >browserRuntime（./browser）</span
          >
        </div>
        <p class="text-xs leading-5 text-muted-foreground m-0">
          基于 <code class="doc-inline-code">babelParse</code> 与
          <code class="doc-inline-code">sucrase</code>，可在浏览器主线程或 Worker 直接编译。
        </p>
      </div>

      <div class="rounded-xl border border-border bg-background p-4 space-y-2">
        <div class="flex items-center gap-2">
          <span
            class="i-lucide-sliders-horizontal text-base text-violet-600 dark:text-violet-400"
            aria-hidden="true"
          ></span>
          <span class="font-mono text-xs font-bold text-foreground">自定义 Runtime</span>
        </div>
        <p class="text-xs leading-5 text-muted-foreground m-0">
          实现 4 个适配方法，可平滑对接 Edge Runtime、自定义沙箱或单测桩环境。
        </p>
      </div>
    </div>

    <div
      class="rounded-lg border border-border/80 bg-muted/40 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground"
    >
      <span class="inline-flex items-center gap-1.5 font-medium text-foreground">
        <span class="i-lucide-wand-sparkles text-sm text-primary" aria-hidden="true"></span>
        双端共用零依赖内置轻量排版器
      </span>
      <span>Node.js 与浏览器输出缩进一致 · 支持传入 Prettier / Oxfmt 回调</span>
    </div>
  </div>
</template>

<style scoped>
.diagram-canvas {
  background-image: radial-gradient(hsl(var(--border) / 0.7) 1px, transparent 1px);
  background-size: 16px 16px;
}

.diagram-chip {
  display: inline-flex;
  align-items: center;
  padding: 0.25rem 0.5rem;
  border-radius: 0.375rem;
  border: 1px solid hsl(var(--border));
  background-color: hsl(var(--background) / 0.9);
}
</style>
