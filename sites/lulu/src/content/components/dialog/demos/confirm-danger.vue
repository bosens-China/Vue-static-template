<script setup lang="ts">
import { ref } from 'vite-plugin-vue-static'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import LuDialog from '@vue-static-template/lulu/LuDialog.vue'
import { useLightTip } from '@vue-static-template/lulu/composables/useLightTip'

const tip = useLightTip()
const controlledOpen = ref(false)

function openControlled() {
  controlledOpen.value = true
}

function onConfirm() {
  tip.success('已确认执行操作')
}
</script>

<template>
  <div class="demo-row">
    <LuDialog
      title="确认发布静态站点"
      description="本次共构建 50 个静态 HTML 页面"
      trigger-label="打开发布确认"
      trigger-variant="primary"
      confirm-text="确认发布"
      @confirm="onConfirm"
    >
      <p class="demo-copy">所有纯静态组件均保持 0 B 客户端 JS，可安全发布至 CDN。</p>
    </LuDialog>

    <LuDialog
      title="删除归档快照"
      description="此操作不可撤销"
      size="sm"
      trigger-label="危险操作弹窗"
      trigger-variant="danger"
      confirm-variant="danger"
      confirm-text="永久删除"
      @confirm="onConfirm"
    >
      <p class="demo-copy">删除后无法恢复历史构建快照，请确认不再需要该版本。</p>
    </LuDialog>

    <LuButton variant="default" @click="openControlled">受控打开（v-model:open）</LuButton>

    <LuDialog
      v-model:open="controlledOpen"
      :show-trigger="false"
      title="受控模式弹窗"
      description="由外部 ref 通过 v-model:open 驱动开关"
      confirm-text="确认提交"
      @confirm="onConfirm"
    >
      <p class="demo-copy">
        适用于表格行操作或共享编辑弹窗：关闭、确认、按 Esc 或点击遮罩均自动回写外部状态。
      </p>
    </LuDialog>
  </div>
</template>

<style scoped>
.demo-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}
.demo-copy {
  margin: 0;
  font-size: 14px;
  line-height: 1.65;
  color: var(--ui-dark, #4c5161);
}
</style>
