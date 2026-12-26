<script setup lang="ts">
import LuSteps from '@vue-static-template/lulu/LuSteps.vue'

const guideSteps = [
  {
    title: '安装 vite-plugin-vue-static 与组件库',
    description: '通过 pnpm add 安装核心编译插件与 @vue-static-template/lulu。',
    badge: '已完成',
  },
  {
    title: '在根 layout.vue 导入设计令牌',
    description: '副作用导入 @vue-static-template/lulu/tokens.css，自动合并至公共 CSS 产物。',
    badge: '进行中',
  },
  {
    title: '校验产物与构建检查',
    description: '若纯静态页面意外引入响应式 API，编译器会给出提示以便及时剪枝。',
    status: 'error' as const,
    badge: '需处理',
  },
  {
    title: '部署静态 dist/ 目录',
    description: '零服务端运行时，可直接托管至 GitHub Pages、Cloudflare Pages 或任意 CDN。',
    icon: 'globe' as const,
  },
]
</script>

<template>
  <LuSteps :items="guideSteps" :current="1" />
</template>
