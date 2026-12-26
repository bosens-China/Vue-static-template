<script setup lang="ts">
import LuDemoBlock from '@vue-static-template/lulu/LuDemoBlock.vue'
import LuButton from '@vue-static-template/lulu/LuButton.vue'

const sampleCode = `<LuButton variant="primary" icon="zap">立即体验</LuButton>`
</script>

<template>
  <LuDemoBlock
    title="基础按钮演示"
    description="点击下方「查看源码」展开或折叠代码示例，支持一键复制。"
    badge="0 B JS"
    lang="vue"
    :code="sampleCode"
  >
    <div style="display: flex; gap: 10px; flex-wrap: wrap">
      <LuButton variant="primary" icon="zap">立即体验</LuButton>
      <LuButton variant="default">次要按钮</LuButton>
    </div>
  </LuDemoBlock>
</template>
