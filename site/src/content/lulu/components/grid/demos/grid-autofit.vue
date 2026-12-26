<script setup lang="ts">
import LuGrid from '@vue-static-template/lulu/LuGrid.vue'
</script>

<template>
  <LuGrid min-width="200px" gap="sm">
    <div class="demo-cell">自动列 A</div>
    <div class="demo-cell">自动列 B</div>
    <div class="demo-cell">自动列 C</div>
    <div class="demo-cell">自动列 D</div>
  </LuGrid>
</template>

<style scoped>
.demo-cell {
  padding: 16px 12px;
  border: 1px solid var(--ui-border, #d0d0d5);
  border-radius: var(--ui-radius, 4px);
  background-color: var(--ui-light, #f7f9fa);
  font-size: 13px;
  text-align: center;
  color: var(--ui-heading, #1e2433);
}
</style>
