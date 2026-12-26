<script setup lang="ts">
import { definePageMeta, href, ref } from 'vite-plugin-vue-static'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import LuCard from '@vue-static-template/lulu/LuCard.vue'
import LuCodeBlock from '@vue-static-template/lulu/LuCodeBlock.vue'
import LuContainer from '@vue-static-template/lulu/LuContainer.vue'
import LuDivider from '@vue-static-template/lulu/LuDivider.vue'
import LuGrid from '@vue-static-template/lulu/LuGrid.vue'
import LuSpace from '@vue-static-template/lulu/LuSpace.vue'
import LuTag from '@vue-static-template/lulu/LuTag.vue'
import features from '@/data/features.json'
import {
  distTreeCode,
  distTreeHtml,
  homeCounterDemo,
  sourceTreeCode,
  sourceTreeHtml,
} from '@/data/highlighted-demos'
import DemoBlock from '@/components/DemoBlock.vue'
import Counter from '@/components/Counter.vue'

definePageMeta({
  title: 'Vue Static Template · 面向静态出包的 Vue 3 SFC 编译器与零 VDOM 生态',
  description:
    '基于 Vite 8 的 Vue 3 静态出包编译器，配套 LuLu 零 VDOM 组件库、@vue-static-template/use 组合式函数与 Node.js / Core / Markdown 底层引擎。纯静态页 0 B JS，交互按需编译。',
  lang: 'zh-CN',
  meta: {
    'og:title': 'Vue Static Template',
    'og:description':
      '基于 Vite 8 的 Vue 3 静态出包编译器，配套 LuLu 零 VDOM 组件库、Hooks 状态管理与 Node.js / Core / Markdown 底层引擎。',
    'og:type': 'website',
  },
})

interface EcosystemPillar {
  title: string
  pkg: string
  badge: string
  tagVariant: 'primary' | 'default'
  tagAppearance: 'subtle' | 'outline'
  description: string
  links: ReadonlyArray<{ label: string; href: string; primary?: boolean }>
}

const quickStartHref = href('/docs/[slug]', { slug: 'quick-start' })
const componentsHref = href('/components/')
const playgroundHref = href('/playground/')

const ecosystemPillars: EcosystemPillar[] = [
  {
    title: '框架与站点构建',
    pkg: 'vite-plugin-vue-static',
    badge: '推荐 · 站点构建',
    tagVariant: 'primary',
    tagAppearance: 'subtle',
    description:
      '接入 Vite 8 构建单页或多页静态站点，支持目录路由、嵌套 layout.vue、批量 .paths、分层哈希与 vendor/ 自动拆包。',
    links: [
      { label: '快速上手 →', href: quickStartHref, primary: true },
      { label: '插件 API', href: href('/api/[slug]', { slug: 'vite-plugin' }) },
    ],
  },
  {
    title: 'LuLu 零 VDOM 组件库',
    pkg: '@vue-static-template/lulu',
    badge: '54 个现代组件',
    tagVariant: 'primary',
    tagAppearance: 'outline',
    description:
      '官方配套零 VDOM 组件库，覆盖 8 大分类与原生 CSS 三层令牌。纯展示组件编译为 0 B JS，浮层与交互采用原生 Top Layer。',
    links: [
      { label: '浏览组件总览 →', href: componentsHref, primary: true },
      { label: '快速上手', href: href('/components/[slug]', { slug: 'getting-started' }) },
    ],
  },
  {
    title: 'Hooks & 状态管理',
    pkg: '@vue-static-template/use',
    badge: '按需组合式函数',
    tagVariant: 'default',
    tagAppearance: 'subtle',
    description:
      '基于轻信号内核构建，提供 defineStore（跨页持久化与 <head> 首屏防闪烁）、Web Storage、防抖节流、异步中止与 DOM 观察器。',
    links: [
      { label: 'Hooks 指南 →', href: href('/use/[slug]', { slug: 'overview' }), primary: true },
      { label: 'defineStore', href: href('/use/[slug]', { slug: 'store' }) },
    ],
  },
  {
    title: 'Node.js / Core / Markdown 底层引擎',
    pkg: '@vue-static-template/node · core · markdown',
    badge: '底层引擎 & 扩展',
    tagVariant: 'default',
    tagAppearance: 'outline',
    description:
      '零 Vite 依赖的 Node.js 编程式编译、支持浏览器端编译的纯内核（./browser），以及开箱支持 Frontmatter 与集合查询的 Markdown 扩展。',
    links: [
      { label: 'Node API', href: href('/api/[slug]', { slug: 'node' }), primary: true },
      { label: 'Core 内核', href: href('/api/[slug]', { slug: 'core' }) },
      { label: 'Markdown', href: href('/api/[slug]', { slug: 'markdown' }) },
    ],
  },
]

