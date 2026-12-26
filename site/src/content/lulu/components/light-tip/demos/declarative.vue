<script setup lang="ts">
import LuLightTip from '@vue-static-template/lulu/LuLightTip.vue'
</script>

<template>
  <div class="demo-row">
    <LuLightTip trigger-label="成功提示" message="静态产物校验通过" variant="success" />
    <LuLightTip trigger-label="错误提示" message="网络请求超时，请重试" variant="danger" />
    <LuLightTip trigger-label="普通提示" message="已切换到经典蓝主题" variant="default" />
    <LuLightTip trigger-label="加载提示" message="正在构建 Storybook..." variant="loading" />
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
