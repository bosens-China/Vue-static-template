<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'
import LuDialog from '@vue-static-template/lulu/LuDialog.vue'
import LuSpace from '@vue-static-template/lulu/LuSpace.vue'
import LuSwitch from '@vue-static-template/lulu/LuSwitch.vue'
import LuTab from '@vue-static-template/lulu/LuTab.vue'
import type { LuTabItem } from '@vue-static-template/lulu/types'

const tabItems: readonly LuTabItem[] = [
  { key: 'design', label: '设计思路' },
  { key: 'dist', label: '产物分层' },
  { key: 'a11y', label: '可访问性' },
]

const autoSave = ref(true)
const autoSaveStatus = computed(() =>
  autoSave.value ? '回调状态：已开启自动保存' : '回调状态：已关闭自动保存',
)

function handleAutoSaveChange(checked: boolean) {
  autoSave.value = checked
}
</script>

<template>
  <LuSpace direction="vertical" size="lg">
    <LuSpace size="md">
      <LuDialog
        title="原生 HTML5 Dialog"
        description="基于 <dialog> 与 showModal()，支持点击遮罩和按 ESC 关闭。"
        triggerLabel="打开原生 Dialog"
      >
        <p class="demo-dialog-copy">
          弹窗不依赖第三方浮层库或 Vue Teleport，仅编译少量原生 DOM 调用并保留完整键盘可访问性。
        </p>
      </LuDialog>
      <span class="demo-hint">点击按钮呼出原生模态框，支持点击遮罩或按 ESC 关闭。</span>
    </LuSpace>

    <LuTab :items="tabItems" defaultActive="design" variant="card">
      <template #design>
        通过三层 CSS Token 与原生 HTML5 能力组合，在保持统一视觉风格的同时彻底移除框架运行时。
      </template>
      <template #dist>
        样式归集到 assets/css/，交互脚本按组件拆分到 assets/js/components/，纯静态组件零 JS。
      </template>
      <template #a11y>
        LuTab 输出完整 role="tablist"、role="tab" 与动态 aria-selected；LuSwitch 输出 role="switch"
        与 aria-checked。
      </template>
    </LuTab>

    <div class="demo-switch-row">
      <LuSwitch label="启用自动保存" :checked="true" @change="handleAutoSaveChange" />
      <span class="demo-hint">{{ autoSaveStatus }}</span>
    </div>
  </LuSpace>
</template>

<style scoped>
.demo-dialog-copy {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.65;
}

.demo-hint {
  font-size: 12.5px;
  color: var(--ui-gray, #767f90);
}

.demo-switch-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--ui-light-border, #ededef);
}
</style>
