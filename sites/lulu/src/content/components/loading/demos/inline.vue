<script setup lang="ts">
import LuLoading from '@vue-static-template/lulu/LuLoading.vue'
</script>

<template>
  <div class="demo-row">
    <LuLoading size="sm" label="校验规则..." />
    <LuLoading size="md" label="正在同步数据..." />
    <LuLoading size="lg" label="构建静态站点..." />
    <LuLoading size="md" :primary="false" label="中性色调" />
  </div>
</template>

<style scoped>
.demo-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;
}
</style>
