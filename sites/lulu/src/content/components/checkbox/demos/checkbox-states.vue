<script setup lang="ts">
import LuCheckbox from '@vue-static-template/lulu/LuCheckbox.vue'
import LuDivider from '@vue-static-template/lulu/LuDivider.vue'

const capabilityOptions = [
  { value: 'ssr', label: '零 VDOM 静态直出' },
  { value: 'dark', label: '现代中性黑暗色主题' },
  { value: 'a11y', label: '原生无障碍键盘导航' },
  { value: 'legacy', label: '兼容 IE11（已废弃）', disabled: true },
]
</script>

<template>
  <div class="demo-stack">
    <LuCheckbox name="c1" label="默认未选中" />
    <LuCheckbox name="c2" label="默认已选中" :checked="true" />
    <LuCheckbox name="c3" label="半选状态（部分全选）" :indeterminate="true" />
    <LuCheckbox name="c4" label="禁用已选" :checked="true" :disabled="true" />
    <LuDivider label="三档尺寸（sm / md / lg）" align="left" spacing="sm" />
    <div class="demo-row">
      <LuCheckbox name="cs1" size="sm" label="紧凑 (sm)" :checked="true" />
      <LuCheckbox name="cs2" size="md" label="默认 (md)" :checked="true" />
      <LuCheckbox name="cs3" size="lg" label="大号 (lg)" :checked="true" />
    </div>
    <LuDivider label="options 快捷复选组（0 B JS）" align="left" spacing="sm" />
    <LuCheckbox name="caps" :options="capabilityOptions" :default-values="['ssr', 'dark']" />
  </div>
</template>

<style scoped>
.demo-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.demo-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 16px;
}
</style>
