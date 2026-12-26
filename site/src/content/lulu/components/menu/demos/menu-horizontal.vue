<script setup lang="ts">
import LuMenu from '@vue-static-template/lulu/LuMenu.vue'

const items = [
  { label: '首页', href: '#home', icon: 'layout-grid' as const },
  { label: '指南', href: '#guide', icon: 'book-open' as const },
  { label: '组件', href: '#components', icon: 'layers' as const, badge: '50+' },
  { label: '源码', href: 'https://github.com/bosens-China/Vue-static-template', external: true },
]
</script>

<template>
  <div class="demo-bar">
    <LuMenu mode="horizontal" :items="items" active-href="#components" aria-label="顶部导航示例" />
  </div>
</template>

<style scoped>
.demo-bar {
  padding: 4px 8px;
  border: 1px solid var(--ui-light-border, #ededef);
  border-radius: var(--ui-radius, 4px);
  background-color: var(--ui-white, #ffffff);
}
</style>
