<script setup lang="ts">
import LuSteps from '@vue-static-template/lulu/LuSteps.vue'

const pipelineSteps = [
  { title: '设计令牌', description: '配置品牌主色与双主题变量' },
  { title: '按需组装', description: '仅导入页面所需的组件 SFC' },
  { title: '静态出包', description: '编译为原生 HTML / CSS / 轻 JS' },
]
</script>

<template>
  <div class="demo-steps-stack">
    <LuSteps direction="horizontal" :items="pipelineSteps" :current="1" />
    <LuSteps direction="horizontal" :items="pipelineSteps" :current="2" :numbered="false" />
  </div>
</template>

<style scoped>
.demo-steps-stack {
  display: flex;
  flex-direction: column;
  gap: 28px;
}
</style>
