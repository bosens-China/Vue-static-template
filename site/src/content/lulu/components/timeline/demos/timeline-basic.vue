<script setup lang="ts">
import LuTimeline from '@vue-static-template/lulu/LuTimeline.vue'

const releases = [
  {
    time: '2026-12',
    badge: 'Latest',
    title: '新增全站内容与展示组件套件',
    description: '补齐排版、对比卡、步骤条、时间线、指标卡、轮播、跑马灯与返回顶部组件。',
    variant: 'primary' as const,
    href: '#demo-timeline-basic',
  },
  {
    time: '2026-11',
    badge: 'Stable',
    title: '升级至 vite-plugin-vue-static 0.11.0',
    description: '支持共享 CSS 自动去重、可读产物命名与更严格的 0 B JS 剪枝检查。',
    variant: 'success' as const,
  },
  {
    time: '2026-10',
    badge: 'Notice',
    title: '切换为纯原生 CSS 三层令牌架构',
    description: '移除外部原子化依赖，统一使用 --ui-* 与 --lu-* 变量支撑亮暗双主题。',
    variant: 'warning' as const,
  },
  {
    time: '2026-09',
    badge: 'Breaking',
    title: '移除旧版选项式 API 与 withDefaults 示例',
    description: '全部组件统一迁移至 Vue 3.5 SFC 解构默认值语法。',
    variant: 'danger' as const,
  },
]
</script>

<template>
  <LuTimeline :items="releases" />
</template>
