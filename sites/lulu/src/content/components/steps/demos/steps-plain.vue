<script setup lang="ts">
import LuSteps from '@vue-static-template/lulu/LuSteps.vue'

const editorialSteps = [
  {
    title: '确立选题与大纲结构',
    description: '梳理核心论点与引用材料，先定章节骨架再动笔。',
    badge: '已完成',
  },
  {
    title: '撰写正文与代码校对',
    description: '控制段落节奏，核对全部示例代码与终端输出。',
    badge: '撰稿中',
  },
  {
    title: '排版审校与静态发布',
    description: '检查暗黑模式对比度、移动端阅读体验与元信息。',
    badge: '待审校',
  },
]
</script>

<template>
  <div class="demo-steps-plain-grid">
    <LuSteps :items="editorialSteps" :current="1" variant="plain" />
    <LuSteps :items="editorialSteps" :current="1" badge-appearance="plain" />
  </div>
</template>

<style scoped>
.demo-steps-plain-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 28px;
}
</style>
