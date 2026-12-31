<script setup lang="ts">
import LuCompare from '@vue-static-template/lulu/LuCompare.vue'

const left = {
  title: '适合使用 LuLu Static',
  badge: '推荐',
  tone: 'positive' as const,
  items: [
    '文档站、博客、产品官网与营销落地页',
    '要求首屏 0 B JS 或极低运行时开销的静态页面',
    '期望用熟悉的 Vue 3.5 SFC 语法享受零 VDOM 编译',
  ],
}

const right = {
  title: '不适合的场景',
  badge: '谨慎评估',
  tone: 'negative' as const,
  items: [
    '需要完整客户端路由与全局状态树的重度后台系统',
    '深度依赖 Vue Teleport / Transition / 第三方运行库',
    '需要在客户端动态渲染任意服务端下发的 JSX 模板',
  ],
}
</script>

<template>
  <LuCompare :left="left" :right="right" />
</template>
