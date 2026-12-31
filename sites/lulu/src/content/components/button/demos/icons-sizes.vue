<script setup lang="ts">
import LuButton from '@vue-static-template/lulu/LuButton.vue'
</script>

<template>
  <div class="demo-row">
    <LuButton variant="primary" size="sm" icon="plus">新建页面</LuButton>
    <LuButton variant="default" size="md" icon="download">导出配置</LuButton>
    <LuButton variant="primary" size="lg" icon="zap">立即构建</LuButton>
    <LuButton variant="ghost" icon="palette" :icon-only="true" aria-label="主题设置" />
    <LuButton
      variant="default"
      icon="settings"
      :icon-only="true"
      :circle="true"
      aria-label="系统设置"
    />
  </div>
</template>

<style scoped>
.demo-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}
</style>
