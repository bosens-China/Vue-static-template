<script setup lang="ts">
import LuTag from '@vue-static-template/lulu/LuTag.vue'
</script>

<template>
  <div class="demo-row">
    <LuTag>默认标签</LuTag>
    <LuTag variant="primary">主要特性</LuTag>
    <LuTag variant="success">编译通过</LuTag>
    <LuTag variant="warning">注意边界</LuTag>
    <LuTag variant="danger">阻塞问题</LuTag>
    <LuTag variant="primary" appearance="outline">描边样式</LuTag>
    <LuTag variant="success" appearance="solid">实心强调</LuTag>
  </div>
</template>

<style scoped>
.demo-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
</style>
