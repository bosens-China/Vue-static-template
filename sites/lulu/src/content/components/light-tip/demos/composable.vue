<script setup lang="ts">
import LuButton from '@vue-static-template/lulu/LuButton.vue'
import { useLightTip } from '@vue-static-template/lulu/composables/useLightTip'

const tip = useLightTip()

function triggerSuccess() {
  tip.success('已通过 useLightTip() 命令式弹出成功提示')
}

function triggerError() {
  tip.error('命令式错误提示示例（可点击提前关闭）')
}
</script>

<template>
  <div class="demo-row">
    <LuButton variant="primary" size="sm" @click="triggerSuccess">命令式 tip.success()</LuButton>
    <LuButton variant="danger" size="sm" @click="triggerError">命令式 tip.error()</LuButton>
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
