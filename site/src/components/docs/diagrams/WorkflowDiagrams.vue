<script setup lang="ts">
import './diagrams.css'
import LuIcon from '@vue-static-template/lulu/LuIcon.vue'
import LuTag from '@vue-static-template/lulu/LuTag.vue'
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
    source: '启用 unocss/vite 时扫描源码与展开 HTML（自动跳过 <pre>/<code> 代码体）',
    output: '并入 common-[hash].css 或页面 CSS',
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
    source: '各层 layout.vue 的共享导入与组件样式（如根布局导入组件库 tokens.css）',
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
  <div v-if="id === 'reactivity-modes'" class="wf-canvas">
    <div class="wf-head">
      <span class="wf-kicker">编译期按需双模式切换</span>
      <span class="wf-accent">按组件粒度自动判断 · 全程无 VDOM</span>
    </div>

    <div class="wf-grid-2">
      <div class="wf-box wf-box--emerald">
        <div class="wf-box-head">
          <span class="wf-title">
            <LuIcon name="zap" :size="15" />
            模式 A：0 B 编译期擦除
          </span>
          <LuTag variant="primary" size="sm">0 B 运行时</LuTag>
        </div>
        <div class="wf-item">
          <strong>触发条件：</strong>局部标量基本值 <code class="doc-inline-code">ref()</code> /
          <code class="doc-inline-code">computed()</code> 且无引用逃逸
        </div>
        <div class="wf-item">
          <strong>编译结果：</strong>剥壳为普通 <code class="doc-inline-code">let</code> + getter +
          作用域消歧的精准 DOM 更新函数
        </div>
        <div class="wf-item"><strong>依赖产物：</strong>不引入任何响应式库，不生成 vendor 内核</div>
      </div>

      <div class="wf-box wf-box--info">
        <div class="wf-box-head">
          <span class="wf-title">
            <LuIcon name="refresh-cw" :size="15" />
            模式 B：惰性深层 Proxy 内核
          </span>
          <LuTag variant="default" appearance="outline" size="sm">gzip ~3.7 KB 共享</LuTag>
        </div>
        <div class="wf-item">
          <strong>触发条件：</strong>持有 Object / Array / Map / Set 深层状态、引用逃逸、调用外部
          <code class="doc-inline-code">useXxx</code> 或
          <code class="doc-inline-code">watch()</code> /
          <code class="doc-inline-code">watchEffect()</code>
        </div>
        <div class="wf-item">
          <strong>编译结果：</strong>惰性深层 <code class="doc-inline-code">Proxy</code> 追踪与精准
          DOM <code class="doc-inline-code">effect()</code>
        </div>
        <div class="wf-item">
          <strong>依赖产物：</strong>跨页共用单份
          <code class="doc-inline-code">reactivity-[hash].js</code> 与
          <code class="doc-inline-code">composables/</code>
        </div>
      </div>
    </div>
  </div>

  <div v-else-if="id === 'css-cascade'" class="wf-canvas">
    <div class="wf-head">
      <span class="wf-kicker">CSS 层叠加载顺序（自上而下，后者优先级更高）</span>
      <span class="wf-accent">每页最多 1～2 个 link · Lightning CSS 压缩</span>
    </div>

    <div class="wf-layers">
      <div v-for="layer in cascadeLayers" class="wf-layer-row">
        <div class="wf-layer-left">
          <span class="wf-order">{{ layer.order }}</span>
          <div class="wf-layer-text">
            <strong>{{ layer.name }}</strong>
            <span>{{ layer.source }}</span>
          </div>
        </div>
        <code class="wf-chip">{{ layer.output }}</code>
      </div>
    </div>
  </div>

  <div v-else-if="id === 'nested-layouts'" class="wf-canvas">
    <div class="wf-head">
      <span class="wf-kicker">嵌套 layout.vue 包裹关系与静态 Props 注入</span>
      <span class="wf-accent">由外到内静态展开 · 0 B 路由脚本</span>
    </div>

    <div class="wf-nest wf-nest--outer">
      <div class="wf-nest-head">
        <code>src/pages/layout.vue</code>
        <span>全站顶栏、搜索与页脚</span>
      </div>
      <div class="wf-nest wf-nest--mid">
        <div class="wf-nest-head">
          <code>src/pages/docs/layout.vue</code>
          <span>文档侧边栏与移动端抽屉</span>
        </div>
        <div class="wf-nest wf-nest--inner">
          <div class="wf-nest-head">
            <span class="wf-title">
              <LuIcon name="file-text" :size="14" />
              <code>src/pages/docs/[slug].vue</code>
            </span>
            <span>经 .paths.ts 批量展开的具体文档页</span>
          </div>
        </div>
      </div>
    </div>

    <div class="wf-props-row">
      <strong>每层自动注入静态 props：</strong>
      <code class="doc-inline-code">currentPath</code>
      <code class="doc-inline-code">pageTitle</code>
      <code class="doc-inline-code">rootPrefix</code>
    </div>
  </div>

  <div v-else-if="id === 'islands-architecture'" class="wf-canvas">
    <div class="wf-head">
      <span class="wf-kicker">静态外壳 + 轻量交互孤岛（页面拆分示意）</span>
      <span class="wf-accent">状态只留在叶子组件</span>
    </div>

    <div class="wf-box">
      <div class="wf-island-bar">
        <span>Header 导航骨架（纯静态 · 0 B JS）</span>
        <LuTag variant="primary" size="sm" icon="zap">ThemeToggle（轻量 ESM）</LuTag>
      </div>
      <div class="wf-island-grid">
        <div class="wf-item wf-item--wide">
          <div class="wf-box-head">
            <strong>文章正文 / 产品方案卡片</strong>
            <code>0 B JS</code>
          </div>
          <p class="wf-desc">
            标题、说明文本、特性列表与弹窗触发（原生 <code class="doc-inline-code">popover</code> /
            <code class="doc-inline-code">&lt;details&gt;</code>）均在构建期展开。
          </p>
        </div>
        <div class="wf-box wf-box--emerald">
          <span class="wf-title">
            <LuIcon name="sliders" :size="14" />
            BillingToggle
          </span>
          <p class="wf-desc">局部交互孤岛：仅此处产出独立 ESM，页面其余区域零运行时。</p>
        </div>
      </div>
      <div class="wf-island-bar">Footer 版权与外链（纯静态 · 0 B JS）</div>
    </div>
  </div>
</template>
