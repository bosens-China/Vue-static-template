<script setup lang="ts">
import './diagrams.css'
import LuIcon from '@vue-static-template/lulu/LuIcon.vue'
import LuTag from '@vue-static-template/lulu/LuTag.vue'
import type { LuIconName } from '@vue-static-template/lulu/types'
import type { DocDiagramId } from '@/data/doc-types'

const { id } = defineProps<{
  id: DocDiagramId
}>()

const layoutTreeRows: Array<{
  depth: number
  icon: LuIconName
  path: string
  tag: string
  desc: string
}> = [
  {
    depth: 0,
    icon: 'code',
    path: 'index.html / docs/*.html',
    tag: '可读 HTML',
    desc: '语义化展开，无水合注释',
  },
  {
    depth: 1,
    icon: 'layers',
    path: 'assets/css/common-[hash].css',
    tag: '多页共同前缀',
    desc: 'Token、transitions 与根布局底座，强缓存',
  },
  {
    depth: 1,
    icon: 'palette',
    path: 'assets/css/pages/<page>.css',
    tag: '每页 1～2 link',
    desc: '单页全量或各页剩余样式（跨页自动去重）',
  },
  {
    depth: 1,
    icon: 'sliders',
    path: 'assets/css/style-[hash].css',
    tag: 'cssCodeSplit: false',
    desc: '可选全站单文件合并（全局 CSS 自动隔离）',
  },
  {
    depth: 1,
    icon: 'terminal',
    path: 'assets/js/{pages,components,composables,utils}/*',
    tag: '可读 ESM',
    desc: '纯静态页 0 B；交互区保留缩进',
  },
  {
    depth: 1,
    icon: 'package',
    path: 'assets/js/vendor/<pkg>-[hash].js',
    tag: '压缩 + 哈希',
    desc: 'Rolldown 拆包与按需轻信号内核',
  },
]
</script>