const lastCount = ref(1)

function handlePreviewChange(nextValue: number) {
  lastCount.value = nextValue
}
</script>

<template>
  <LuContainer size="xl" padding="md" as="main">
    <div class="home-page">
      <section class="home-hero">
        <LuTag variant="primary" size="md">Vite 8 原生管线 · 零 VDOM · 纯静态页 0 B JS</LuTag>
        <h1 class="home-title">用 Vue 3 语法编译 <span class="home-accent">纯静态站点</span></h1>
        <p class="home-subtitle">
          通过 vite-plugin-vue-static 接入 Vite 8，用精简 Vue 3 SFC
          构建单页或多页静态站点，并开箱搭配 LuLu 零 VDOM 组件库与
          @vue-static-template/use。纯静态页 0 B JS，交互区域按需编译为可读的原生 JS。
        </p>
        <div class="home-actions">
          <LuSpace size="sm" justify="center" wrap>
            <LuButton size="lg" variant="primary" :href="quickStartHref">快速开始 →</LuButton>
            <LuButton size="lg" variant="default" :href="componentsHref">LuLu 组件库</LuButton>
            <LuButton size="lg" variant="ghost" :href="playgroundHref">在线游乐场</LuButton>
          </LuSpace>
        </div>
      </section>

      <LuDivider />

      <section class="home-section">
        <div class="home-section-head">
          <h2 class="home-h2">完整生态全景</h2>
          <p class="home-lead">
            从 Vite 8 站点框架、54 个 LuLu 零 VDOM 组件、按需 Hooks 状态管理到 Node.js / Core /
            Markdown 底层引擎，按需取用、零运行时包袱。
          </p>
        </div>
        <LuGrid :cols="2" :mdCols="2" :smCols="1" gap="lg">
          <LuCard v-for="pillar in ecosystemPillars" :key="pillar.pkg" hoverable padding="lg">
            <div class="pkg-body">
              <div class="pkg-head">
                <h3 class="pkg-title">{{ pillar.title }}</h3>
                <LuTag :variant="pillar.tagVariant" :appearance="pillar.tagAppearance" size="sm">
                  {{ pillar.badge }}
                </LuTag>
              </div>
              <p class="pkg-name">{{ pillar.pkg }}</p>
              <p class="pkg-desc">{{ pillar.description }}</p>
            </div>
            <template #footer>
              <div class="pkg-links">
                <a
                  v-for="item in pillar.links"
                  :key="item.href"
                  :href="item.href"
                  data-prefetch="eager"
                  class="pkg-link"
                  :class="item.primary ? 'pkg-link--primary' : undefined"
                >
                  {{ item.label }}
                </a>
              </div>
            </template>
          </LuCard>
        </LuGrid>
      </section>

      <section class="home-section">
        <div class="home-section-head">
          <h2 class="home-h2">为什么选择 Vue Static Template</h2>
          <p class="home-lead">本区卡片在构建期直接由 JSON 展开为静态 HTML，不输出组件 JS。</p>
        </div>
        <LuGrid :cols="3" :mdCols="2" :smCols="1" gap="lg">
          <LuCard v-for="item in features" :key="item.title" hoverable padding="lg">
            <div class="feat-body">
              <span class="feat-index">{{ item.icon }}</span>
              <h3 class="feat-title">{{ item.title }}</h3>
              <p class="feat-desc">{{ item.description }}</p>
            </div>
          </LuCard>
        </LuGrid>
      </section>

      <section class="home-section">
        <div class="home-section-head">
          <h2 class="home-h2">源码和构建产物对比</h2>
          <p class="home-lead">
            HTML 和业务 JS 默认可读，CSS 和 vendor
            依赖自动压缩，无水合注释，可直接交付部署或后端集成。
          </p>
        </div>
        <LuGrid :cols="2" :smCols="1" gap="lg">
          <LuCodeBlock
            label="源码"
            title="src/pages/ 目录路由"
            lang="tree"
            :code="sourceTreeCode"
            :highlightedHtml="sourceTreeHtml"
          />
          <LuCodeBlock
            label="产物"
            title="dist/ 分层目录"
            lang="tree"
            :code="distTreeCode"
            :highlightedHtml="distTreeHtml"
          />
        </LuGrid>
      </section>

      <DemoBlock
        title="轻响应式实时预览"
        description="下方 Counter 组件内部使用了 ref、computed、defineEmits 和 lodash-es 的 debounce。点击右下角「查看源码」可对比调用方 SFC 源码，以及经内核编译展开的 dist/ 目录结构与完整 HTML、scoped CSS 和原生 JS。"
        badge="交互示例"
        :sourceName="homeCounterDemo.sourceName"
        :code="homeCounterDemo.code"
        :highlightedCode="homeCounterDemo.highlightedCode"
        :outputFiles="homeCounterDemo.outputFiles"
        :treeNodes="homeCounterDemo.treeNodes"
        :distSummary="homeCounterDemo.distSummary"
      >
        <div class="home-demo-stage">
          <Counter label="点赞计数" :start="1" @change="handlePreviewChange" />
          <p class="home-demo-callback">当前组件回调值：{{ lastCount }}</p>
        </div>
      </DemoBlock>
    </div>
  </LuContainer>
