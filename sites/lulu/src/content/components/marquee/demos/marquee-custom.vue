<script setup lang="ts">
import LuMarquee from '@vue-static-template/lulu/LuMarquee.vue'

const quotes = [
  { author: '林远 · 前端架构师', text: '把文档站迁到零 VDOM 后，首屏体积直接掉了一个数量级。' },
  { author: '周宁 · 设计系统负责人', text: '三层原生 CSS 令牌让品牌换肤无需任何运行时脚本。' },
  { author: '陈澈 · 独立开发者', text: '用熟悉的 SFC 写完静态博客，部署 dist 目录就搞定。' },
]
</script>

<template>
  <LuMarquee :speed="26" :gap="18">
    <blockquote v-for="q in quotes" class="demo-mq-quote">
      <p class="demo-mq-text">「{{ q.text }}」</p>
      <footer class="demo-mq-author">{{ q.author }}</footer>
    </blockquote>
  </LuMarquee>
</template>

<style scoped>
.demo-mq-quote {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 10px;
  width: 280px;
  margin: 0;
  padding: 16px;
  border: 1px solid var(--ui-border, #d0d0d5);
  border-radius: 10px;
  background-color: var(--ui-white, #ffffff);
  flex-shrink: 0;
}

.demo-mq-text {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--ui-dark, #4c5161);
}

.demo-mq-author {
  font-size: 12px;
  font-weight: 600;
  color: var(--ui-gray, #767f90);
}
</style>
