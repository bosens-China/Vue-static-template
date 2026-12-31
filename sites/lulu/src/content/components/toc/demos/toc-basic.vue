<script setup lang="ts">
import LuToc from '@vue-static-template/lulu/LuToc.vue'

const items = [
  { id: 'overview', title: '概览', level: 2 as const },
  { id: 'quick-start', title: '快速上手', level: 2 as const },
  { id: 'install', title: '安装依赖', level: 3 as const },
  { id: 'configure', title: '基础配置', level: 3 as const },
  { id: 'theming', title: '双主题令牌', level: 2 as const },
  { id: 'faq', title: '常见问题', level: 2 as const },
]
</script>

<template>
  <div class="demo-toc-wrap">
    <LuToc :items="items" title="本页目录" :sticky="false" :sync-hash="false" />
    <div class="demo-toc-hint">
      窄屏（&lt;= 1024px）自动切换为原生
      <code>&lt;details&gt;</code> 折叠面板，桌面端支持滚动高亮与长目录自动滚入可视区。
    </div>
  </div>
</template>

<style scoped>
.demo-toc-wrap {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
  align-items: flex-start;
}

.demo-toc-hint {
  flex: 1 1 240px;
  padding: 14px 16px;
  border: 1px dashed var(--ui-border, #d0d0d5);
  border-radius: var(--ui-radius, 4px);
  background-color: var(--ui-light, #f7f9fa);
  font-size: 13px;
  line-height: 1.65;
  color: var(--ui-dark, #4c5161);
}
</style>
