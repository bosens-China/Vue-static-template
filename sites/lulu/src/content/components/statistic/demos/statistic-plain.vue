<script setup lang="ts">
import LuStatistic from '@vue-static-template/lulu/LuStatistic.vue'
</script>

<template>
  <div class="demo-stat-plain-stack">
    <div class="demo-stat-editorial">
      <LuStatistic
        label="季刊总字数"
        value="184,200"
        trend="up"
        trend-text="+18.4%"
        description="较上季"
        appearance="plain"
      />
      <LuStatistic
        label="独立读者"
        value="42.6"
        suffix="K"
        trend="up"
        trend-text="+6.2%"
        variant="primary"
        appearance="plain"
      />
      <LuStatistic
        label="平均完读率"
        value="78.5"
        suffix="%"
        trend="neutral"
        trend-text="持平"
        appearance="plain"
      />
    </div>

    <div class="demo-stat-mixed">
      <LuStatistic
        label="卡片边框 + 纯文字趋势"
        value="12.8"
        suffix="ms"
        trend="down"
        trend-text="-24%"
        description="通过 trend-appearance 单独覆写"
        variant="success"
        trend-appearance="plain"
      />
    </div>
  </div>
</template>

<style scoped>
.demo-stat-plain-stack {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.demo-stat-editorial {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 20px;
  padding: 16px 0;
  border-top: 1px solid var(--ui-light-border, #ededef);
  border-bottom: 1px solid var(--ui-light-border, #ededef);
}

.demo-stat-mixed {
  max-width: 320px;
}
</style>
