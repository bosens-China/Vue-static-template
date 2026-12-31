<script setup lang="ts">
import LuDrop from '@vue-static-template/lulu/LuDrop.vue'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import { useLightTip } from '@vue-static-template/lulu/composables/useLightTip'

const tip = useLightTip()

const items = [
  { value: 'copy', label: '复制按需导入路径', hint: 'ESM' },
  { value: 'tokens', label: '导出 CSS 变量', hint: 'CSS' },
  { value: 'storybook', label: '查看 Storybook 用例', hint: 'SB 11' },
  { value: 'archive', label: '归档旧版本', disabled: true },
]

function onSelect(value: string) {
  tip.show('已选择操作项：' + value)
}
</script>

<template>
  <div class="demo-row">
    <LuDrop trigger-label="组件操作" :items="items" align="left" @select="onSelect" />
    <LuDrop
      trigger-label="紧凑菜单 (sm)"
      :items="items"
      size="sm"
      align="right"
      @select="onSelect"
    />
    <LuDrop :items="items" align="left" @select="onSelect">
      <template #trigger>
        <LuButton
          variant="ghost"
          size="sm"
          icon="settings"
          :icon-only="true"
          aria-label="自定义触发器菜单"
        />
      </template>
    </LuDrop>
  </div>
</template>

<style scoped>
.demo-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}
</style>
