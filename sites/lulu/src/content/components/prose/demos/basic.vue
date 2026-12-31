<script setup lang="ts">
import LuProse from '@vue-static-template/lulu/LuProse.vue'
</script>

<template>
  <LuProse max-width="720px">
    <h2>Markdown 排版概览</h2>
    <p>
      <code>LuProse</code> 内置零依赖排版样式，支持 <mark>高亮标记</mark>、
      <del>删除线</del>、快捷键 <kbd>⌘</kbd>+<kbd>K</kbd> 以及上下标 H<sub>2</sub>O /
      x<sup>2</sup>。
    </p>
    <blockquote>
      <p>
        默认纯静态渲染，保持 0 B JS；按需开启 <code>copyable</code> 与
        <code>zoomable</code> 后才注入轻量增强脚本。
      </p>
    </blockquote>
    <div class="lu-callout" data-callout="tip">
      <div class="lu-callout-title">提示（GFM Callout）</div>
      <p>所有颜色令牌均兼容亮暗双主题，自动随 <code>data-lu-theme</code> 切换。</p>
    </div>
    <ul>
      <li>
        支持嵌套列表
        <ul>
          <li>无序、有序与 GFM 任务列表</li>
        </ul>
      </li>
    </ul>
    <ul class="contains-task-list">
      <li><input type="checkbox" checked disabled /><span>完成三层 CSS Token 适配</span></li>
      <li><input type="checkbox" disabled /><span>上线原生灯箱预览</span></li>
    </ul>
    <div class="lu-table-wrap">
      <table class="lu-table">
        <thead>
          <tr>
            <th>特性</th>
            <th>模式</th>
            <th>体积</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>基础排版</td>
            <td>纯 CSS</td>
            <td>0 B JS</td>
          </tr>
          <tr>
            <td>代码复制 / 灯箱</td>
            <td>事件委托</td>
            <td>按需加载</td>
          </tr>
        </tbody>
      </table>
    </div>
    <details>
      <summary>展开查看更多排版元素</summary>
      <p>
        原生 <code>&lt;details&gt;</code> 与 <code>&lt;summary&gt;</code> 开箱即用，无需额外脚本。
      </p>
    </details>
  </LuProse>
</template>
