<script setup lang="ts">
import LuStatistic from '@vue-static-template/lulu/LuStatistic.vue'
</script>

<template>
  <div class="demo-stat-grid">
    <LuStatistic
      label="静态页面 JS 体积"
      value="0"
      suffix="B"
      trend="down"
      trend-text="-100%"
      description="相比传统 SPA"
      variant="success"
    />
    <LuStatistic
      label="零 VDOM 组件数"
      value="54"
      trend="up"
      trend-text="+15"
      description="本轮新增"
      variant="primary"
    >
      <template #footer>涵盖布局、导航、内容与营销场景</template>
    </LuStatistic>
    <LuStatistic
      label="平均构建耗时"
      value="1.4"
      suffix="s"
      trend="neutral"
      trend-text="持平"
      description="50+ 静态路由"
    />
  </div>
</template>

<style scoped>
.demo-stat-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 14px;
}
</style>
