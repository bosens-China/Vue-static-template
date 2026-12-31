<script setup lang="ts">
import LuConfigProvider from '@vue-static-template/lulu/LuConfigProvider.vue'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import LuInput from '@vue-static-template/lulu/LuInput.vue'
</script>

<template>
  <div class="cfg-density-stack">
    <LuConfigProvider size="sm" :radius="2" class="cfg-box">
      <div class="cfg-label">紧凑密度（size="sm" · 32px 控件高度 · 2px 锐利圆角）</div>
      <div class="cfg-inline">
        <LuInput placeholder="高密度数据台过滤..." />
        <LuButton variant="primary">检索</LuButton>
        <LuButton>重置</LuButton>
      </div>
    </LuConfigProvider>

    <LuConfigProvider size="lg" :radius="10" class="cfg-box">
      <div class="cfg-label">宽松密度（size="lg" · 46px 控件高度 · 10px 柔和圆角）</div>
      <div class="cfg-inline">
        <LuInput placeholder="营销表单与触屏友好高度..." />
        <LuButton variant="primary">提交</LuButton>
        <LuButton size="sm">子组件单独设 sm</LuButton>
      </div>
    </LuConfigProvider>
  </div>
</template>

<style scoped>
.cfg-density-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.cfg-box {
  padding: 16px;
  border: 1px solid var(--ui-border, #d0d0d5);
  border-radius: 8px;
  background-color: var(--ui-white, #ffffff);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.cfg-label {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ui-gray, #767f90);
}

.cfg-inline {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
</style>
