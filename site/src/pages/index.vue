<script setup lang="ts">
import { definePageMeta, href, ref } from 'vite-plugin-vue-static'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import LuCard from '@vue-static-template/lulu/LuCard.vue'
import LuCodeBlock from '@vue-static-template/lulu/LuCodeBlock.vue'
import LuContainer from '@vue-static-template/lulu/LuContainer.vue'
import LuDivider from '@vue-static-template/lulu/LuDivider.vue'
import LuGrid from '@vue-static-template/lulu/LuGrid.vue'
import LuIcon from '@vue-static-template/lulu/LuIcon.vue'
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
  title: 'Vue Static Template · 面向静态出包的 Vue 3 SFC 编译器',
  description:
    '基于 Vite 8 的 Vue 3 静态出包编译器。纯静态页编译为 0 B JS 的可读 HTML 和压缩 CSS，交互区域按需编译为细粒度原生 JS，并配套可选组件库与组合式函数生态。',
  lang: 'zh-CN',
  meta: {
    'og:title': 'Vue Static Template',
    'og:description':
      '基于 Vite 8 的 Vue 3 静态出包编译器。纯静态页 0 B JS，交互区域按需编译为可读的原生 JS。',
    'og:type': 'website',
  },
})

interface EcosystemItem {
  title: string
  pkg: string
  description: string
  links: ReadonlyArray<{ label: string; href: string; primary?: boolean; arrow?: boolean }>
}

const quickStartHref = href('/docs/[slug]', { slug: 'quick-start' })
const componentsHref = href('/components/')
const playgroundHref = href('/playground/')

