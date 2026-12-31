<script setup lang="ts">
import LuTag from '@vue-static-template/lulu/LuTag.vue'
</script>

<template>
  <div class="demo-row">
    <LuTag variant="success" size="sm" icon="zap">纯静态 · 0 B JS</LuTag>
    <LuTag variant="primary" size="sm" icon="layers">0.4.1 Composable</LuTag>
    <LuTag variant="warning" size="md" icon="alert-triangle">需注意边界</LuTag>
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
