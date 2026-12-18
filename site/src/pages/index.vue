<script setup lang="ts">
import { definePageMeta, ref } from 'vite-plugin-vue-static'
import features from '@/data/features.json'
import { distTreeHtml, homeCounterDemo, sourceTreeHtml } from '@/data/highlighted-demos'
import FeatureCard from '@/components/FeatureCard.vue'
import DemoBlock from '@/components/DemoBlock.vue'
import Counter from '@/components/Counter.vue'
import UiBadge from '@/components/ui/UiBadge.vue'
import UiButton from '@/components/ui/UiButton.vue'
import UiCard from '@/components/ui/UiCard.vue'

definePageMeta({
  title: 'Vue Static Template · 面向静态出包的 Vue 3 SFC 编译器',
  description:
    '基于 Vite 8 的 Vue 3 静态出包编译器。纯静态页 0 B JS，HTML 和业务 JS 默认保持可读，CSS 经 Lightning CSS 自动压缩，同时提供独立 Node.js 和纯内核包。',
  lang: 'zh-CN',
  meta: {
    'og:title': 'Vue Static Template',
    'og:description':
      '基于 Vite 8 的 Vue 3 静态出包编译器。纯静态页 0 B JS，HTML 和业务 JS 默认保持可读，CSS 经 Lightning CSS 自动压缩，同时提供独立 Node.js 和纯内核包。',
    'og:type': 'website',
  },
})

interface PackageLayer {
  name: string
  badge: string
  badgeVariant: 'soft' | 'secondary' | 'outline'
  description: string
  docsHref: string
  docsLabel: string
  apiHref: string
}

const packageLayers: PackageLayer[] = [
  {
    name: 'vite-plugin-vue-static',
    badge: '推荐 · 站点构建',
    badgeVariant: 'soft',
    description:
      '接入 Vite 8 构建单页或多页静态站点，支持目录路由、UnoCSS、分层哈希和 vendor/ 自动拆包。',
    docsHref: './docs/quick-start.html',
    docsLabel: '快速上手',
    apiHref: './api/vite-plugin.html',
  },
  {
    name: '@vue-static-template/node',
    badge: 'Node.js 编程式编译',
    badgeVariant: 'secondary',
    description:
      '零 Vite 依赖，在 Node.js 中纯内存编译 .vue 文件或源码，适合邮件 HTML、报表导出和自定义流水线。',
    docsHref: './docs/node-compiler.html',
    docsLabel: '使用指南',
    apiHref: './api/node.html',
  },
  {
    name: '@vue-static-template/core',
    badge: '纯内核和浏览器编译',
    badgeVariant: 'outline',
    description:
      '零 Node.js 依赖的底层 SFC 编译器，支持通过 ./browser 子入口在浏览器内实时编译（本站游乐场即基于此）。',
    docsHref: './docs/core-and-browser.html',
    docsLabel: '内核指南',
    apiHref: './api/core.html',
  },
]

const lastCount = ref(1)

function handlePreviewChange(nextValue: number) {
  lastCount.value = nextValue
}
</script>