</template>

<style scoped>
.home-page {
  display: flex;
  flex-direction: column;
  gap: 56px;
  padding: 56px 0 64px;
}
.home-hero {
  max-width: 780px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 20px;
}
.home-title {
  margin: 0;
  font-size: clamp(32px, 5.2vw, 56px);
  font-weight: 800;
  line-height: 1.12;
  letter-spacing: -0.03em;
  color: var(--ui-heading, #1e2433);
  text-wrap: balance;
}
.home-accent {
  color: var(--ui-blue);
  white-space: nowrap;
}
.home-subtitle {
  margin: 0;
  font-size: clamp(15px, 1.8vw, 18px);
  line-height: 1.7;
  color: var(--ui-gray, #767f90);
}
.home-actions {
  padding-top: 8px;
}
.home-section {
  display: flex;
  flex-direction: column;
  gap: 24px;
}
.home-section-head {
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.home-h2 {
  margin: 0;
  font-size: clamp(22px, 2.8vw, 30px);
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--ui-heading, #1e2433);
}
.home-lead {
  margin: 0;
  font-size: 14.5px;
  color: var(--ui-gray, #767f90);
}
.pkg-body,
.feat-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.pkg-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.pkg-title,
.feat-title {
  margin: 0;
  font-size: 16.5px;
  font-weight: 700;
  color: var(--ui-heading, #1e2433);
}
.pkg-name {
  margin: 0;
  font-family: var(--ui-font-mono, monospace);
  font-size: 12.5px;
  color: var(--ui-blue);
}
.pkg-desc,
.feat-desc {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.65;
  color: var(--ui-gray, #767f90);
}
.pkg-links {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 14px;
}
.pkg-link {
  font-size: 13.5px;
  font-weight: 500;
  color: var(--ui-gray, #767f90);
  text-decoration: none;
  &:hover {
    color: var(--ui-blue);
    text-decoration: underline;
  }
}
.pkg-link--primary {
  color: var(--ui-blue);
  font-weight: 600;
}
.feat-index {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: calc(var(--ui-radius, 6px) + 2px);
  background-color: var(--vst-soft-bg);
  border: 1px solid var(--vst-soft-border);
  font-family: var(--ui-font-mono, monospace);
  font-size: 13px;
  font-weight: 700;
  color: var(--ui-blue);
}
.home-demo-stage {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.home-demo-callback {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--ui-blue);
}
@media (max-width: 640px) {
  .home-page {
    gap: 40px;
    padding: 36px 0 48px;
  }
}
</style>
