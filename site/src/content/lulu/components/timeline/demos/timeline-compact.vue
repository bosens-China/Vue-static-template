<script setup lang="ts">
import LuTimeline from '@vue-static-template/lulu/LuTimeline.vue'

const archive = [
  {
    time: '2026-12-18',
    title: '零 VDOM 静态站点组件库的设计取舍',
    href: '#post-1',
    variant: 'primary' as const,
  },
  { time: '2026-11-29', title: '如何用 CSS scroll-snap 打造轻量化轮播', href: '#post-2' },
  { time: '2026-11-04', title: '现代暗黑中性灰配色与 WCAG AA 对比度实践', href: '#post-3' },
  { time: '2026-10-12', title: '从 Markdown Frontmatter 到全站静态检索', href: '#post-4' },
]
</script>

<template>
  <LuTimeline :items="archive" :compact="true" />
</template>
