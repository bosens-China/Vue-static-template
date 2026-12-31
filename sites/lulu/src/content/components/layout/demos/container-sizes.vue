<script setup lang="ts">
import LuContainer from '@vue-static-template/lulu/LuContainer.vue'
</script>

<template>
  <div class="demo-stack">
    <LuContainer size="sm">
      <div class="demo-box">size="sm" · 680px（长文阅读）</div>
    </LuContainer>
    <LuContainer size="md">
      <div class="demo-box">size="md" · 960px（文档/表单）</div>
    </LuContainer>
    <LuContainer size="lg">
      <div class="demo-box">size="lg" · 1200px（默认版心）</div>
    </LuContainer>
    <LuContainer size="full">
      <div class="demo-box">size="full" · 100%（全宽铺满）</div>
    </LuContainer>
  </div>
</template>

<style scoped>
.demo-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.demo-box {
  padding: 10px 14px;
  border: 1px dashed var(--ui-border, #d0d0d5);
  border-radius: var(--ui-radius, 4px);
  background-color: var(--ui-light, #f7f9fa);
  font-size: 13px;
  text-align: center;
  color: var(--ui-dark, #4c5161);
}
</style>
