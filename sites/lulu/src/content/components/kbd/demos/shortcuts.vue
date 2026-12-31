<script setup lang="ts">
import LuKbd from '@vue-static-template/lulu/LuKbd.vue'
</script>

<template>
  <div class="demo-row">
    <span class="kbd-combo"
      ><LuKbd>⌘</LuKbd><LuKbd>K</LuKbd><span class="kbd-note">打开全局搜索</span></span
    >
    <span class="kbd-combo"
      ><LuKbd size="md">↑</LuKbd><LuKbd size="md">↓</LuKbd
      ><span class="kbd-note">切换条目</span></span
    >
    <span class="kbd-combo"
      ><LuKbd size="md">Enter</LuKbd><span class="kbd-note">确认跳转</span></span
    >
    <span class="kbd-combo"
      ><LuKbd size="md">Esc</LuKbd><span class="kbd-note">关闭浮层</span></span
    >
  </div>
</template>

<style scoped>
.demo-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}
.kbd-combo {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.kbd-note {
  font-size: 13px;
  color: var(--ui-gray, #767f90);
  margin-right: 10px;
}
</style>
