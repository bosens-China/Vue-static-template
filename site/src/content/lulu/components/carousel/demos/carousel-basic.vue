<script setup lang="ts">
import LuCarousel from '@vue-static-template/lulu/LuCarousel.vue'

const slides = [
  {
    badge: '01 · 架构',
    meta: 'Zero VDOM',
    title: '静态组件编译期直出 0 B JavaScript',
    description: '用熟悉的 Vue 3.5 SFC 书写模板与样式，未引入响应式状态的组件自动擦除运行时脚本。',
  },
  {
    badge: '02 · 主题',
    meta: 'Dual Theme',
    title: '三层原生 CSS 令牌体系',
    description: '亮色与现代中性灰暗黑模式开箱即用，品牌换肤只需覆写单个主色变量。',
  },
  {
    badge: '03 · 交互',
    meta: 'Native Web',
    title: '优先拥抱浏览器原生交互能力',
    description: '弹窗与气泡直进 Top Layer，轮播直用 CSS scroll-snap，大幅降低维护与包体成本。',
  },
]
</script>

<template>
  <LuCarousel :slides="slides" :loop="true" />
</template>
