<script setup lang="ts">
import LuFormItem from '@vue-static-template/lulu/LuFormItem.vue'
import LuSelect from '@vue-static-template/lulu/LuSelect.vue'

const envOptions = [
  { value: 'prod', label: '生产环境 (Production)' },
  { value: 'staging', label: '预发环境 (Staging)' },
  { value: 'preview', label: '预览分支 (Preview)' },
  { value: 'legacy', label: '已归档节点（禁用）', disabled: true },
]
</script>

<template>
  <div class="demo-stack demo-narrow">
    <div class="demo-filter-bar">
      <LuSelect
        size="sm"
        name="demoFilterEnv"
        aria-label="环境筛选"
        :options="envOptions"
        value="prod"
      />
      <LuSelect
        size="sm"
        name="demoFilterSize"
        aria-label="定宽筛选"
        :options="envOptions"
        value="staging"
        width="180px"
      />
    </div>
    <LuFormItem label="紧凑尺寸 (sm)">
      <LuSelect size="sm" name="demoEnvSm" :options="envOptions" value="preview" :block="true" />
    </LuFormItem>
    <LuFormItem label="目标部署环境 (md)" hint="默认仅构建变更页面">
      <LuSelect name="demoEnv" :options="envOptions" value="prod" :block="true" />
    </LuFormItem>
    <LuFormItem label="大号尺寸 (lg)">
      <LuSelect size="lg" name="demoEnvLg" :options="envOptions" value="staging" :block="true" />
    </LuFormItem>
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
.demo-filter-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
</style>
