<script setup lang="ts">
import LuBackTop from '@vue-static-template/lulu/LuBackTop.vue'
</script>

<template>
  <div class="demo-bt-note">
    <p>
      向下滚动当前页面超过
      <strong>240px</strong>，右下角会渐显悬浮返回顶部按钮（支持亮暗双主题与键盘聚焦回顶）。
    </p>
    <LuBackTop :visibility-height="240" :show-text="true" label="回到顶部" />
  </div>
</template>

<style scoped>
.demo-bt-note {
  padding: 14px 16px;
  border: 1px dashed var(--ui-border, #d0d0d5);
  border-radius: 8px;
  background-color: var(--ui-light, #f7f9fa);
  font-size: 13.5px;
  line-height: 1.6;
  color: var(--ui-dark, #4c5161);
}

.demo-bt-note p {
  margin: 0;
}
</style>
