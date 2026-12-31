<script setup lang="ts">
import LuButton from '@vue-static-template/lulu/LuButton.vue'
</script>

<template>
  <div class="demo-stack">
    <div class="demo-row">
      <LuButton variant="primary" :loading="true">正在编译...</LuButton>
      <LuButton :disabled="true">已禁用</LuButton>
      <LuButton variant="default" href="./index.html" icon="external-link">返回组件总览</LuButton>
    </div>
    <LuButton variant="primary" :block="true">通栏确认按钮</LuButton>
  </div>
</template>

<style scoped>
.demo-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.demo-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}
</style>