<template>
  <main class="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-16 sm:space-y-20">
    <section class="hero-section text-center max-w-3xl mx-auto space-y-6">
      <div>
        <UiBadge variant="soft">Vite 8 原生管线 · 零 VDOM · 纯静态页 0 B JS</UiBadge>
      </div>
      <h1
        class="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-foreground leading-tight m-0"
      >
        用 Vue 3 语法编译 <span class="hero-accent">纯静态站点</span>
      </h1>
      <p class="text-base sm:text-xl text-muted-foreground leading-relaxed m-0">
        通过 vite-plugin-vue-static 接入 Vite 8，用精简 Vue 3 SFC 构建单页或多页静态站点。纯静态页 0
        B JS，交互区域按需编译为可读的原生 JS，CSS 默认经 Lightning CSS 压缩。
      </p>
      <div class="flex flex-wrap items-center justify-center gap-3 pt-2">
        <UiButton size="lg" href="./docs/quick-start.html">快速开始 →</UiButton>
        <UiButton size="lg" variant="outline" href="./api/vite-plugin.html">API 参考</UiButton>
        <UiButton size="lg" variant="secondary" href="./playground/index.html">在线游乐场</UiButton>
      </div>
    </section>

    <section class="space-y-8">
      <div class="text-center space-y-2">
        <h2 class="text-2xl sm:text-3xl font-bold text-foreground m-0">三层包分工</h2>
        <p class="text-sm text-muted-foreground m-0">
          建站优先用 vite-plugin-vue-static，离线模板渲染选 Node
          包，自定义工具或浏览器编译选纯内核。
        </p>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div v-for="pkg in packageLayers" :key="pkg.name" class="h-full">
          <UiCard rounded="xl" class="package-card h-full flex flex-col justify-between">
            <div class="space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h3 class="text-base font-bold font-mono text-foreground m-0">{{ pkg.name }}</h3>
                <UiBadge :variant="pkg.badgeVariant">{{ pkg.badge }}</UiBadge>
              </div>
              <p class="text-sm leading-relaxed text-muted-foreground m-0">
                {{ pkg.description }}
              </p>
            </div>
            <template #footer>
              <a
                :href="pkg.docsHref"
                data-prefetch="eager"
                class="text-sm font-medium text-primary no-underline hover:underline"
              >
                {{ pkg.docsLabel }} →
              </a>
              <span class="text-border" aria-hidden="true">·</span>
              <a
                :href="pkg.apiHref"
                data-prefetch="eager"
                class="text-sm font-medium text-muted-foreground no-underline hover:text-primary hover:underline"
              >
                API 参考
              </a>
            </template>
          </UiCard>
        </div>
      </div>
    </section>

    <section class="space-y-8">
      <div class="text-center space-y-2">
        <h2 class="text-2xl sm:text-3xl font-bold text-foreground m-0">
          为什么选择 Vue Static Template
        </h2>
        <p class="text-sm text-muted-foreground m-0">
          本区卡片在构建期直接由 JSON 展开为静态 HTML，不输出组件 JS。
        </p>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        <FeatureCard
          v-for="item in features"
          :key="item.title"
          :icon="item.icon"
          :title="item.title"
          :description="item.description"
        />
      </div>
    </section>

    <section class="space-y-6">
      <div class="text-center space-y-2">
        <h2 class="text-2xl font-bold text-foreground m-0">源码和构建产物对比</h2>
        <p class="text-sm text-muted-foreground m-0">
          HTML 和业务 JS 默认可读，CSS 和 vendor
          依赖自动压缩，无水合注释，可直接交付部署或后端集成。
        </p>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <UiCard flush rounded="2xl" class="overflow-hidden bg-muted/30 shadow-none">
          <div
            class="px-5 py-3 border-b border-border text-xs font-semibold uppercase tracking-wider text-primary"
          >
            源码 · src/pages/ 目录路由
          </div>
          <div v-html="sourceTreeHtml"></div>
        </UiCard>

        <UiCard flush rounded="2xl" class="overflow-hidden bg-muted/30 shadow-none">
          <div
            class="px-5 py-3 border-b border-border text-xs font-semibold uppercase tracking-wider text-muted-foreground"
          >
            产物 · dist/ 分层目录
          </div>
          <div v-html="distTreeHtml"></div>
        </UiCard>
      </div>
    </section>

    <DemoBlock
      title="轻响应式实时预览"
      description="下方 Counter 组件内部使用了 ref、computed、defineEmits 和 lodash-es 的 debounce。点击右上角可对比调用方 SFC 源码，以及经内核编译展开的 HTML、scoped CSS 和原生 JS。"
      badge="交互示例"
      :code="homeCounterDemo.code"
      :highlightedCode="homeCounterDemo.highlightedCode"
      :compiledHtml="homeCounterDemo.compiledHtml"
      :highlightedCompiledHtml="homeCounterDemo.highlightedCompiledHtml"
      :compiledCss="homeCounterDemo.compiledCss"
      :highlightedCompiledCss="homeCounterDemo.highlightedCompiledCss"
      :compiledJs="homeCounterDemo.compiledJs"
      :highlightedCompiledJs="homeCounterDemo.highlightedCompiledJs"
    >
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <Counter label="点赞计数" :start="1" @change="handlePreviewChange" />
        <p class="text-sm font-medium text-primary m-0">当前组件回调值：{{ lastCount }}</p>
      </div>
    </DemoBlock>
  </main>
</template>

<style scoped>
.hero-accent {
  color: hsl(var(--primary));
}

.package-card {
  transition:
    border-color 0.2s ease,
    box-shadow 0.2s ease;

  &:hover {
    border-color: hsl(var(--primary));
    box-shadow: 0 10px 28px hsl(var(--primary) / 0.1);
  }
}
</style>
