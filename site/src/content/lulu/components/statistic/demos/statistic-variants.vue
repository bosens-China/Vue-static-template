<script setup lang="ts">
import LuStatistic from '@vue-static-template/lulu/LuStatistic.vue'
</script>

<template>
  <div class="demo-stat-grid">
    <LuStatistic
      label="年度节省成本"
      prefix="¥"
      value="42,800"
      align="center"
      :bordered="false"
      variant="primary"
      description="纯静态 CDN 托管"
    />
    <LuStatistic
      label="待修复告警"
      value="2"
      align="center"
      :bordered="false"
      variant="warning"
      trend="down"
      trend-text="-3"
    />
    <LuStatistic
      label="构建失败次数"
      value="0"
      align="center"
      :bordered="false"
      variant="danger"
      description="最近 30 天"
    />
  </div>
</template>

<style scoped>
.demo-stat-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  gap: 14px;
}
</style>
