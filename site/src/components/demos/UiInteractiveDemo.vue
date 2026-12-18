<script setup lang="ts">
import { computed, ref } from 'vite-plugin-vue-static'
import UiDialog from '../ui/UiDialog.vue'
import UiSwitch from '../ui/controls/UiSwitch.vue'
import UiTabs from '../ui/controls/UiTabs.vue'

const autoSave = ref(true)
const autoSaveStatus = computed(() =>
  autoSave.value ? '回调状态：已开启自动保存' : '回调状态：已关闭自动保存',
)

function handleAutoSaveChange(checked: boolean) {
  autoSave.value = checked
}
</script>

<template>
  <div class="space-y-5">
    <div class="flex flex-wrap items-center gap-3">
      <UiDialog
        title="原生 HTML5 Dialog"
        description="基于 <dialog> 与 showModal()，支持点击遮罩和按 ESC 关闭。"
        triggerLabel="打开原生 Dialog"
      >
        <p class="m-0">
          弹窗不依赖第三方浮层库或 Vue Teleport，仅编译少量原生 DOM 调用并保留完整键盘可访问性。
        </p>
      </UiDialog>
      <span class="text-xs text-muted-foreground">
        点击按钮呼出原生模态框，支持点击遮罩或按 ESC 关闭。
      </span>
    </div>

    <UiTabs tab1Label="设计思路" tab2Label="产物分层" tab3Label="可访问性">
      <template #tab1>
        通过语义 CSS 变量与原生 HTML5 能力组合，在保持统一视觉风格的同时彻底移除框架运行时。
      </template>
      <template #tab2>
        样式归集到 assets/css/，交互脚本按组件拆分到 assets/js/components/，纯静态组件零 JS。
      </template>
      <template #tab3>
        UiTabs 输出完整 role="tablist"、role="tab" 与动态 aria-selected；UiSwitch 输出 role="switch"
        与 aria-checked。
      </template>
    </UiTabs>

    <div class="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border">
      <UiSwitch label="启用自动保存" :checked="true" @change="handleAutoSaveChange" />
      <span class="text-xs text-muted-foreground">{{ autoSaveStatus }}</span>
    </div>
  </div>
</template>
