<script setup lang="ts">
import LuTab from '@vue-static-template/lulu/LuTab.vue'

const items = [
  { key: 'design', label: '设计令牌' },
  { key: 'story', label: 'Storybook 11' },
  { key: 'audit', label: '体积审计' },
]
</script>

<template>
  <LuTab :items="items" variant="pill">
    <template #panel1
      ><p class="demo-copy">全部设计令牌集中声明于 tokens.css，无原子类依赖。</p></template
    >
    <template #panel2
      ><p class="demo-copy">29 个组件全部通过 Storybook 11 Vue 3 预览构建验证。</p></template
    >
    <template #panel3
      ><p class="demo-copy">单按钮页 0 B JS，本地工具与 Composable 自动去重拆分。</p></template
    >
  </LuTab>
</template>

<style scoped>
.demo-copy {
  margin: 0;
  font-size: 14px;
  line-height: 1.65;
  color: var(--ui-dark, #4c5161);
}
</style>