<template>
  <div v-if="id === 'package-layers'" class="diag-canvas">
    <div class="diag-head">
      <span class="diag-kicker">三层包架构与依赖方向</span>
      <span class="diag-mono-note">上层封装下层 · 职责解耦</span>
    </div>

    <div class="diag-grid-2">
      <div class="diag-box diag-box--emerald">
        <div class="diag-box-head">
          <span class="diag-box-title">
            <LuIcon name="globe" :size="15" />
            <code>vite-plugin-vue-static</code>
          </span>
          <LuTag variant="primary" size="sm">站点构建首选</LuTag>
        </div>
        <p class="diag-desc">
          接入 Vite 8（Rolldown + Lightning CSS），提供目录路由、嵌套布局、热更新与 vendor 拆包。
        </p>
        <div class="diag-chips">
          <span class="diag-chip">src/pages/</span>
          <span class="diag-chip">layout.vue</span>
          <span class="diag-chip">HMR</span>
        </div>
      </div>

      <div class="diag-box diag-box--info">
        <div class="diag-box-head">
          <span class="diag-box-title">
            <LuIcon name="terminal" :size="15" />
            <code>@vue-static-template/node</code>
          </span>
          <LuTag variant="default" appearance="outline" size="sm">零 Vite 依赖</LuTag>
        </div>
        <p class="diag-desc">
          纯内存编译 <code class="doc-inline-code">.vue</code> 文件或源码，适配邮件 HTML、PDF
          报表与自定义 Node.js 流水线。
        </p>
        <div class="diag-chips">
          <span class="diag-chip">compileFile()</span>
          <span class="diag-chip">inlineCss</span>
          <span class="diag-chip">template 壳</span>
        </div>
      </div>
    </div>

    <div class="diag-arrow-row">
      <LuIcon name="arrow-up" :size="14" class="diag-arrow-down" />
      <span>共同调用纯编译内核</span>
      <LuIcon name="arrow-up" :size="14" class="diag-arrow-down" />
    </div>

    <div class="diag-box">
      <div class="diag-box-head">
        <span class="diag-box-title">
          <LuIcon name="layers" :size="15" />
          <code>@vue-static-template/core</code>
        </span>
        <LuTag size="sm">零 fs / 零 HTML 壳 · 含 ./browser 入口</LuTag>
      </div>
      <div class="diag-grid-3">
        <div class="diag-mini">
          <strong>SFC 静态编译</strong>
          <span>compileSfc() / compilePage()</span>
        </div>
        <div class="diag-mini">
          <strong>双端 Runtime 适配</strong>
          <span>nodeRuntime / browserRuntime</span>
        </div>
        <div class="diag-mini">
          <strong>惰性深层信号内核</strong>
          <span>./reactivity（gzip ~3.7 KB）</span>
        </div>
      </div>
    </div>
  </div>

  <div v-else-if="id === 'compile-pipeline'" class="diag-canvas">
    <div class="diag-head">
      <span class="diag-kicker">构建期静态编译管线</span>
      <span class="diag-accent-note">零 VDOM · 零水合注释</span>
    </div>

    <div class="diag-pipeline">
      <div class="diag-box">
        <div class="diag-box-title">
          <LuIcon name="code" :size="15" />
          <span>Vue 3 SFC 源码</span>
        </div>
        <div class="diag-stack">
          <span class="diag-chip">&lt;script setup lang="ts"&gt;</span>
          <span class="diag-chip">&lt;template&gt; 指令与插槽</span>
          <span class="diag-chip">&lt;style scoped&gt; 原生 CSS</span>
        </div>
      </div>

      <span class="diag-sep" aria-hidden="true">
        <LuIcon name="arrow-right" :size="16" />
      </span>

      <div class="diag-box diag-box--emerald">
        <div class="diag-box-title">
          <LuIcon name="zap" :size="15" />
          <span>构建期静态分析</span>
        </div>
        <ol class="diag-ol">
          <li>静态求值与分支剪枝</li>
          <li>追踪 ref 依赖生成精准更新</li>
          <li>仅在构建期解析，不执行浏览器脚本</li>
        </ol>
      </div>

      <span class="diag-sep" aria-hidden="true">
        <LuIcon name="arrow-right" :size="16" />
      </span>

      <div class="diag-box">
        <div class="diag-box-title">
          <LuIcon name="package" :size="15" />
          <span>原生静态产物</span>
        </div>
        <div class="diag-kv-list">
          <div class="diag-kv"><code>HTML</code><span>语义化、缩进可读</span></div>
          <div class="diag-kv"><code>CSS</code><span>Lightning CSS 压缩</span></div>
          <div class="diag-kv diag-kv--accent">
            <code>JS</code><span>纯展示 0 B / 局部 ESM</span>
          </div>
        </div>
      </div>
    </div>
  </div>

  <div v-else-if="id === 'layout-a-tree'" class="diag-canvas">
    <div class="diag-head">
      <span class="diag-kicker">dist/ · Layout A 产物分层视图</span>
      <span class="diag-mono-note">根目录仅放 HTML · 资源全入 assets/</span>
    </div>

    <div class="diag-tree">
      <div v-for="row in layoutTreeRows" class="diag-tree-row">
        <div class="diag-tree-path" :class="row.depth === 1 ? 'is-nested' : ''">
          <LuIcon :name="row.icon" :size="14" />
          <code>{{ row.path }}</code>
        </div>
        <div class="diag-tree-meta">
          <span class="diag-desc">{{ row.desc }}</span>
          <LuTag size="sm">{{ row.tag }}</LuTag>
        </div>
      </div>
    </div>
  </div>

  <div v-else-if="id === 'runtime-adapters'" class="diag-canvas">
    <div class="diag-head">
      <span class="diag-kicker">CompilerRuntime 双端适配层</span>
      <span class="diag-mono-note">AST · TS 擦除 · 统一排版</span>
    </div>

    <div class="diag-box diag-box--emerald diag-center">
      <code>@vue-static-template/core</code>
      <p class="diag-desc">
        统一调用 <code class="doc-inline-code">CompilerRuntime</code> 抽象接口（不直接绑定 node:*
        或原生二进制）
      </p>
    </div>

    <div class="diag-grid-3">
      <div class="diag-box">
        <div class="diag-box-title">
          <LuIcon name="terminal" :size="14" />
          <code>nodeRuntime（默认）</code>
        </div>
        <p class="diag-desc">
          基于原生 <code class="doc-inline-code">oxc-parser</code> 与
          <code class="doc-inline-code">oxc-transform</code>，面向构建机与 CLI 极致速度。
        </p>
      </div>
      <div class="diag-box">
        <div class="diag-box-title">
          <LuIcon name="globe" :size="14" />
          <code>browserRuntime（./browser）</code>
        </div>
        <p class="diag-desc">
          基于 <code class="doc-inline-code">babelParse</code> 与
          <code class="doc-inline-code">sucrase</code>，可在浏览器主线程或 Worker 直接编译。
        </p>
      </div>
      <div class="diag-box">
        <div class="diag-box-title">
          <LuIcon name="sliders" :size="14" />
          <span>自定义 Runtime</span>
        </div>
        <p class="diag-desc">
          实现 4 个适配方法，可平滑对接 Edge Runtime、自定义沙箱或单测桩环境。
        </p>
      </div>
    </div>
  </div>
</template>
