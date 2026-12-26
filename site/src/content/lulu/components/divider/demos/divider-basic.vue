<script setup lang="ts">
import LuDivider from '@vue-static-template/lulu/LuDivider.vue'
import LuSpace from '@vue-static-template/lulu/LuSpace.vue'
</script>

<template>
  <div class="demo-div-stack">
    <p class="demo-div-copy">上方内容区块，通过默认实线分割线与下方信息清晰分隔。</p>
    <LuDivider />
    <p class="demo-div-copy">支持居中、左对齐、右对齐文案标签与虚线 / 点线风格。</p>
    <LuDivider label="基本配置" />
    <LuDivider variant="dashed" align="left" label="虚线左对齐" />
    <LuDivider variant="dotted" align="right" label="点线右对齐" />
    <LuSpace size="xs" align="center" class="demo-div-inline">
      <span>按需编译</span>
      <LuDivider orientation="vertical" />
      <span>0 B JS</span>
      <LuDivider orientation="vertical" variant="dashed" />
      <span>暗黑中性黑</span>
    </LuSpace>
  </div>
</template>

<style scoped>
.demo-div-stack {
  display: flex;
  flex-direction: column;
}

.demo-div-copy {
  margin: 0;
  font-size: 13.5px;
  color: var(--ui-dark, #4c5161);
}

.demo-div-inline {
  margin-top: 6px;
  font-size: 13.5px;
  color: var(--ui-heading, #1e2433);
}
</style>
