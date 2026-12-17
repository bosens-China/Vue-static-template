<script>
import features from '../data/features.json'
import snippets from '../data/demo-snippets.json'
import { distTreeHtml, homeCounterHtml, sourceTreeHtml } from '../data/highlighted-demos'
import FeatureCard from '../components/FeatureCard.vue'
import DemoBlock from '../components/DemoBlock.vue'
import Counter from '../components/Counter.vue'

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
  <main class="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-16 sm:space-y-20">
    <section class="hero-section text-center max-w-3xl mx-auto space-y-6">
      <span
        class="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/70 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-semibold"
      >
        零 VDOM · oxc-parser + magic-string · 多页 SSG 与批量渲染
      </span>
      <h1
        class="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-slate-900 dark:text-slate-50 leading-tight"
      >
        渐进式 <span class="hero-accent">Vue 3 静态编译器</span>
      </h1>
      <p class="text-base sm:text-xl text-slate-600 dark:text-slate-400 leading-relaxed">
        使用熟悉的 Vue 3 单文件组件和 UnoCSS 构建静态页面与文档站。纯静态页不输出
        JS，交互区域按需编译为可读的原生 ES2023 代码。
      </p>
      <div class="flex flex-wrap items-center justify-center gap-3 pt-2">
        <a
          href="./docs/introduction.html"
          class="px-5 sm:px-6 py-2.5 sm:py-3 rounded-xl bg-emerald-600 text-white font-semibold text-sm no-underline hover:bg-emerald-700 shadow-sm"
        >
          开始阅读文档 →
        </a>
        <a
          href="./api/core.html"
          class="px-5 sm:px-6 py-2.5 sm:py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-semibold text-sm no-underline hover:border-emerald-400"
        >
          浏览 API 参考
        </a>
        <a
          href="./playground/index.html"
          class="px-5 sm:px-6 py-2.5 sm:py-3 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold text-sm no-underline hover:bg-emerald-100 dark:hover:bg-emerald-950"
        >
          进入交互游乐场
        </a>
      </div>
    </section>

    <section class="space-y-8">
      <div class="text-center space-y-2">
        <h2 class="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-50">
          为什么选择 Vue Static Template
        </h2>
        <p class="text-sm text-slate-500 dark:text-slate-400">
          以下特性卡片来自 features.json，在构建期直接展开为真实 DOM，组件本身零 JS 输出
        </p>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        <FeatureCard
          v-for="item in features"
          :icon="item.icon"
          :title="item.title"
          :description="item.description"
        />
      </div>
    </section>

    <section class="space-y-6">
      <div class="text-center space-y-2">
        <h2 class="text-2xl font-bold text-slate-900 dark:text-slate-50">源码 vs 人类可读产物</h2>
        <p class="text-sm text-slate-500 dark:text-slate-400">
          清晰分层，无压缩代码，无水合注释，可直接交付后端集成。
        </p>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <div
          class="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
        >
          <div
            class="px-5 py-3 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400"
          >
            源码 · src/pages/ 目录路由
          </div>
          <div v-html="sourceTreeHtml"></div>
        </div>

        <div
          class="rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
        >
          <div
            class="px-5 py-3 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold uppercase tracking-wider text-sky-700 dark:text-sky-400"
          >
            产物 · dist/ 清晰分层目录
          </div>
          <div v-html="distTreeHtml"></div>
        </div>
      </div>
    </section>

    <DemoBlock
      title="首页轻响应式即时预览"
      description="下方 Counter 组件使用 ref、computed、defineEmits 和 lodash-es 的 debounce，点击右上角可查看或复制源码。"
      badge="Live Demo"
      :code="snippets.homeCounter"
      :highlightedCode="homeCounterHtml"
    >
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <Counter label="快速体验点赞" :start="1" @change="handlePreviewChange" />
        <p class="text-sm font-medium text-emerald-700 dark:text-emerald-400">
          当前组件回调值：{{ lastCount }}
        </p>
      </div>
    </DemoBlock>
  </main>
</template>

<style scoped>
.hero-accent {
  background: linear-gradient(120deg, #42b883 15%, #0ea5e9 85%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
</style>
