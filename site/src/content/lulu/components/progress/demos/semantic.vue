<script setup lang="ts">
import LuProgress from '@vue-static-template/lulu/LuProgress.vue'
</script>

<template>
  <div class="demo-stack">
    <LuProgress label="静态 HTML 展开" :value="100" variant="success" />
    <LuProgress label="按需 CSS 打包" :value="74" variant="primary" />
    <LuProgress label="配额预警阈值" :value="86" variant="warning" />
    <LuProgress label="异常拦截比例" :value="28" variant="danger" />
  </div>
</template>

<style scoped>
.demo-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
</style>
