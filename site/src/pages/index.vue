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
  tagVariant: 'primary' | 'default'
  tagAppearance: 'subtle' | 'outline'
  description: string
  docsHref: string
  docsLabel: string
  apiHref: string
}

const quickStartHref = href('/docs/[slug]', { slug: 'quick-start' })
const apiMacrosHref = href('/api/[slug]', { slug: 'macros' })
const playgroundHref = href('/playground/')

const packageLayers: PackageLayer[] = [
  {
    name: 'vite-plugin-vue-static',
    badge: '推荐 · 站点构建',
    tagVariant: 'primary',
    tagAppearance: 'subtle',
    description: '接入 Vite 8 构建单页或多页静态站点，支持目录路由、分层哈希和 vendor/ 自动拆包。',
    docsHref: quickStartHref,
    docsLabel: '快速上手',
    apiHref: href('/api/[slug]', { slug: 'vite-plugin' }),
  },
  {
    name: '@vue-static-template/node',
    badge: 'Node.js 编程式编译',
    tagVariant: 'default',
    tagAppearance: 'subtle',
    description:
      '零 Vite 依赖，在 Node.js 中纯内存编译 .vue 文件或源码，适合邮件 HTML、报表导出和自定义流水线。',
    docsHref: href('/docs/[slug]', { slug: 'node-compiler' }),
    docsLabel: '使用指南',
    apiHref: href('/api/[slug]', { slug: 'node' }),
  },
  {
    name: '@vue-static-template/core',
    badge: '纯内核和浏览器编译',
    tagVariant: 'default',
    tagAppearance: 'outline',
    description:
      '零 Node.js 依赖的底层 SFC 编译器，支持通过 ./browser 子入口在浏览器内实时编译（本站游乐场即基于此）。',
    docsHref: href('/docs/[slug]', { slug: 'core-and-browser' }),
    docsLabel: '内核指南',
    apiHref: href('/api/[slug]', { slug: 'core' }),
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
          通过 vite-plugin-vue-static 接入 Vite 8，用精简 Vue 3 SFC 构建单页或多页静态站点。纯静态页
          0 B JS，交互区域按需编译为可读的原生 JS，CSS 默认经 Lightning CSS 压缩。
        </p>
        <div class="home-actions">
          <LuSpace size="sm" justify="center">
            <LuButton size="lg" variant="primary" :href="quickStartHref">快速开始 →</LuButton>
            <LuButton size="lg" variant="default" :href="apiMacrosHref">API 参考</LuButton>
            <LuButton size="lg" variant="ghost" :href="playgroundHref">在线游乐场</LuButton>
          </LuSpace>
        </div>
      </section>

      <LuDivider />

      <section class="home-section">
        <div class="home-section-head">
          <h2 class="home-h2">三层包分工</h2>
          <p class="home-lead">
            建站优先用 vite-plugin-vue-static，离线模板渲染选 Node
            包，自定义工具或浏览器编译选纯内核。
          </p>
        </div>
        <LuGrid :cols="3" :mdCols="2" :smCols="1" gap="lg">
          <LuCard v-for="pkg in packageLayers" :key="pkg.name" hoverable padding="lg">
            <div class="pkg-body">
              <div class="pkg-head">
                <h3 class="pkg-name">{{ pkg.name }}</h3>
                <LuTag :variant="pkg.tagVariant" :appearance="pkg.tagAppearance" size="sm">
                  {{ pkg.badge }}
                </LuTag>
              </div>
              <p class="pkg-desc">{{ pkg.description }}</p>
            </div>
            <template #footer>
              <a :href="pkg.docsHref" data-prefetch="eager" class="pkg-link pkg-link--primary">
                {{ pkg.docsLabel }} →
              </a>
              <span class="pkg-dot" aria-hidden="true">·</span>
              <a :href="pkg.apiHref" data-prefetch="eager" class="pkg-link">API 参考</a>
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

.pkg-body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.pkg-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.pkg-name {
  margin: 0;
  font-family: var(--ui-font-mono, monospace);
  font-size: 15px;
  font-weight: 700;
  color: var(--ui-heading, #1e2433);
}

.pkg-desc {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.65;
  color: var(--ui-gray, #767f90);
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

.pkg-dot {
  color: var(--ui-border, #d0d0d5);
}

.feat-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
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

.feat-title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--ui-heading, #1e2433);
}

.feat-desc {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.65;
  color: var(--ui-gray, #767f90);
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
