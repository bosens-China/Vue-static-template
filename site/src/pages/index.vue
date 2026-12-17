<script setup lang="ts">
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
    '使用 Vue 3 单文件组件编写静态站点与文档站，编译输出格式化、可读、零运行时的纯 HTML、CSS 和轻响应式 JS。',
  lang: 'zh-CN',
  meta: {
    'og:title': 'Vue Static Template',
    'og:type': 'website',
  },
})

const lastCount = ref(1)

function handlePreviewChange(nextValue: number) {
  lastCount.value = nextValue
}
</script>

<template>
  <main class="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-16 sm:space-y-20">
    <section class="hero-section text-center max-w-3xl mx-auto space-y-6">
      <div>
        <UiBadge variant="soft">零 VDOM · oxc-parser + magic-string · 多页 SSG 与批量渲染</UiBadge>
      </div>
      <h1
        class="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-foreground leading-tight m-0"
      >
        渐进式 <span class="hero-accent">Vue 3 静态编译器</span>
      </h1>
      <p class="text-base sm:text-xl text-muted-foreground leading-relaxed m-0">
        使用熟悉的 Vue 3 单文件组件和 UnoCSS 构建静态页面与文档站。纯静态页不输出
        JS，交互区域按需编译为可读的原生 ES2023 代码。
      </p>
      <div class="flex flex-wrap items-center justify-center gap-3 pt-2">
        <UiButton size="lg" href="./docs/introduction.html">开始阅读文档 →</UiButton>
        <UiButton size="lg" variant="outline" href="./api/core.html">浏览 API 参考</UiButton>
        <UiButton size="lg" variant="secondary" href="./playground/index.html">
          进入在线游乐场
        </UiButton>
      </div>
    </section>

    <section class="space-y-8">
      <div class="text-center space-y-2">
        <h2 class="text-2xl sm:text-3xl font-bold text-foreground m-0">
          为什么选择 Vue Static Template
        </h2>
        <p class="text-sm text-muted-foreground m-0">
          以下特性卡片来自 features.json，在构建期直接展开为真实 DOM，组件本身零 JS 输出。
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
        <h2 class="text-2xl font-bold text-foreground m-0">源码 vs 人类可读产物</h2>
        <p class="text-sm text-muted-foreground m-0">
          清晰分层，无压缩代码，无水合注释，可直接交付后端集成。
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
            产物 · dist/ 清晰分层目录
          </div>
          <div v-html="distTreeHtml"></div>
        </UiCard>
      </div>
    </section>

    <DemoBlock
      title="首页轻响应式即时预览"
      description="下方 Counter 组件基于 UiButton 封装，使用 ref、computed、defineEmits 和 lodash-es 的 debounce；点击右上角可对比 Vue SFC 源码与编译后的 HTML、CSS 和 JS。"
      badge="Live Demo"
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
        <Counter label="快速体验点赞" :start="1" @change="handlePreviewChange" />
        <p class="text-sm font-medium text-primary m-0">当前组件回调值：{{ lastCount }}</p>
      </div>
    </DemoBlock>
  </main>
</template>

<style scoped>
.hero-accent {
  color: hsl(var(--primary));
}
</style>
