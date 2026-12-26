<script setup lang="ts">
import LuConfigProvider from '@vue-static-template/lulu/LuConfigProvider.vue'
import LuSpace from '@vue-static-template/lulu/LuSpace.vue'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
</script>

<template>
  <LuSpace direction="vertical" size="md">
    <LuConfigProvider :space="6" class="sp-scope-box">
      <div class="sp-scope-title">外层 LuConfigProvider 设 space=6px（紧凑）</div>
      <LuSpace>
        <LuButton size="sm" variant="primary">确认</LuButton>
        <LuButton size="sm">编辑</LuButton>
        <LuButton size="sm">取消</LuButton>
      </LuSpace>
    </LuConfigProvider>

    <LuConfigProvider :space="22" class="sp-scope-box">
      <div class="sp-scope-title">外层 LuConfigProvider 设 space=22px（疏朗）</div>
      <LuSpace>
        <LuButton size="sm" variant="primary">确认</LuButton>
        <LuButton size="sm">编辑</LuButton>
        <LuButton size="sm">取消</LuButton>
      </LuSpace>
    </LuConfigProvider>
  </LuSpace>
</template>

<style scoped>
.sp-scope-box {
  padding: 14px 16px;
  border: 1px solid var(--ui-border, #d0d0d5);
  border-radius: var(--ui-radius, 4px);
  background-color: var(--ui-white, #ffffff);
}

.sp-scope-title {
  margin-bottom: 10px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ui-gray, #767f90);
}
</style>
