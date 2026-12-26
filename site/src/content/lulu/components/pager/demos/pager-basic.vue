<script setup lang="ts">
import LuPager from '@vue-static-template/lulu/LuPager.vue'
</script>

<template>
  <LuPager
    :prev="{ title: '快速开始', href: '#getting-started', description: '5 分钟完成安装与首屏验证' }"
    :next="{
      title: '双主题设计令牌',
      href: '#theming',
      description: '了解 Global / Semantic / Component 三层体系',
    }"
  />
</template>