const ecosystemItems: EcosystemItem[] = [
  {
    title: '站点构建插件',
    pkg: 'vite-plugin-vue-static',
    description: '接入 Vite 8 构建单页或多页静态站，提供目录路由、嵌套布局、批量路径和智能拆包。',
    links: [
      { label: '快速上手', href: quickStartHref, primary: true, arrow: true },
      { label: '插件 API', href: href('/api/[slug]', { slug: 'vite-plugin' }) },
    ],
  },
  {
    title: 'LuLu 零 VDOM 组件库',
    pkg: '@vue-static-template/lulu',
    description: '官方零 VDOM 源码组件库，纯展示组件编译为 0 B JS，浮层采用原生 Top Layer。',
    links: [
      { label: '浏览组件', href: componentsHref, primary: true, arrow: true },
      { label: '快速上手', href: href('/components/[slug]', { slug: 'getting-started' }) },
    ],
  },
  {
    title: 'Hooks 与状态管理',
    pkg: '@vue-static-template/use',
    description:
      '基于轻信号内核的按需组合式函数，提供 defineStore 跨页持久化、防抖节流和 DOM 观察器。',
    links: [
      {
        label: 'Hooks 指南',
        href: href('/use/[slug]', { slug: 'overview' }),
        primary: true,
        arrow: true,
      },
      { label: 'defineStore', href: href('/use/[slug]', { slug: 'store' }) },
    ],
  },
  {
    title: '底层引擎与 Markdown',
    pkg: '@vue-static-template/node · core · markdown',
    description:
      '零 Vite 依赖的 Node.js 编译、浏览器端纯内核（./browser）和 Frontmatter Markdown 扩展。',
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
        <LuTag variant="primary" size="md">Vite 8 原生管线 · 零 VDOM · 纯静态 0 B JS</LuTag>
        <h1 class="home-title">
          <span class="home-nowrap">用 Vue 3 语法编译</span>
          <span class="home-accent">纯静态站点</span>
        </h1>
        <p class="home-subtitle">
          通过 vite-plugin-vue-static 接入 Vite 8，用精简 Vue 3 SFC 编写单页或多页静态站点。
          纯静态页面编译期展开为 0 B JS 的可读 HTML，交互区域按需编译为细粒度原生 JS。
        </p>
        <div class="home-actions">
          <LuSpace size="sm" justify="center" wrap>
            <LuButton size="lg" variant="primary" :href="quickStartHref">
              <span>快速开始</span>
              <LuIcon name="arrow-right" :size="15" />
            </LuButton>
            <LuButton size="lg" variant="default" :href="playgroundHref">在线游乐场</LuButton>
          </LuSpace>
        </div>
      </section>

      <LuDivider />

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
        description="下方 Counter 组件使用了 ref、computed、defineEmits 和 lodash-es 的 debounce。点击右下角「查看源码」可对比 SFC 源码，以及编译展开后的 dist/ 目录结构、HTML、scoped CSS 和原生 JS。"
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

      <LuDivider />

      <section class="home-section home-section--calm">
        <div class="home-section-head">
          <h2 class="home-h2">按需扩展生态</h2>
          <p class="home-lead">核心编译器零绑定，按项目需要独立选用官方生态包。</p>
        </div>
        <LuGrid :cols="2" :mdCols="2" :smCols="1" gap="md">
          <LuCard v-for="item in ecosystemItems" :key="item.pkg" hoverable padding="md">
            <div class="eco-card">
              <div class="eco-head">
                <h3 class="eco-title">{{ item.title }}</h3>
                <span class="eco-pkg">{{ item.pkg }}</span>
              </div>
              <p class="eco-desc">{{ item.description }}</p>
              <div class="eco-links">
                <a
                  v-for="link in item.links"
                  :key="link.href"
                  :href="link.href"
                  data-prefetch="eager"
                  class="eco-link"
                  :class="link.primary ? 'eco-link--primary' : undefined"
                >
                  <span>{{ link.label }}</span>
                  <LuIcon v-if="link.arrow" name="arrow-right" :size="13" />
                </a>
              </div>
            </div>
          </LuCard>
        </LuGrid>
      </section>
    </div>
  </LuContainer>
</template>

<style scoped>
.home-page {
  display: flex;
  flex-direction: column;
  gap: 52px;
  padding: 52px 0 64px;
}
.home-hero {
  max-width: 740px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 18px;
}
.home-title {
  margin: 0;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  column-gap: 0.28em;
  font-size: clamp(28px, 4.8vw, 52px);
  font-weight: 700;
  line-height: 1.22;
  letter-spacing: -0.02em;
  color: var(--ui-heading, #1e2433);
}
.home-nowrap,
.home-accent {
  white-space: nowrap;
}
.home-accent {
  color: var(--ui-blue);
}
.home-subtitle {
  margin: 0;
  font-size: 16px;
  line-height: 1.75;
  color: var(--ui-gray, #767f90);
}
.home-actions {
  padding-top: 6px;
}
.home-section {
  display: flex;
  flex-direction: column;
  gap: 24px;
}
.home-section--calm {
  gap: 20px;
}
.home-section-head {
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.home-h2 {
  margin: 0;
  font-size: 28px;
  font-weight: 700;
  line-height: 1.3;
  letter-spacing: -0.02em;
  color: var(--ui-heading, #1e2433);
}
.home-lead {
  margin: 0;
  font-size: 15px;
  line-height: 1.65;
  color: var(--ui-gray, #767f90);
}
.feat-body,
.eco-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.feat-index {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: calc(var(--ui-radius, 6px) + 2px);
  background-color: var(--vst-soft-bg);
  border: 1px solid var(--vst-soft-border);
  font-family: var(--ui-font-mono, monospace);
  font-size: 13px;
  font-weight: 700;
  color: var(--ui-blue);
}
.feat-title,
.eco-title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--ui-heading, #1e2433);
}
.feat-title {
  font-weight: 700;
}
.feat-desc,
.eco-desc {
  margin: 0;
  font-size: 14px;
  line-height: 1.65;
  color: var(--ui-gray, #767f90);
}
.eco-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px 12px;
}
.eco-pkg {
  font-family: var(--ui-font-mono, monospace);
  font-size: 13px;
  color: var(--ui-gray, #767f90);
}
.eco-links {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 14px;
  padding-top: 2px;
}
.eco-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  font-weight: 500;
  color: var(--ui-gray, #767f90);
  text-decoration: none;
  &:hover {
    color: var(--ui-blue);
    text-decoration: underline;
  }
}
.eco-link--primary {
  color: var(--ui-blue);
  font-weight: 600;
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
  .home-subtitle {
    font-size: 15px;
  }
  .home-h2 {
    font-size: 24px;
  }
}
</style>
