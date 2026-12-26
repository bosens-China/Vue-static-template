<script setup lang="ts">
import LuCommand, { type LuCommandItem } from '@vue-static-template/lulu/LuCommand.vue'

const items: LuCommandItem[] = [
  {
    id: 'lu-button',
    title: 'LuButton · 按钮',
    subtitle: '0 B JS 语义按钮与图标按钮',
    group: '基础',
    href: './lu-button.html',
    keywords: 'button 按钮',
  },
  {
    id: 'lu-drawer',
    title: 'LuDrawer · 抽屉',
    subtitle: '原生 dialog Top Layer 侧滑抽屉',
    group: '浮层',
    href: './lu-drawer.html',
    keywords: 'drawer 抽屉',
  },
  {
    id: 'lu-table',
    title: 'LuTable · 数据表格',
    subtitle: '融合分页与加载遮罩的数据表格',
    group: '数据',
    href: './lu-table.html',
    keywords: 'table 表格',
  },
  {
    id: 'lu-code-block',
    title: 'LuCodeBlock · 高亮代码块',
    subtitle: 'Shiki 双主题语法高亮与一键复制',
    group: '数据',
    href: './lu-code-block.html',
    keywords: 'code shiki 代码 高亮',
  },
]
</script>

<template>
  <div class="demo-row">
    <LuCommand
      :items="items"
      trigger-label="点击体验命令搜索面板..."
      placeholder="输入 button / 抽屉 / 表格 / shiki..."
      shortcut-key=""
    />
  </div>
</template>

<style scoped>
.demo-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}
</style>
