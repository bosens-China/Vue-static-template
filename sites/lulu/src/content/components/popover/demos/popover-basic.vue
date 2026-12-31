<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuPopover from '@vue-static-template/lulu/LuPopover.vue'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import LuSpace from '@vue-static-template/lulu/LuSpace.vue'
import LuTag from '@vue-static-template/lulu/LuTag.vue'

const statusText = ref('等待交互')

function onConfirmArchive() {
  statusText.value = '已执行确认操作'
}

function onCancelArchive() {
  statusText.value = '已取消操作'
}
</script>

<template>
  <LuSpace size="md" align="center">
    <LuPopover
      title="构建产物概览"
      description="原生 HTML popover='auto' 自动进入浏览器 Top Layer，不会被父级 overflow: hidden 裁切。"
      trigger-label="富内容气泡"
      placement="bottom"
    >
      <LuSpace size="xs" align="center">
        <LuTag variant="primary" size="sm">Top Layer</LuTag>
        <LuTag variant="success" size="sm">原生 Esc 退出</LuTag>
      </LuSpace>
    </LuPopover>

    <LuPopover
      title="确认移除该环境变量？"
      description="移除后下一次构建将不再注入该密钥，此操作不可撤销。"
      placement="top"
      :confirm="true"
      confirm-text="确认移除"
      cancel-text="保留"
      confirm-variant="danger"
      @confirm="onConfirmArchive"
      @cancel="onCancelArchive"
    >
      <template #trigger>
        <LuButton variant="danger" size="sm" icon="trash-2">气泡二次确认</LuButton>
      </template>
    </LuPopover>

    <span class="demo-pop-status">状态：<strong>{{ statusText }}</strong></span>
  </LuSpace>
</template>

<style scoped>
.demo-pop-status {
  font-size: 13px;
  color: var(--ui-gray, #767f90);
}

.demo-pop-status strong {
  color: var(--ui-heading, #1e2433);
}
</style>
