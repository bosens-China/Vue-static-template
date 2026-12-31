<script setup lang="ts">
import LuIcon from '@vue-static-template/lulu/LuIcon.vue'
import type { LuIconDefinition } from '@vue-static-template/lulu/types'

const RocketIcon: LuIconDefinition = {
  viewBox: '0 0 24 24',
  paths: [
    'M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09Z',
    'm12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2Z',
    'M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0',
    'M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5',
  ],
}

const sparkPaths = ['M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z']
</script>

<template>
  <div class="icon-custom-row">
    <div class="icon-custom-item">
      <LuIcon :icon="RocketIcon" :size="22" label="火箭发布" />
      <span>LuIconDefinition 按需定义</span>
    </div>
    <div class="icon-custom-item">
      <LuIcon :paths="sparkPaths" :size="22" label="星火" />
      <span>paths 直接传入</span>
    </div>
    <div class="icon-custom-item">
      <LuIcon :size="22" view-box="0 0 24 24" label="插槽自定义图形">
        <rect x="3" y="3" width="18" height="18" rx="4" />
        <path d="M9 9h6v6H9z" />
      </LuIcon>
      <span>默认插槽任意 SVG</span>
    </div>
  </div>
</template>

<style scoped>
.icon-custom-row {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
}

.icon-custom-item {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border: 1px solid var(--ui-border, #d0d0d5);
  border-radius: var(--ui-radius, 4px);
  background-color: var(--ui-white, #ffffff);
  font-size: 13px;
  color: var(--ui-heading, #1e2433);
}
</style>
