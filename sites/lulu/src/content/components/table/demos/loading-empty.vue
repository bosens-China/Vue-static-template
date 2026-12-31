<script setup lang="ts">
import LuTable from '@vue-static-template/lulu/LuTable.vue'
import type { LuTableColumn } from '@vue-static-template/lulu/utils/table'

const columns: readonly LuTableColumn[] = [
  { key: 'name', label: '组件名', mono: true },
  { key: 'title', label: '中文名' },
  { key: 'category', label: '分类' },
  { key: 'runtime', label: '客户端 JS', align: 'right', mono: true },
]

const sampleRows: readonly Record<string, string | number>[] = [
  { name: 'LuButton', title: '按钮', category: '基础', runtime: '0 B' },
  { name: 'LuIcon', title: '图标', category: '基础', runtime: '0 B' },
  { name: 'LuKbd', title: '快捷键徽标', category: '基础', runtime: '0 B' },
]
</script>

<template>
  <div class="demo-stack">
    <LuTable
      :columns="columns"
      :rows="sampleRows"
      :loading="true"
      loading-text="正在拉取最新构建数据..."
    />
    <LuTable :columns="columns" :rows="[]" empty-text="当前筛选条件下暂无组件记录" />
  </div>
</template>

<style scoped>
.demo-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
</style>
