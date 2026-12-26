<script setup lang="ts">
import LuCarousel from '@vue-static-template/lulu/LuCarousel.vue'

const cards = [
  { tag: '文档站', title: '自举型组件与指南站', desc: '自带 Shiki 双主题高亮与 ⌘K 检索。' },
  { tag: '博客', title: '极速静态阅读体验', desc: '原生排版、目录联动与年份归档时间线。' },
  { tag: '官网', title: '产品展示与营销落地页', desc: '指标卡、无缝 Logo 墙与滑块案例带。' },
  {
    tag: '邮件',
    title: '零依赖静态 HTML 出包',
    desc: '结合 @vue-static-template/node 脱离 Vite 独立编译。',
  },
]
</script>

<template>
  <LuCarousel :items-per-view="2" :gap="16">
    <div v-for="card in cards" class="demo-car-card">
      <span class="demo-car-tag">{{ card.tag }}</span>
      <h4 class="demo-car-title">{{ card.title }}</h4>
      <p class="demo-car-desc">{{ card.desc }}</p>
    </div>
  </LuCarousel>
</template>

<style scoped>
.demo-car-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 20px;
  border: 1px solid var(--ui-border, #d0d0d5);
  border-radius: 10px;
  background-color: var(--ui-light, #f7f9fa);
}

.demo-car-tag {
  align-self: flex-start;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  color: var(--ui-dark-blue, #0057c3);
  background-color: color-mix(in srgb, var(--ui-blue, #2a80eb) 12%, transparent);
}

.demo-car-title {
  margin: 0;
  font-size: 15px;
  font-weight: 650;
  color: var(--ui-heading, #1e2433);
}

.demo-car-desc {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--ui-gray, #767f90);
}
</style>
