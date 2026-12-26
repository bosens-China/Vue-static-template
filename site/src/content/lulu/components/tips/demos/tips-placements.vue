<script setup lang="ts">
import LuTips from '@vue-static-template/lulu/LuTips.vue'
import LuButton from '@vue-static-template/lulu/LuButton.vue'
</script>

<template>
  <div class="demo-row demo-pad">
    <LuTips content="顶部弹出提示（0 B JS）" placement="top"
      ><LuButton size="sm">上方</LuButton></LuTips
    >
    <LuTips content="底部弹出提示" placement="bottom"><LuButton size="sm">下方</LuButton></LuTips>
    <LuTips content="左侧弹出提示" placement="left"><LuButton size="sm">左侧</LuButton></LuTips>
    <LuTips content="右侧弹出提示" placement="right"><LuButton size="sm">右侧</LuButton></LuTips>
    <LuTips content="包裹纯文本时开启 focusable 以支持键盘 Tab" placement="top" :focusable="true">
      <span class="demo-tip-text">纯文本触发</span>
    </LuTips>
  </div>
</template>

<style scoped>
.demo-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}
.demo-pad {
  padding: 14px 28px;
}
.demo-tip-text {
  font-size: 13px;
  color: var(--ui-gray, #767f90);
  border-bottom: 1px dashed var(--ui-border, #d0d0d5);
  cursor: help;
}
</style>
