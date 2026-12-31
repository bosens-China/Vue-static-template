<script setup lang="ts">
import LuTimeline from '@vue-static-template/lulu/LuTimeline.vue'

const issues = [
  {
    time: '2026-12',
    badge: '第 14 期',
    title: '极简排印：面向内容出版站点的无胶囊样式变体',
    description: '去除圆点外光晕与角标胶囊底色，让文字层级回归阅读本身。',
    variant: 'primary' as const,
  },
  {
    time: '2026-11',
    badge: '特辑',
    title: '从零搭建 0 B JS 静态长文阅读系统',
    description: '原生 CSS 令牌、语义化标签与双主题自动适配实践。',
    variant: 'success' as const,
  },
  {
    time: '2026-10',
    badge: '勘误',
    title: '暗黑模式正文字色与表格对比度微调记录',
    variant: 'warning' as const,
  },
]
</script>

<template>
  <LuTimeline :items="issues" appearance="plain" />
</template>
