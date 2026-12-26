<script setup lang="ts">
import LuRange from '@vue-static-template/lulu/LuRange.vue'
</script>

<template>
  <div class="demo-stack demo-narrow">
    <LuRange label="静态化覆盖率阈值" :min="0" :max="100" :step="2" :value="64" unit="%" />
    <LuRange label="禁用滑块" :min="0" :max="100" :value="40" unit="%" :disabled="true" />
  </div>
</template>

<style scoped>
.demo-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.demo-narrow {
  max-width: 520px;
}
</style>
