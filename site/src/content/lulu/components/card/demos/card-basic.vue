<script setup lang="ts">
import LuCard from '@vue-static-template/lulu/LuCard.vue'
import LuTag from '@vue-static-template/lulu/LuTag.vue'
</script>

<template>
  <LuCard title="按需构建策略" subtitle="未引用的组件不会进入最终产物">
    <template #extra>
      <LuTag variant="success" size="sm">0 B Vue 运行时</LuTag>
    </template>
    <p class="demo-copy">每个组件独立导出 SFC 路径，编译期仅收集实际导入的模块与样式。</p>
    <template #footer>构建引擎：vite-plugin-vue-static 0.11.0</template>
  </LuCard>
</template>

<style scoped>
.demo-copy {
  margin: 0;
  font-size: 13.5px;
  color: var(--ui-dark, #4c5161);
}
</style>
