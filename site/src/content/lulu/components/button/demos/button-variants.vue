<script setup lang="ts">
import LuButton from '@vue-static-template/lulu/LuButton.vue'
</script>

<template>
  <div class="demo-row">
    <LuButton>默认按钮</LuButton>
    <LuButton variant="primary">主要操作</LuButton>
    <LuButton variant="success">通过发布</LuButton>
    <LuButton variant="warning">风险提示</LuButton>
    <LuButton variant="danger">删除记录</LuButton>
    <LuButton variant="ghost">幽灵按钮</LuButton>
    <LuButton variant="text">文字链接</LuButton>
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
