<script setup lang="ts">
import LuProgress from '@vue-static-template/lulu/LuProgress.vue'
</script>

<template>
  <div class="demo-stack">
    <LuProgress label="Storybook 覆盖率（39 / 39）" :value="39" :max="39" variant="success" />
    <LuProgress :value="55" :show-value="false" variant="primary" />
  </div>
</template>

<style scoped>
.demo-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
</style>
