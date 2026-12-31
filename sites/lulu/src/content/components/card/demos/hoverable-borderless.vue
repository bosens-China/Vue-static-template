<script setup lang="ts">
import LuCard from '@vue-static-template/lulu/LuCard.vue'
</script>

<template>
  <div class="demo-grid-2">
    <LuCard title="可交互卡片" subtitle="悬停呈现主色描边与柔和阴影" :hoverable="true" padding="sm">
      <p class="demo-copy">适合用作组件总览与特性入口。</p>
    </LuCard>
    <LuCard title="浅色底块" :bordered="false" padding="sm">
      <p class="demo-copy">无外框线，依靠柔和背景色与主画布区分层次。</p>
    </LuCard>
  </div>
</template>

<style scoped>
.demo-grid-2 {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 14px;
}
.demo-copy {
  margin: 0;
  font-size: 13.5px;
  color: var(--ui-dark, #4c5161);
}
</style>
