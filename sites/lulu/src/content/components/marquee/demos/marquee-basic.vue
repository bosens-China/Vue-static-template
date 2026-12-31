<script setup lang="ts">
import LuMarquee from '@vue-static-template/lulu/LuMarquee.vue'

const rowTop = [
  { label: 'Vue 3.5 SFC', subtitle: '解构默认值语法', badge: 'Core', icon: 'code' as const },
  { label: '0 B JS 剪枝', subtitle: '静态组件零脚本', badge: 'SSG', icon: 'zap' as const },
  { label: 'Vite 8', subtitle: 'Rolldown 极速出包', badge: 'Build', icon: 'package' as const },
  {
    label: '原生 CSS 令牌',
    subtitle: '亮暗双主题无缝切换',
    badge: 'Token',
    icon: 'palette' as const,
  },
  {
    label: 'Top Layer',
    subtitle: 'dialog / popover 原生层',
    badge: 'Web',
    icon: 'layers' as const,
  },
  { label: 'WCAG AA', subtitle: '暗黑高对比度校色', badge: 'A11y', icon: 'shield-check' as const },
]

const rowBottom = [
  { label: '博客站点', icon: 'book-open' as const },
  { label: '技术文档', icon: 'file-text' as const },
  { label: '产品官网', icon: 'globe' as const },
  { label: '更新日志', icon: 'clock' as const },
  { label: '设计系统', icon: 'layout-grid' as const },
  { label: '落地页', icon: 'star' as const },
]
</script>

<template>
  <div class="demo-mq-stack">
    <LuMarquee :items="rowTop" :speed="30" />
    <LuMarquee :items="rowBottom" :speed="24" direction="right" />
  </div>
</template>

<style scoped>
.demo-mq-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
</style>
