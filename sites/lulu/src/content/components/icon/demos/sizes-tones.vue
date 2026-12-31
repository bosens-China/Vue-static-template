<script setup lang="ts">
import LuIcon from '@vue-static-template/lulu/LuIcon.vue'
</script>

<template>
  <div class="demo-row">
    <LuIcon name="zap" size="sm" />
    <LuIcon name="zap" size="md" />
    <LuIcon name="zap" size="lg" />
    <span class="tone-success"><LuIcon name="check-circle" :size="26" :stroke-width="1.6" /></span>
    <span class="tone-warning"><LuIcon name="alert-triangle" :size="26" /></span>
    <span class="tone-danger"><LuIcon name="alert-circle" :size="26" /></span>
  </div>
</template>

<style scoped>
.demo-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}
.tone-success {
  color: var(--ui-green, #1cad70);
}
.tone-warning {
  color: var(--ui-orange, #f59b00);
}
.tone-danger {
  color: var(--ui-red, #eb4646);
}
</style>
