<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import LuSegmented from '@vue-static-template/lulu/LuSegmented.vue'
import LuSpace from '@vue-static-template/lulu/LuSpace.vue'

const period = ref('week')
const viewMode = ref('grid')

const periodOptions = [
  { value: 'day', label: '日' },
  { value: 'week', label: '周' },
  { value: 'month', label: '月' },
  { value: 'quarter', label: '季度', disabled: true },
]

const viewOptions = [
  { value: 'grid', label: '网格视图', icon: 'layout-grid' as const },
  { value: 'list', label: '列表视图', icon: 'list' as const },
  { value: 'code', label: '源码模式', icon: 'code' as const },
]

function cyclePeriod() {
  period.value = period.value === 'day' ? 'week' : period.value === 'week' ? 'month' : 'day'
}

function onViewChange(val: string) {
  viewMode.value = val
}
</script>

<template>
  <LuSpace direction="vertical" size="md">
    <LuSpace size="md" align="center">
      <LuSegmented :options="periodOptions" v-model="period" />
      <LuButton size="sm" @click="cyclePeriod">父级切换周期</LuButton>
      <span class="demo-seg-status">当前周期：<strong>{{ period }}</strong></span>
    </LuSpace>

    <LuSpace size="md" align="center">
      <LuSegmented :options="viewOptions" default-value="grid" size="sm" @change="onViewChange" />
      <span class="demo-seg-status">视图：<strong>{{ viewMode }}</strong></span>
    </LuSpace>

    <div class="demo-seg-block">
      <LuSegmented
        :options="[
          { value: 'light', label: '浅色', icon: 'sun' },
          { value: 'dark', label: '暗黑', icon: 'moon' },
          { value: 'auto', label: '跟随系统', icon: 'sliders' },
        ]"
        default-value="dark"
        :block="true"
      />
    </div>
  </LuSpace>
</template>

<style scoped>
.demo-seg-status {
  font-size: 13px;
  color: var(--ui-gray, #767f90);
}

.demo-seg-status strong {
  font-family: var(--ui-font-mono, monospace);
  color: var(--ui-blue, #2a80eb);
}

.demo-seg-block {
  max-width: 420px;
}
</style>
